"""Check 8: every arena problem's solution actually produces its expected result, on the engine
the problem declares.

  sql     engine: sqlite  -> Python's sqlite3 (the site runs sql.js, also SQLite)
          engine: duckdb  -> the duckdb package (the site runs duckdb-wasm)
          tables come from a shared dataset (course/datasets/<name>.yaml) or `inline_dataset`,
          turned into SQL the same way the site does (site/src/engines/sql/dataset.ts)
  python  -> CPython in a separate `python -I` process with a timeout; the code must set `result`
  git     -> structure only here (known check types, their parameters, topics, lessons). The solution is
             run on the Git simulator and graded by the checks in site/src/engines/git/problems.test.ts
             (engines.yml), because the simulator is TypeScript.
  cloud   -> structure only here (kind, check types and their parameters, request ids, files, topics, lessons,
             a non-empty solution). The solution is run on the cloud simulator and graded by the checks in
             site/src/engines/cloud/problems.test.ts (engines.yml), because the simulator is TypeScript.
  design  -> not executed (graded by rubric)

The result is judged by tools/course_ci/checker.py, a port of the site's checker, so CI and the
browser agree. Diagnostics must never fire on the correct result.
"""

from __future__ import annotations

import ast
import json
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from .checker import Outcome, ResultSet, check as check_result, eval_when, to_cell
from .common import Content

PY_TIMEOUT_S = 20

# Python arena import policy (ADR 0030). The browser runs Pyodide, which ships these packages in its own
# lock file (loaded on demand from the imports); CI runs the same solutions on CPython, so only these may be
# imported. Names are import names, not PyPI names.
ARENA_BUNDLED = {
    "numpy", "pandas", "polars", "pyarrow", "duckdb", "sqlalchemy", "pydantic", "pytest", "scipy",
    "requests", "httpx", "yaml", "fastapi", "pyiceberg", "click", "rich",
    "idna",  # needed beside httpx: its Pyodide lock entry lists no dependencies
}  # fmt: skip
# Installable in the browser only from a self-hosted wheel pack (the CSP blocks PyPI). Not built yet:
# a thread that ships the pack moves a name from here into ARENA_BUNDLED and adds it to CI requirements.
ARENA_WHEELPACK = {
    "pandera", "typer", "structlog", "tenacity", "pydantic_settings", "dotenv",
}  # fmt: skip
# Never runnable in the browser: read-only code in lessons, never in a problem.
ARENA_NEVER = {
    "pyspark": "PySpark runs only through the mini-Spark engine: set `engine: spark` on the problem (ADR 0032)",
    "sqlframe": "sqlframe is internal to the mini-Spark engine: write `from pyspark.sql import ...` and set `engine: spark`",
    "sqlglot": "sqlglot is internal to the mini-Spark engine",
    "deltalake": "deltalake (delta-rs) has no WebAssembly wheel",
    "great_expectations": "great_expectations is too heavy for the browser (about 12 s import)",
    "chispa": "chispa needs pyspark",
}  # fmt: skip


def check_imports(*sources: str | None, engine: str | None = None) -> list[str]:
    """Top-level imports of the problem's code that are outside the arena policy (empty = fine).

    `engine="spark"` (mini-Spark, ADR 0032) additionally allows `pyspark`, which the engine provides itself."""
    problems: list[str] = []
    seen: set[str] = set()
    for src in sources:
        if not src:
            continue
        try:
            tree = ast.parse(src)
        except SyntaxError:
            continue  # the solution run reports a syntax error with a better message
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                names = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                names = [node.module]
            else:
                continue
            for full in names:
                top = full.split(".")[0]
                if top in seen or top in sys.stdlib_module_names or top in ARENA_BUNDLED:
                    continue
                if top == "pyspark" and engine == "spark":
                    continue
                seen.add(top)
                if top in ARENA_NEVER:
                    problems.append(f"imports {top!r}: {ARENA_NEVER[top]}")
                elif top in ARENA_WHEELPACK:
                    problems.append(
                        f"imports {top!r}, which needs the self-hosted wheel pack (not built yet, see ADR 0030)"
                    )
                else:
                    problems.append(f"imports {top!r}, which is not on the arena allowlist (ADR 0030)")
    return problems


# One source of truth with the browser: the Pyodide worker bundles this same file as text.
RESULT_TABLE_PY = Path(__file__).resolve().parents[2] / "site/src/engines/workers/result_table.py"
# The mini-Spark adapter (ADR 0032), also bundled as text into the browser worker.
ATLAS_SPARK_PY = Path(__file__).resolve().parents[2] / "site/src/engines/spark/atlas_spark.py"
# Row order of a Spark result is undefined until `orderBy`; the engines (DuckDB 2.0 here, 1.5 in the browser) differ.
_ORDERING_CALLS = ("orderBy", "sort(", "sortWithinPartitions")
_NONDETERMINISTIC = ("rand(", "randn(", "current_date", "current_timestamp", "monotonically_increasing_id", "uuid(", "now(", "sample(")

_RUNNER = r"""
import json, sys
src = json.load(sys.stdin)
ns = {"__name__": "__problem__"}
exec(compile(src["helper"], "result_table.py", "exec"), ns)
if src.get("spark"):
    import types
    mod = types.ModuleType("atlas_spark")
    sys.modules["atlas_spark"] = mod
    exec(compile(src["spark"], "atlas_spark.py", "exec"), mod.__dict__)
    mod.install()
    ns["spark"] = mod.session()
exec(compile(src["prelude"], "<prelude>", "exec"), ns)
exec(compile(src["code"], "<solution>", "exec"), ns)
if src["epilogue"]:
    exec(compile(src["epilogue"], "<epilogue>", "exec"), ns)
if "result" not in ns:
    raise SystemExit("the solution must set a variable named `result`")
print("\n__RESULT__" + ns["atlas_result_table"](ns["result"], src["columns"]))
"""

SQLITE_TYPES = {
    "TEXT": "TEXT",
    "INTEGER": "INTEGER",
    "REAL": "REAL",
    "DATE": "TEXT",
    "TIMESTAMP": "TEXT",
    "BOOLEAN": "INTEGER",
}


def _ident(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def _literal(v: Any, typ: str, engine: str) -> str:
    if v is None:
        return "NULL"
    if typ in ("INTEGER", "REAL"):
        try:
            return (
                repr(float(v))
                if typ == "REAL" and not isinstance(v, int)
                else str(int(v) if float(v).is_integer() else float(v))
            )
        except (TypeError, ValueError):
            return "NULL"
    if typ == "BOOLEAN":
        b = v is True or v == 1 or v == "true"
        return ("1" if b else "0") if engine == "sqlite" else ("TRUE" if b else "FALSE")
    return "'" + str(v).replace("'", "''") + "'"


def load_statements(dataset: dict, engine: str) -> list[str]:
    """Same statements as buildLoadStatements() in site/src/engines/sql/dataset.ts."""
    out: list[str] = []
    for name, t in dataset["tables"].items():
        cols = ", ".join(
            f"{_ident(c['name'])} {SQLITE_TYPES[c['type']] if engine == 'sqlite' else c['type']}"
            for c in t["columns"]
        )
        out.append(f"CREATE TABLE {_ident(name)} ({cols})")
        for i in range(0, len(t["rows"]), 200):
            vals = ",\n".join(
                "("
                + ", ".join(_literal(v, t["columns"][j]["type"], engine) for j, v in enumerate(row))
                + ")"
                for row in t["rows"][i : i + 200]
            )
            out.append(f"INSERT INTO {_ident(name)} VALUES\n{vals}")
    out.extend(dataset.get("setup_sql") or [])
    return out


def run_sql(dataset: dict | None, sql: str, engine: str) -> ResultSet:
    stmts = load_statements(dataset, engine) if dataset else []
    if engine == "sqlite":
        con = sqlite3.connect(":memory:")
        try:
            for s in stmts:
                con.execute(s)
            cur = con.execute(sql)
            return ResultSet(
                [d[0] for d in cur.description], [[to_cell(v) for v in r] for r in cur.fetchall()]
            )
        finally:
            con.close()
    import duckdb  # imported lazily: only needed when a duckdb problem exists

    con = duckdb.connect(":memory:")
    try:
        for s in stmts:
            con.execute(s)
        cur = con.execute(sql)
        return ResultSet(
            [d[0] for d in cur.description], [[to_cell(v) for v in r] for r in cur.fetchall()]
        )
    finally:
        con.close()


def run_python(
    prelude: str | None, code: str, columns: list[str], epilogue: str | None = None, spark: bool = False
) -> ResultSet:
    """Run a Python problem. `spark=True` loads the mini-Spark engine (site/src/engines/spark/atlas_spark.py) first,
    so `pyspark` imports resolve to it and `spark` is a fresh session, exactly as in the browser."""
    payload = json.dumps(
        {
            "spark": ATLAS_SPARK_PY.read_text(encoding="utf-8") if spark else "",
            "helper": RESULT_TABLE_PY.read_text(encoding="utf-8"),
            "prelude": prelude or "",
            "code": code,
            "epilogue": epilogue or "",
            "columns": columns,
        }
    )
    with tempfile.TemporaryDirectory() as tmp:
        p = subprocess.run(  # noqa: S603 - runs repo-authored content in an isolated interpreter
            [sys.executable, "-I", "-c", _RUNNER],
            input=payload,
            capture_output=True,
            text=True,
            timeout=PY_TIMEOUT_S,
            cwd=tmp,
            env={"PYTHONHASHSEED": "0", "PATH": "/usr/bin:/bin"},
        )
    if p.returncode != 0:
        raise RuntimeError((p.stderr.strip().splitlines() or ["python failed"])[-1])
    marker = p.stdout.rsplit("__RESULT__", 1)
    if len(marker) != 2:
        raise RuntimeError("no result produced")
    res = json.loads(marker[1])
    return ResultSet(res["columns"], [[to_cell(v) for v in row] for row in res["rows"]])


def dataset_for(c: Content, p: dict) -> dict | None:
    if isinstance(p.get("inline_dataset"), dict):
        return p["inline_dataset"]
    if isinstance(p.get("dataset"), str):
        d = c.datasets.get(p["dataset"])
        return d.data if d else None
    return None


GIT_CHECK_PARAMS: dict[str, list[str]] = {
    "head_branch": ["name"],
    "head_detached": [],
    "branch_exists": ["name"],
    "branch_missing": ["name"],
    "log": ["ref", "messages"],
    "log_set": ["ref", "messages"],
    "contains_commit": ["ref", "message"],
    "not_contains_commit": ["ref", "message"],
    "parents": ["ref", "count"],
    "file": ["path"],
    "clean": [],
    "tracked_clean": [],
    "no_operation": [],
    "no_conflict_markers": [],
    "staged": ["paths"],
    "untracked": ["paths"],
    "tag": ["name"],
    "stash_count": ["n"],
    "same_commit": ["a", "b"],
    "different_commit": ["a", "b"],
    "remote_log": ["branch", "messages"],
    "remote_branch_missing": ["branch"],
    "upstream": ["branch", "to"],
    "config": ["key", "value"],
    "used": ["command"],
    "not_used": ["command"],
    "in_progress": ["kind"],
    "conflicts": ["paths"],
}

# terminal checks (the mini-terminal of module m58): the parameters each type needs
TERMINAL_CHECK_PARAMS: dict[str, list[str]] = {
    "file": ["path"],
    "dir": ["path"],
    "link": ["path", "target"],
    "mode": ["path", "mode"],
    "cwd": ["path"],
    "env": ["name", "value"],
    "output": [],
    "status": [],
    "used": [],
    "not_used": [],
}

GITHUB_CHECK_PARAMS: dict[str, list[str]] = {
    "pr_state": ["state"],
    "pr_merge_method": ["method"],
    "pr_label": ["label"],
    "pr_review": ["user", "state"],
    "pr_reviewer_requested": ["user"],
    "pr_checks": ["check", "status"],
    "pr_mergeable": [],
    "pr_auto_merge": [],
    "pr_count": ["n"],
    "issue_state": ["state"],
    "issue_label": ["label"],
    "issue_closed_by": [],
    "label_exists": ["name"],
    "protection": ["branch"],
    "no_protection": ["branch"],
    "codeowners_owner": ["path", "owner"],
    "env_protected": ["name"],
    "secret_exists": ["name"],
    "workflow_valid": ["path"],
    "workflow_diag": ["path", "rule"],
    "run": ["workflow"],
    "run_job": ["workflow", "job", "conclusion"],
    "run_log": ["workflow", "text"],
    "release": ["tag"],
    "remote_file": ["path"],
    "actions_cache": ["prefix"],
}
# these find a pull request or an issue by `title` or `number`
GITHUB_NEEDS_TARGET = {
    "pr_state", "pr_merge_method", "pr_label", "pr_review", "pr_reviewer_requested", "pr_checks",
    "pr_mergeable", "pr_auto_merge", "issue_state", "issue_label", "issue_closed_by",
}


def _check_git(c: Content, d, p: dict) -> None:
    for t in p.get("topics") or []:
        if t not in c.terms:
            c.error("problems", d.path, f"topic {t!r} is not a glossary term")
    for lid in p.get("lessons") or []:
        if lid not in c.lessons:
            c.error("problems", d.path, f"lessons: {lid!r} is not a lesson")
    terminal = "terminal_checks" in p
    github = "github_checks" in p
    field_name = "terminal_checks" if terminal else "github_checks" if github else "git_checks"
    for i, chk in enumerate(p.get(field_name) or []):
        if not isinstance(chk, dict):
            continue
        ctype = chk.get("type")
        params = TERMINAL_CHECK_PARAMS.get(ctype) if terminal else GIT_CHECK_PARAMS.get(ctype)
        if terminal and ctype in ("used", "not_used") and "command" not in chk and "commands" not in chk:
            c.error("problems", d.path, f"{field_name}[{i}] ({ctype}) needs `command` or `commands`")
        if terminal and ctype == "output" and not any(k in chk for k in ("equals", "lines", "contains", "matches")):
            c.error("problems", d.path, f"{field_name}[{i}] (output) needs one of equals, lines, contains, matches")
        if terminal and ctype not in TERMINAL_CHECK_PARAMS:
            c.error("problems", d.path, f"{field_name}[{i}] has an unknown type {ctype!r}")
        if params is None and github:
            params = GITHUB_CHECK_PARAMS.get(ctype, [])
        for key in params or []:
            if key not in chk:
                c.error("problems", d.path, f"{field_name}[{i}] ({ctype}) needs `{key}`")
        if github and ctype in GITHUB_NEEDS_TARGET and "title" not in chk and "number" not in chk:
            c.error("problems", d.path, f"{field_name}[{i}] ({ctype}) needs `title` or `number`")
    if github and not str(p.get("github_setup") or "").strip():
        c.error("problems", d.path, "a github problem needs a github_setup")
    if terminal and not isinstance(p.get("terminal_setup"), dict):
        c.error("problems", d.path, "a terminal problem needs a terminal_setup")
    if str(p.get("id", "")).startswith("term-") and not terminal:
        c.error("problems", d.path, "a term- problem needs terminal_setup and terminal_checks")
    if terminal and not (p.get("lessons") or []):
        c.error("problems", d.path, "a terminal problem must name the lessons of module m58 it practises (lessons)")
    for field in ("git_setup", "github_setup", "solution"):
        for line in str(p.get(field) or "").splitlines():
            if line.strip() and not line.strip().startswith("#") and field == "solution" and line.strip().startswith("@"):
                c.error("problems", d.path, "the solution may not use @-directives (they are for setup only)")
    if not [x for x in str(p.get("solution") or "").splitlines() if x.strip() and not x.strip().startswith("#")]:
        c.error("problems", d.path, "the solution has no commands")


CLOUD_KINDS = {"iam", "cidr", "cost", "iac", "k8s", "ci"}
# Required parameters per check type; mirrors CLOUD_CHECK_PARAMS in site/src/engines/cloud/grade.ts.
CLOUD_CHECK_PARAMS: dict[str, list[str]] = {
    "no_finding": [],
    "has_finding": ["rule"],
    "decision": ["request", "expect"],
    "fact": ["path"],
    "resource_attr": ["resource", "attr"],
    "file_contains": ["file", "text"],
}


def _check_cloud(c: Content, d, p: dict) -> None:
    for t in p.get("topics") or []:
        if t not in c.terms:
            c.error("problems", d.path, f"topic {t!r} is not a glossary term")
    for lid in p.get("lessons") or []:
        if lid not in c.lessons:
            c.error("problems", d.path, f"lessons: {lid!r} is not a lesson")
    if p.get("cloud_kind") not in CLOUD_KINDS:
        c.error("problems", d.path, f"cloud_kind must be one of {sorted(CLOUD_KINDS)}")
    setup = p.get("cloud_setup") if isinstance(p.get("cloud_setup"), dict) else {}
    files = [f for f in setup.get("files") or [] if isinstance(f, dict)]
    names = {f.get("name") for f in files}
    if not any(not f.get("readonly") for f in files):
        c.error("problems", d.path, "cloud_setup needs at least one editable file")
    requests = {r.get("id") for r in setup.get("requests") or [] if isinstance(r, dict)}
    for i, chk in enumerate(p.get("cloud_checks") or []):
        if not isinstance(chk, dict):
            continue
        typ = chk.get("type")
        for key in CLOUD_CHECK_PARAMS.get(typ, []):
            if key not in chk:
                c.error("problems", d.path, f"cloud_checks[{i}] ({typ}) needs `{key}`")
        if typ == "decision" and chk.get("request") not in requests:
            c.error("problems", d.path, f"cloud_checks[{i}] asks about request {chk.get('request')!r}, which cloud_setup.requests does not define")
        if typ == "file_contains" and chk.get("file") not in names:
            c.error("problems", d.path, f"cloud_checks[{i}] names file {chk.get('file')!r}, which cloud_setup.files does not contain")
    if not str(p.get("solution") or "").strip():
        c.error("problems", d.path, "the solution is empty")


def _check_spark(p: dict) -> list[str]:
    """Rules that only apply to mini-Spark problems (course/AUTHORING-pyspark.md)."""
    msgs: list[str] = []
    code = "\n".join(str(p.get(k) or "") for k in ("python_prelude", "solution", "python_epilogue"))
    mode = (p.get("compare") or {}).get("mode") or (p.get("expected") or {}).get("compare") or "unordered"
    if mode == "ordered" and not any(call in code for call in _ORDERING_CALLS) and "ORDER BY" not in code.upper():
        msgs.append(
            "compare mode `ordered` needs an explicit orderBy/sort in the solution: Spark does not define row order "
            "and the browser's DuckDB differs from CI's"
        )
    for token in _NONDETERMINISTIC:
        if token in code:
            msgs.append(f"{token!r} makes the result differ between runs; mini-Spark problems must be deterministic")
    return msgs


def check(c: Content) -> None:
    for pid, d in c.problems.items():
        p = d.data
        if isinstance(p, dict) and p.get("lang") == "cloud":
            _check_cloud(c, d, p)
            continue
        if isinstance(p, dict) and p.get("lang") == "git":
            _check_git(c, d, p)
            continue
        if not isinstance(p, dict) or p.get("lang") not in ("sql", "python"):
            continue
        if not isinstance(p.get("expected"), dict) or not isinstance(p.get("solution"), str):
            continue  # schema check reports it
        for t in p.get("topics") or []:
            if t not in c.terms:
                c.error("problems", d.path, f"topic {t!r} is not a glossary term")
        for lid in p.get("lessons") or []:
            if lid not in c.lessons:
                c.error("problems", d.path, f"lessons: {lid!r} is not a lesson")
        exp = p["expected"]
        try:
            if p["lang"] == "sql":
                if isinstance(p.get("dataset"), str) and p["dataset"] not in c.datasets:
                    c.error(
                        "problems", d.path, f"dataset {p['dataset']!r} does not exist in datasets/"
                    )
                    continue
                res = run_sql(dataset_for(c, p), p["solution"], p.get("engine", "sqlite"))
            else:
                eng = p.get("engine")
                if eng not in (None, "spark"):
                    c.error("problems", d.path, f"python problems accept `engine: spark` only, got {eng!r}")
                    continue
                bad = check_imports(
                    p.get("python_prelude"), p["solution"], p.get("python_epilogue"), engine=eng
                )
                if eng == "spark":
                    bad += _check_spark(p)
                for msg in bad:
                    c.error("problems", d.path, msg)
                if bad:
                    continue
                res = run_python(
                    p.get("python_prelude"),
                    p["solution"],
                    exp["columns"],
                    p.get("python_epilogue"),
                    spark=eng == "spark",
                )
        except Exception as e:  # noqa: BLE001 - any failure of the solution is the finding
            engine = p.get("engine", "python")
            c.error(
                "problems",
                d.path,
                f"solution does not run on {engine}: {str(e).splitlines()[0][:200]}",
            )
            continue
        out: Outcome = check_result(p, res)
        if not out.ok:
            c.error(
                "problems",
                d.path,
                f"the solution is judged {out.kind!r} by the checker (engine {p.get('engine', 'python')}): "
                f"got {res.rows[:4]} for columns {res.columns}, expected {exp['rows'][:4]}",
            )
            continue
        opts = p.get("compare") or {}
        tol = opts.get("tolerance", 0.01 if opts.get("mode") == "tolerance" else 1e-6)
        for i, dg in enumerate(p.get("diagnostics") or []):
            if (
                isinstance(dg, dict)
                and isinstance(dg.get("when"), dict)
                and eval_when(dg["when"], res, tol, False)
            ):
                c.error(
                    "problems",
                    d.path,
                    f"diagnostics[{i}] also matches the correct result, so a right answer would be called wrong",
                )
