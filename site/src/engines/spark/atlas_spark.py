"""atlas_spark: a small PySpark-compatible engine for the Data Atlas arena and lessons (ADR 0030, ADR 0032).

ONE source of truth for two runners: the browser worker (bundled as text by prepare-assets, runs in Pyodide) and the
content CI (tools/course_ci/problems.py and tests read this file and run it in CPython).

What it is: `sqlframe` (a real PySpark DataFrame API that compiles to SQL) executing on DuckDB, plus this adapter that
makes it feel like Spark: a `pyspark` import shim, `udf`, `broadcast`, `write.partitionBy`, directory-style reads and
writes, Spark-style exceptions (AnalysisException is raised when the transformation is written, not when it runs),
Spark-looking `show()`, `printSchema()` and a SIMULATED `explain()`.

What it is NOT: there is no cluster, no shuffle, no Catalyst optimizer, no Spark UI and no performance model.
`explain()` is generated from the query, not from a real optimizer. `rdd`, `pandas_udf`, `mapInPandas`, streaming and
Delta Lake (`MERGE`, time travel) are not available and raise a clear error. Those stay in the Databricks labs.

Public surface: `install()` registers the `pyspark` package tree in `sys.modules`; `reset()` starts a fresh session.
"""

from __future__ import annotations

import difflib
import functools
import itertools
import logging
import os
import re
import shutil
import sys
import types
import uuid
import warnings
from decimal import Decimal

import duckdb
from sqlglot import exp, parse_one

from sqlframe.base import types as _types
from sqlframe.base.column import Column as _BaseColumn
from sqlframe.base.operations import Operation, operation
from sqlframe.duckdb import functions as _sf_functions
from sqlframe.duckdb import (
    Column,
    DuckDBDataFrame,
    DuckDBDataFrameNaFunctions,
    DuckDBGroupedData,
    DuckDBSession,
    Row,
    Window,
    WindowSpec,
)

SPARK_VERSION = "3.5.0"
ATLAS_NOTE = "mini-Spark (sqlframe on DuckDB), simulated"

logging.getLogger("sqlglot").setLevel(logging.ERROR)
warnings.filterwarnings("ignore", message=".*pandas only supports SQLAlchemy.*")
warnings.filterwarnings("ignore", category=UserWarning, module="sqlframe")

# ----------------------------------------------------------------------------------------------------------------------
# Exceptions (names and messages follow PySpark 3.5)
# ----------------------------------------------------------------------------------------------------------------------


class PySparkException(Exception):
    def __init__(self, message: str = "", error_class: str | None = None, sql_state: str | None = None):
        super().__init__(message)
        self._message = message
        self._error_class = error_class
        self._sql_state = sql_state

    def getErrorClass(self):
        return self._error_class

    def getSqlState(self):
        return self._sql_state

    def getMessage(self):
        return self._message


class AnalysisException(PySparkException):
    """Raised when a query cannot be resolved (unknown column or table, bad types, ambiguity)."""


class ParseException(AnalysisException):
    """Raised when a SQL string cannot be parsed."""


class IllegalArgumentException(PySparkException):
    pass


class ArithmeticException(PySparkException):
    pass


class NumberFormatException(IllegalArgumentException):
    pass


class PythonException(PySparkException):
    """An exception thrown inside a Python UDF."""


class PySparkNotImplementedError(PySparkException, NotImplementedError):
    """A Spark feature that the browser simulation does not provide."""


class UnsupportedOperationException(PySparkNotImplementedError):
    pass


# Tracebacks print the real PySpark module path, e.g. `pyspark.errors.exceptions.captured.AnalysisException: [...]`
for _cls in (AnalysisException, ParseException, IllegalArgumentException, ArithmeticException, NumberFormatException,
             UnsupportedOperationException):
    _cls.__module__ = "pyspark.errors.exceptions.captured"
for _cls in (PySparkException, PythonException, PySparkNotImplementedError):
    _cls.__module__ = "pyspark.errors.exceptions.base"
del _cls


def _not_supported(what: str, he: str):
    return PySparkNotImplementedError(
        f"[NOT_SUPPORTED_IN_SIMULATION] {what} is not available in the Data Atlas mini-Spark. {he}",
        "NOT_SUPPORTED_IN_SIMULATION",
    )


def _q(name: str) -> str:
    return "`" + str(name) + "`"


def _suggest(name: str, candidates: list[str]) -> list[str]:
    short = str(name).split(".")[-1]
    ranked = sorted(candidates, key=lambda c: (-difflib.SequenceMatcher(None, short.lower(), c.lower()).ratio(), c))
    return ranked[:5]


def _unresolved_column(name: str, candidates: list[str]) -> AnalysisException:
    if candidates:
        opts = ", ".join(_q(c) for c in _suggest(name, candidates))
        return AnalysisException(
            f"[UNRESOLVED_COLUMN.WITH_SUGGESTION] A column or function parameter with name {_q(name)} cannot be "
            f"resolved. Did you mean one of the following? [{opts}]. SQLSTATE: 42703",
            "UNRESOLVED_COLUMN.WITH_SUGGESTION",
            "42703",
        )
    return AnalysisException(
        f"[UNRESOLVED_COLUMN.WITHOUT_SUGGESTION] A column or function parameter with name {_q(name)} cannot be resolved. "
        "SQLSTATE: 42703",
        "UNRESOLVED_COLUMN.WITHOUT_SUGGESTION",
        "42703",
    )


def _translate(e: BaseException, columns: list[str]) -> BaseException | None:
    """Map a DuckDB / sqlglot / sqlframe error to the exception Spark would raise. None = leave it alone."""
    if isinstance(e, PySparkException) or os.environ.get("ATLAS_SPARK_DEBUG"):
        return None
    msg = str(e)
    first = msg.strip().splitlines()[0] if msg.strip() else type(e).__name__
    m = re.search(r'Referenced column "([^"]+)" not found', msg) or re.search(r'column named "([^"]+)"', msg)
    if m:
        return _unresolved_column(m.group(1), columns)
    m = re.search(r'Column "([^"]+)" referenced that exists in the SELECT clause', msg)
    if m:
        return _unresolved_column(m.group(1), columns)
    m = re.search(r"Column `([^`]+)` does not exist in any of the tables", msg)
    if m:
        return _unresolved_column(m.group(1), columns)
    if "Ambiguous reference" in msg or "ambiguous" in msg.lower() and isinstance(e, duckdb.BinderException):
        m = re.search(r'column "([^"]+)"', msg)
        name = m.group(1) if m else "column"
        return AnalysisException(
            f"[AMBIGUOUS_REFERENCE] Reference {_q(name)} is ambiguous, could be: [{_q(name)}, {_q(name)}]. SQLSTATE: 42704",
            "AMBIGUOUS_REFERENCE",
            "42704",
        )
    m = re.search(r'Python Object "([^"]+)" of type "\w+" found on line .* not suitable for replacement scans', msg)
    if m:  # DuckDB looked for the missing table among Python variables
        msg = f"Table with name {m.group(1)} does not exist!"
    m = re.search(r"Table with name (\S+) does not exist", msg) or re.search(r'Table "([^"]+)" does not exist', msg)
    if m:
        name = m.group(1).strip('"')
        return AnalysisException(
            f"[TABLE_OR_VIEW_NOT_FOUND] The table or view {_q(name)} cannot be found. Verify the spelling and correctness "
            "of the schema and catalog. SQLSTATE: 42P01",
            "TABLE_OR_VIEW_NOT_FOUND",
            "42P01",
        )
    m = re.search(r"Scalar Function with name (\S+) does not exist", msg) or re.search(
        r"(?:Aggregate|Table) Function with name (\S+) does not exist", msg
    )
    if m:
        return AnalysisException(
            f"[UNRESOLVED_ROUTINE] Cannot resolve function {_q(m.group(1))} on search path. SQLSTATE: 42883",
            "UNRESOLVED_ROUTINE",
            "42883",
        )
    if isinstance(e, duckdb.ParserException) or type(e).__name__ in ("ParseError", "TokenError"):
        near = re.search(r'syntax error at or near "([^"]+)"', msg, re.I)
        detail = f"Syntax error at or near '{near.group(1)}'." if near else "Syntax error in the SQL text."
        return ParseException(f"[PARSE_SYNTAX_ERROR] {detail} SQLSTATE: 42601", "PARSE_SYNTAX_ERROR", "42601")
    if "Conversion Error" in msg:
        m = re.search(r"Could not convert string '([^']*)' to (\w+)", msg)
        if m:
            target = {"INT32": "INT", "INT64": "BIGINT", "DOUBLE": "DOUBLE", "DATE": "DATE"}.get(m.group(2), m.group(2))
            return NumberFormatException(
                f"[CAST_INVALID_INPUT] The value '{m.group(1)}' of the type \"STRING\" cannot be cast to \"{target}\" "
                "because it is malformed. Correct the value as per the syntax, or change its target type. Use `try_cast` "
                'to tolerate malformed input and return NULL instead. SQLSTATE: 22018',
                "CAST_INVALID_INPUT",
                "22018",
            )
        return IllegalArgumentException(f"[CAST_INVALID_INPUT] {first}", "CAST_INVALID_INPUT", "22018")
    if "Binder Error" in msg or isinstance(e, duckdb.BinderException):
        detail = re.sub(r"^Binder Error:\s*", "", first)
        return AnalysisException(f"[DATATYPE_MISMATCH] {detail}", "DATATYPE_MISMATCH", "42K09")
    if "Catalog Error" in msg:
        detail = re.sub(r"^Catalog Error:\s*", "", first)
        return AnalysisException(f"[CATALOG_ERROR] {detail}", "CATALOG_ERROR")
    if "Python exception" in msg or "Invalid Input Error" in msg and "Python" in msg:
        return PythonException(
            "[UDF_PYTHON_ERROR] Execution of function failed - an exception was thrown from the Python worker.\n" + first,
            "UDF_PYTHON_ERROR",
            "39000",
        )
    if isinstance(e, ZeroDivisionError) or "Out of Range Error" in msg or "division by zero" in msg.lower():
        return ArithmeticException(f"[ARITHMETIC_OVERFLOW] {first}", "ARITHMETIC_OVERFLOW", "22003")
    if isinstance(e, duckdb.Error):
        return PySparkException(f"[INTERNAL_ERROR] {first}", "INTERNAL_ERROR", "XX000")
    return None


# ----------------------------------------------------------------------------------------------------------------------
# Value formatting for show() (PySpark 3.5 style)
# ----------------------------------------------------------------------------------------------------------------------


def _fmt(v, nested: bool = False) -> str:
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float):
        if v != v:
            return "NaN"
        if v in (float("inf"), float("-inf")):
            return "Infinity" if v > 0 else "-Infinity"
        s = repr(v)
        return s[:-2] + "E" + "0" if False else s
    if isinstance(v, Decimal):
        return format(v, "f")
    if isinstance(v, (bytes, bytearray)):
        return "[" + " ".join(f"{b:02X}" for b in v) + "]"
    if isinstance(v, Row) and hasattr(v, "__fields__"):
        return "{" + ", ".join(_fmt(x, True) for x in v) + "}"
    if isinstance(v, (list, tuple)):
        return "[" + ", ".join(_fmt(x, True) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ", ".join(f"{_fmt(k, True)} -> {_fmt(x, True)}" for k, x in v.items()) + "}"
    if hasattr(v, "isoformat"):
        s = v.isoformat(sep=" ") if hasattr(v, "hour") and hasattr(v, "year") and not type(v).__name__ == "time" else v.isoformat()
        return s[:-7] if s.endswith(".000000") else s
    return str(v)


def _render_table(columns: list[str], rows: list[list[str]], truncate: int, only_showing: str | None) -> str:
    def cut(s: str) -> str:
        if truncate > 0 and len(s) > truncate:
            return s[: truncate - 3] + "..." if truncate >= 4 else s[:truncate]
        return s

    cols = [cut(c) for c in columns]
    body = [[cut(c) for c in r] for r in rows]
    widths = [max([3, len(cols[i])] + [len(r[i]) for r in body]) for i in range(len(cols))]
    sep = "+" + "+".join("-" * w for w in widths) + "+"

    def line(cells: list[str]) -> str:
        if truncate > 0:
            return "|" + "|".join(c.rjust(w) for c, w in zip(cells, widths)) + "|"
        return "|" + "|".join(c.ljust(w) for c, w in zip(cells, widths)) + "|"

    out = [sep, line(cols), sep] + [line(r) for r in body] + [sep]
    if only_showing:
        out.append(only_showing)
    return "\n".join(out)


def _type_name(dt) -> str:
    n = dt.typeName() if hasattr(dt, "typeName") else str(dt)
    return {"integer": "integer", "long": "long", "short": "short", "byte": "byte"}.get(n, n)


def _schema_tree(fields, prefix: str = " |") -> list[str]:
    lines: list[str] = []
    for f in fields:
        dt = f.dataType
        lines.append(f"{prefix}-- {f.name}: {_tree_type(dt)} (nullable = {str(bool(f.nullable)).lower()})")
        lines.extend(_nested(dt, prefix + "    |"))
    return lines


def _tree_type(dt) -> str:
    if isinstance(dt, _types.ArrayType):
        return "array"
    if isinstance(dt, _types.MapType):
        return "map"
    if isinstance(dt, _types.StructType):
        return "struct"
    if isinstance(dt, _types.DecimalType):
        return f"decimal({dt.precision},{dt.scale})"
    return _type_name(dt)


def _nested(dt, prefix: str) -> list[str]:
    if isinstance(dt, _types.ArrayType):
        out = [f"{prefix}-- element: {_tree_type(dt.elementType)} (containsNull = {str(bool(dt.containsNull)).lower()})"]
        return out + _nested(dt.elementType, prefix + "    |")
    if isinstance(dt, _types.MapType):
        out = [f"{prefix}-- key: {_tree_type(dt.keyType)}"]
        out += [f"{prefix}-- value: {_tree_type(dt.valueType)} (valueContainsNull = {str(bool(dt.valueContainsNull)).lower()})"]
        return out + _nested(dt.valueType, prefix + "    |")
    if isinstance(dt, _types.StructType):
        return _schema_tree(dt.fields, prefix)
    return []


# ----------------------------------------------------------------------------------------------------------------------
# Simulated explain()
# ----------------------------------------------------------------------------------------------------------------------


class _Plan:
    def __init__(self, text: str, children: list["_Plan"] | None = None, whole_stage: bool = False, cols: list[str] | None = None):
        self.text, self.children, self.whole_stage, self.cols = text, children or [], whole_stage, cols or []
        self.group = None


def _from_of(select: exp.Select):
    return select.args.get("from_") or select.args.get("from")


def _ids():
    counter = itertools.count(0)
    memo: dict[str, int] = {}

    def attr(name: str) -> str:
        key = name.lower()
        if key not in memo:
            memo[key] = next(counter)
        return f"{name}#{memo[key]}"

    return attr


def _sql_text(node, attr) -> str:
    """Spark-ish rendering of an expression, with attribute ids on columns."""
    if node is None:
        return ""
    node = node.copy()
    for col in list(node.find_all(exp.Column)):
        col.replace(exp.Var(this=attr(col.name)))
    return re.sub(r"`", "", node.sql(dialect="spark"))


def _cond_text(node, attr) -> str:
    t = _sql_text(node, attr)
    return t if t.startswith("(") and t.endswith(")") else f"({t})"


def _exchange(keys: list[str], child: _Plan) -> _Plan:
    text = f"Exchange hashpartitioning({', '.join(keys)}, 200), ENSURE_REQUIREMENTS, [plan_id=%d]" if keys else "Exchange SinglePartition, ENSURE_REQUIREMENTS, [plan_id=%d]"
    return _Plan(text, [child], False, child.cols)


def _build_plan(select: exp.Select, ctes: dict, attr, broadcast_names: set) -> _Plan:
    def source(node) -> _Plan:
        if isinstance(node, exp.Subquery) and isinstance(node.this, exp.Select):
            return _build_plan(node.this, ctes, attr, broadcast_names)
        if isinstance(node, exp.Table):
            body = ctes.get(node.name)
            if isinstance(body, exp.Select):
                return _build_plan(body, ctes, attr, broadcast_names)
            if isinstance(body, exp.Union):
                return _union_plan(body)
            return _Plan(f"Scan {node.name}", whole_stage=True)
        if isinstance(node, exp.Values):
            alias = node.args.get("alias")
            cols = [c.name for c in (alias.args.get("columns") or [])] if alias else []
            return _Plan("Scan ExistingRDD[" + ",".join(attr(c) for c in cols) + "]", whole_stage=True, cols=cols)
        return _Plan("Scan " + type(node).__name__, whole_stage=True)

    def _union_plan(u) -> _Plan:
        parts: list[_Plan] = []

        def collect(n):
            for side in (n.this, n.args.get("expression")):
                if isinstance(side, exp.Union):
                    collect(side)
                elif isinstance(side, exp.Select):
                    parts.append(_build_plan(side, ctes, attr, broadcast_names))

        collect(u)
        return _Plan("Union", parts, False, parts[0].cols if parts else [])

    src = _from_of(select)
    plan = source(src.this) if src is not None else _Plan("Scan OneRowRelation", whole_stage=True)

    for join in select.args.get("joins") or []:
        right = source(join.this)
        side = (join.args.get("side") or "").upper()
        kind = (join.args.get("kind") or "").upper()
        if kind in ("SEMI", "ANTI"):
            jt = "LeftSemi" if kind == "SEMI" else "LeftAnti"
        else:
            jt = {"LEFT": "LeftOuter", "RIGHT": "RightOuter", "FULL": "FullOuter"}.get(side) or ("Cross" if kind == "CROSS" else "Inner")
        cond = join.args.get("on")
        keys_l: list[str] = []
        keys_r: list[str] = []
        if cond is not None:
            for eq in cond.find_all(exp.EQ):
                lc, rc = eq.this, eq.args.get("expression")
                if isinstance(lc, exp.Column) and isinstance(rc, exp.Column):
                    keys_l.append(attr(lc.name))
                    keys_r.append(attr(rc.name))
        using = join.args.get("using")
        if using:
            keys_l = [attr(u.name) for u in using]
            keys_r = list(keys_l)
        broadcast = isinstance(join.this, exp.Table) and join.this.name in broadcast_names
        cols = plan.cols if jt in ("LeftSemi", "LeftAnti") else plan.cols + [c for c in right.cols if c not in plan.cols]
        if jt == "Cross" or not keys_l:
            plan = _Plan("BroadcastNestedLoopJoin BuildRight, " + jt if broadcast else "CartesianProduct", [plan, right], True, cols)
        elif broadcast:
            bx = _Plan("BroadcastExchange HashedRelationBroadcastMode(List(input[0, bigint, false]),false), [plan_id=%d]", [right], False, right.cols)
            plan = _Plan(f"BroadcastHashJoin [{', '.join(keys_l)}], [{', '.join(keys_r)}], {jt}, BuildRight", [plan, bx], True, cols)
        else:
            sl = _Plan(f"Sort [{', '.join(k + ' ASC NULLS FIRST' for k in keys_l)}], false, 0", [_exchange(keys_l, plan)], True, plan.cols)
            sr = _Plan(f"Sort [{', '.join(k + ' ASC NULLS FIRST' for k in keys_r)}], false, 0", [_exchange(keys_r, right)], True, right.cols)
            plan = _Plan(f"SortMergeJoin [{', '.join(keys_l)}], [{', '.join(keys_r)}], {jt}", [sl, sr], True, cols)

    where = select.args.get("where")
    if where is not None:
        plan = _Plan(f"Filter {_cond_text(where.this, attr)}", [plan], True, plan.cols)

    group = select.args.get("group")
    projections = list(select.expressions)
    has_agg = any(isinstance(n, exp.AggFunc) for p in projections for n in p.walk())
    if group is not None or has_agg:
        keys = [_sql_text(k, attr) for k in (group.expressions if group is not None else [])]
        funcs: list[str] = []
        for p in projections:
            for n in p.find_all(exp.AggFunc):
                funcs.append(_sql_text(n, attr).lower())
        funcs = list(dict.fromkeys(funcs))
        out_cols = [p.alias_or_name for p in projections]
        partial = _Plan(f"HashAggregate(keys=[{', '.join(keys)}], functions=[{', '.join('partial_' + f for f in funcs)}])", [plan], True, out_cols)
        plan = _Plan(f"HashAggregate(keys=[{', '.join(keys)}], functions=[{', '.join(funcs)}])", [_exchange(keys, partial)], True, out_cols)
        if select.args.get("having") is not None:
            plan = _Plan(f"Filter {_cond_text(select.args['having'].this, attr)}", [plan], True, out_cols)
    else:
        wins = [n for p in projections for n in p.find_all(exp.Window)]
        if wins:
            w = wins[0]
            parts = [_sql_text(x, attr) for x in (w.args.get("partition_by") or [])]
            order = w.args.get("order")
            ords = [_sql_text(o, attr) for o in (order.expressions if order else [])]
            srt = _Plan(f"Sort [{', '.join(parts + ords)}], false, 0", [_exchange(parts, plan)], True, plan.cols)
            plan = _Plan(
                f"Window [{', '.join(_sql_text(x, attr).lower() for x in wins)}], [{', '.join(parts)}], [{', '.join(ords)}]",
                [srt],
                False,
                plan.cols,
            )
        names = [p.alias_or_name for p in projections]
        is_star = len(projections) == 1 and isinstance(projections[0], exp.Star)
        identity = all(isinstance(p, exp.Column) for p in projections) and names == plan.cols
        if not is_star and not identity and projections:
            plan = _Plan(f"Project [{', '.join(attr(n) for n in names)}]", [plan], True, names)

    if select.args.get("distinct") is not None:
        cols = [p.alias_or_name for p in projections if not isinstance(p, exp.Star)] or plan.cols
        keys = [attr(c) for c in cols]
        partial = _Plan(f"HashAggregate(keys=[{', '.join(keys)}], functions=[])", [plan], True, cols)
        plan = _Plan(f"HashAggregate(keys=[{', '.join(keys)}], functions=[])", [_exchange(keys, partial)], True, cols)

    order = select.args.get("order")
    if order is not None:
        ords = ", ".join(_sql_text(o, attr) for o in order.expressions)
        ex = _Plan(f"Exchange rangepartitioning({ords}, 200), ENSURE_REQUIREMENTS, [plan_id=%d]", [plan], False, plan.cols)
        plan = _Plan(f"Sort [{ords}], true, 0", [ex], True, plan.cols)

    limit = select.args.get("limit")
    if limit is not None:
        n = limit.expression.sql() if getattr(limit, "expression", None) is not None else "?"
        plan = _Plan(f"CollectLimit {n}", [plan], False, plan.cols)
    return plan


class _Group:
    def __init__(self):
        self.children: list[_Group] = []
        self.no = 0


def _render_plan(root: _Plan) -> list[str]:
    roots: list[_Group] = []

    def assign(node: _Plan, nearest: _Group | None, parent_codegen: bool, parent_group: _Group | None) -> None:
        group = None
        if node.whole_stage:
            if parent_codegen and parent_group is not None:
                group = parent_group
            else:
                group = _Group()
                (nearest.children if nearest else roots).append(group)
            node.group = group
        for k in node.children:
            assign(k, group or nearest, node.whole_stage, group)

    assign(root, None, False, None)
    counter = itertools.count(1)

    def number(g: _Group) -> None:
        for c in g.children:
            number(c)
        g.no = next(counter)

    for g in roots:
        number(g)
    plan_ids = itertools.count(10)
    out: list[str] = []

    def walk(node: _Plan, prefix: str, connector: str, cont: str) -> None:
        mark = f"*({node.group.no}) " if node.group is not None else ""
        out.append(prefix + connector + mark + node.text.replace("%d", str(next(plan_ids))))
        kids = node.children
        for i, k in enumerate(kids):
            last = i == len(kids) - 1
            walk(k, prefix + cont, "+- " if last else ":- ", "   " if last else ":  ")

    walk(root, "", "", "")
    return out


def _explain_text(df, mode: str = "simple") -> str:
    tree = parse_one(df.sql(optimize=False, dialect="spark"), dialect="spark")
    ctes: dict = {}
    with_ = tree.args.get("with_") or tree.args.get("with")
    if with_ is not None:
        for cte in with_.expressions:
            ctes[cte.alias] = cte.this
    broadcast_names: set[str] = set()
    for h in tree.find_all(exp.Hint):
        if "BROADCAST" in h.sql().upper():
            for ident in h.find_all(exp.Identifier):
                broadcast_names.add(ident.name)
    plan = _build_plan(tree, ctes, _ids(), broadcast_names)
    physical = _render_plan(plan)
    note = (
        "(simulated by Data Atlas mini-Spark: the shape follows Spark with autoBroadcastJoinThreshold=-1 and 200 "
        "shuffle partitions; there is no real optimizer)"
    )
    body = ["== Physical Plan ==", *physical]
    if mode in ("extended", "formatted", "cost", "codegen"):
        body = ["== Analyzed Logical Plan ==", ", ".join(f"{n}: {t}" for n, t in _dtypes(df)), "", *body]
    return "\n".join([*body, "", note])


# ----------------------------------------------------------------------------------------------------------------------
# DataFrame patches
# ----------------------------------------------------------------------------------------------------------------------

def _keep_wrapped(wrapper, fn):
    """sqlframe calls `df.select.__wrapped__(...)` internally: keep pointing at the undecorated function."""
    if hasattr(fn, "__wrapped__"):
        wrapper.__wrapped__ = fn.__wrapped__
    return wrapper


_depth = 0
# DataFrame methods that only describe a change: validated right away (AnalysisException at definition time)
_NO_VALIDATE = {"show", "collect", "toPandas", "count", "head", "first", "take", "tail", "explain", "printSchema", "isEmpty"}


def _columns_of(obj) -> list[str]:
    try:
        return list(obj.columns)
    except Exception:  # noqa: BLE001
        return []


def _guard(name: str, fn, validate: bool = True):
    @functools.wraps(fn)
    def wrapper(self, *args, **kwargs):
        global _depth
        if _depth > 0:
            return fn(self, *args, **kwargs)
        _depth += 1
        try:
            res = fn(self, *args, **kwargs)
            if validate and isinstance(res, DuckDBDataFrame):
                res.schema  # noqa: B018 - makes DuckDB bind the query now, like Spark's analyzer
            return res
        except BaseException as e:  # noqa: BLE001
            candidates = _columns_of(self)
            for a in args:
                if isinstance(a, DuckDBDataFrame):
                    candidates += [c for c in _columns_of(a) if c not in candidates]
            translated = _translate(e, candidates)
            if translated is None:
                raise
            raise translated from None
        finally:
            _depth -= 1

    wrapper._atlas_guarded = True  # type: ignore[attr-defined]
    return _keep_wrapped(wrapper, fn)


def _guard_class(cls, validate: bool) -> None:
    for name in dir(cls):
        if name.startswith("_") or name in ("session", "write", "read"):
            continue
        attr = getattr(cls, name, None)
        if isinstance(attr, property) or not callable(attr) or getattr(attr, "_atlas_guarded", False):
            continue
        if isinstance(inspect_getattr_static(cls, name), (staticmethod, classmethod)):
            continue
        setattr(cls, name, _guard(name, attr, validate and name not in _NO_VALIDATE))


def inspect_getattr_static(cls, name):
    for klass in cls.__mro__:
        if name in klass.__dict__:
            return klass.__dict__[name]
    return None


def _show(self, n: int = 20, truncate=True, vertical: bool = False) -> None:
    if isinstance(n, bool):  # df.show(False) / df.show(True)
        n, truncate = 20, n
    limit = 20 if truncate is True else (0 if truncate is False else int(truncate))
    rows = self.limit(n + 1).collect()
    more = len(rows) > n
    rows = rows[:n]
    cols = list(self.columns)
    cells = [[_fmt(v) for v in r] for r in rows]
    if vertical:
        lines = []
        for i, r in enumerate(cells):
            head = f"-RECORD {i}" + "-" * 8
            lines.append(head)
            w = max(len(c) for c in cols) if cols else 0
            for c, v in zip(cols, r):
                lines.append(f" {c.ljust(w)} | {v}")
        if not rows:
            lines.append("(0 rows)")
        print("\n".join(lines))
        return
    only = f"only showing top {n} row{'s' if n != 1 else ''}" if more else None
    print(_render_table(cols, cells, limit, only))


def _print_schema(self, level: int | None = None) -> None:
    print("root")
    for line in _schema_tree(self.schema.fields):
        print(line)


def _dtypes(self):
    return [(f.name, f.dataType.simpleString()) for f in self.schema.fields]


def _select_expr(self, *exprs):
    from sqlframe.duckdb import functions as F

    flat: list[str] = []
    for e in exprs:
        flat.extend(e if isinstance(e, (list, tuple)) else [e])
    return self.select(*[F.expr(e) for e in flat])


def _tail(self, num: int):
    rows = self.collect()
    return rows[-num:] if num else []


_NUMERIC = (_types.ByteType, _types.ShortType, _types.IntegerType, _types.LongType, _types.FloatType, _types.DoubleType, _types.DecimalType)


def _describe(self, *cols):
    from sqlframe.duckdb import functions as F

    names = list(cols[0]) if cols and isinstance(cols[0], (list, tuple)) else list(cols)
    if not names:
        names = [f.name for f in self.schema.fields if isinstance(f.dataType, _NUMERIC + (_types.StringType,))]
    stats = ["count", "mean", "stddev", "min", "max"]
    rows = []
    typed = {f.name: f.dataType for f in self.schema.fields}
    for s in stats:
        row = [s]
        for c in names:
            numeric = isinstance(typed[c], _NUMERIC)
            if s in ("mean", "stddev") and not numeric:
                row.append(None)
                continue
            fn = {"count": F.count, "mean": F.avg, "stddev": F.stddev, "min": F.min, "max": F.max}[s]
            val = self.select(fn(F.col(c)).cast("string")).collect()[0][0]
            row.append(val)
        rows.append(tuple(row))
    return self.session.createDataFrame(rows, ["summary"] + names)


def _sample(self, withReplacement=None, fraction=None, seed=None):
    from sqlframe.duckdb import functions as F

    if isinstance(withReplacement, float) and fraction is None:
        withReplacement, fraction = None, withReplacement
    return self.where(F.rand() < fraction)  # not reproducible: DuckDB has no per-query seed through sqlframe


_tmp_counter = itertools.count(1)


def _duck_sql(df) -> str:
    """The DuckDB SQL of a DataFrame: self-contained (CTEs), safe to wrap as a subquery."""
    return df.sql(optimize=False, dialect="duckdb")


def _take(self, num: int):
    return self.limit(num).collect()


def _noop(name: str, returns_self: bool = True):
    def f(self, *args, **kwargs):
        return self

    f.__name__ = name
    return f


def _sort_within_partitions(self, *cols, **kwargs):
    return self.orderBy(*cols, **kwargs)


def _rdd(self):
    raise _not_supported("`DataFrame.rdd`", "RDD אינו נתמך בסימולציה; השתמשו ב-DataFrame API או ב-SQL (במעבדות ה-Databricks אפשר גם RDD).")


def _unsupported_method(what: str, he: str):
    def f(self, *a, **k):
        raise _not_supported(what, he)

    return f


def _write_property(self):
    return AtlasWriter(self)


def _read_property(session):
    return AtlasReader(session)


def _pivot(orig):
    @functools.wraps(orig)
    def pivot(self, pivot_col, values=None):
        if values is None:
            name = pivot_col if isinstance(pivot_col, str) else pivot_col.alias_or_name
            rows = self._df.select(name).distinct().collect()
            vals = [r[0] for r in rows if r[0] is not None]
            try:
                values = sorted(vals)
            except TypeError:
                values = sorted(vals, key=str)
        return orig(self, pivot_col, values)

    return pivot


def _restore_names(df, expected: list[str]):
    """sqlframe lowercases names it derives (agg aliases, select("x") on column X); Spark keeps the case. Put it back."""
    if df is None or expected is None:
        return df
    cols = list(df.columns)
    if cols != expected and len(cols) == len(expected) and [c.lower() for c in cols] == [e.lower() for e in expected]:
        from sqlframe.duckdb import functions as F

        # select() with explicit aliases keeps the case; toDF() lowercases
        return df.select(*[_alias(F.col(exp.column(old, quoted=True)), new) for old, new in zip(cols, expected)])
    return df


def _select_keeps_case(orig):
    @functools.wraps(orig)
    def select(self, *cols):
        res = orig(self, *cols)
        flat = list(cols[0]) if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else list(cols)
        if flat and all(isinstance(c, str) and c != "*" and "." not in c for c in flat):
            by_lower = {c.lower(): c for c in self.columns}
            if all(c.lower() in by_lower for c in flat):
                return _restore_names(res, [by_lower[c.lower()] for c in flat])
        return res

    return _keep_wrapped(select, orig)


def _pivot_keeps_case(df):
    """sqlframe writes the pivot output as unquoted aliases, which SQL generation lower-cases: `New Business`
    would then come back as `new business` from collect() and could not be renamed. Quote them, case kept."""
    names = list(df.columns)
    expression = df.expression.copy()
    if len(names) != len(expression.expressions):
        return df
    # plain lower-case names need no quoting, and quoting them makes sqlframe's withColumn/fillna append a duplicate
    if all(n == n.lower() and n.isidentifier() for n in names):
        return df
    projections = []
    for projection, name in zip(expression.expressions, names):
        inner = projection.this if isinstance(projection, exp.Alias) else projection
        alias = exp.Alias(this=inner.copy(), alias=_case_sensitive_ident(name))
        alias._meta = {"display_name": name}
        projections.append(alias)
    expression.set("expressions", projections)
    result = df.copy(expression=expression)
    # the spelling must survive later CTE steps, where sqlframe reads it from this mapping
    result.display_name_mapping.update({df.session._normalize_string(n): n for n in names})
    return result


def _group_keeps_case(method: str, orig):
    @functools.wraps(orig)
    def wrapper(self, *args, **kwargs):
        res = orig(self, *args, **kwargs)
        if getattr(self, "pivot_col", None) is not None:
            return _pivot_keeps_case(res)
        keys = [_arg_name(c) for c in getattr(self, "group_by_cols", [])]
        if method == "count":
            expected = keys + ["count"]
        elif method == "agg":
            specs = args[0].items() if args and isinstance(args[0], dict) else None
            if specs is not None:
                expected = keys + [f"{_NAME_FIX.get(f, f)}({c})" for c, f in specs]
            else:
                expected = keys + [_arg_name(c) for c in args]
        else:
            cols = [c for a in args for c in (a if isinstance(a, (list, tuple)) else [a])]
            if not cols:
                cols = [f.name for f in self._df.schema.fields if isinstance(f.dataType, _NUMERIC)]
            name = {"mean": "avg"}.get(method, method)
            expected = keys + [f"{name}({_arg_name(c)})" for c in cols]
        return _restore_names(res, expected)

    return _keep_wrapped(wrapper, orig)


def _fill_compatible(value, dtype) -> bool:
    if isinstance(value, bool):
        return isinstance(dtype, _types.BooleanType)
    if isinstance(value, (int, float, Decimal)):
        return isinstance(dtype, _NUMERIC)
    if isinstance(value, str):
        return isinstance(dtype, _types.StringType)
    return True


def _fillna_typed(orig):
    """Spark's fillna/na.fill only touches columns whose type matches the value (fillna(0) leaves strings alone)."""

    @functools.wraps(orig)
    def fillna(self, value, subset=None):
        if value is None:
            raise IllegalArgumentException("value should be a float, int, string, bool or dict")
        # schema field names of columns with a space come back wrapped in backticks
        fields = {f.name.strip("`").lower(): f for f in self.schema.fields}
        kinds = {k: f.dataType for k, f in fields.items()}
        if isinstance(value, dict):
            pairs = dict(value)
        else:
            cols = [subset] if isinstance(subset, str) else list(subset) if subset else [f.name.strip("`") for f in self.schema.fields]
            pairs = {c: value for c in cols}
        pairs = {c: v for c, v in pairs.items() if c.lower() in kinds and _fill_compatible(v, kinds[c.lower()])}
        # coalesce per column (sqlframe's own fillna builds a CASE that a later filter() evaluates against the old column)
        res = self
        for c, v in pairs.items():
            f = fields[c.lower()]
            lit = _sf_functions.lit(v)
            if isinstance(f.dataType, _NUMERIC):
                lit = lit.cast(f.dataType.simpleString())
            name = f.name.strip("`")
            res = res.withColumn(name, _sf_functions.coalesce(_sf_functions.col(exp.column(name, quoted=True)), lit))
        return res

    return _keep_wrapped(fillna, orig)


def _rollup_cube(kind: str):
    def method(self, *cols):
        if len(cols) == 1 and isinstance(cols[0], (list, tuple)):
            cols = tuple(cols[0])
        return _RollupCube(self, [c if isinstance(c, str) else c.alias_or_name for c in cols], kind)

    return method


class _RollupCube:
    """rollup / cube as a union of plain groupBys (DuckDB has GROUPING SETS but sqlframe does not expose them)."""

    def __init__(self, df, cols: list[str], kind: str):
        self.df, self.cols, self.kind = df, cols, kind

    def _sets(self) -> list[tuple[str, ...]]:
        cols = self.cols
        if self.kind == "rollup":
            return [tuple(cols[:i]) for i in range(len(cols), -1, -1)]
        out: list[tuple[str, ...]] = []
        for r in range(len(cols), -1, -1):
            out.extend(itertools.combinations(cols, r))
        return out

    def agg(self, *exprs):
        from sqlframe.duckdb import functions as F

        result = None
        for gs in self._sets():
            g = self.df.groupBy(*gs).agg(*exprs) if gs else self.df.agg(*exprs)
            missing = [c for c in self.cols if c not in gs]
            types_ = {f.name: f.dataType.simpleString() for f in self.df.schema.fields}
            proj = [F.col(c) if c in gs else F.expr(f"CAST(NULL AS {types_[c]})").alias(c) for c in self.cols] + [
                F.col(c) for c in g.columns if c not in self.cols
            ]
            g = g.select(*proj)
            result = g if result is None else result.unionByName(g)
            del missing
        return result

    def count(self):
        from sqlframe.duckdb import functions as F

        return self.agg(F.count(F.lit(1)).alias("count"))

    def sum(self, *cols):
        from sqlframe.duckdb import functions as F

        return self.agg(*[F.sum(c).alias(f"sum({c})") for c in cols])


# ----------------------------------------------------------------------------------------------------------------------
# Reader and writer (directory style, like Spark)
# ----------------------------------------------------------------------------------------------------------------------


def _list_data_files(path: str, ext: str) -> str:
    """DuckDB glob for a Spark-style path: a file, a directory with part files (and partition folders), or a glob."""
    if os.path.isdir(path):
        return os.path.join(path, "**", "*." + ext) if ext else os.path.join(path, "**", "*")
    return path


def _ddl_columns(schema) -> dict[str, str] | None:
    if schema is None:
        return None
    if isinstance(schema, str):
        s = schema
        # the shim's own DDL parser: "a INT, b STRING"
        cols = {}
        for part in re.split(r",\s*(?![^<(]*[>)])", s.strip()):
            m = re.match(r"\s*`?([\w ]+?)`?\s*:?\s+(.+?)\s*$", part)
            if m:
                cols[m.group(1).strip()] = _duck_type(m.group(2).strip())
        return cols
    return {f.name: _duck_type(f.dataType.simpleString()) for f in schema.fields}


def _duck_type(t: str) -> str:
    u = t.upper()
    return {"STRING": "VARCHAR", "LONG": "BIGINT", "INTEGER": "INTEGER", "INT": "INTEGER", "BIGINT": "BIGINT", "DOUBLE": "DOUBLE",
            "FLOAT": "FLOAT", "BOOLEAN": "BOOLEAN", "DATE": "DATE", "TIMESTAMP": "TIMESTAMP", "SHORT": "SMALLINT", "BYTE": "TINYINT"}.get(u, t)


_ORIG_READ = DuckDBSession.read  # the property of sqlframe, captured before _patch_once replaces it


class AtlasReader:
    def __init__(self, session):
        self._session = session
        self._format: str | None = None
        self._options: dict = {}
        self._schema = None

    def format(self, source: str):
        self._format = source
        return self

    def schema(self, schema):
        self._schema = schema
        return self

    def option(self, key, value):
        self._options[str(key)] = value
        return self

    def options(self, **opts):
        self._options.update(opts)
        return self

    def load(self, path=None, format=None, schema=None, **options):
        fmt = (format or self._format or "parquet").lower()
        opts = {**self._options, **options}
        schema = schema or self._schema
        if isinstance(path, (list, tuple)):
            paths = [str(p) for p in path]
        else:
            paths = [str(path)]
        con = self._session._conn
        for p in paths:
            if not os.path.exists(p) and not any(ch in p for ch in "*?["):
                raise AnalysisException(f"[PATH_NOT_FOUND] Path does not exist: file:{p}. SQLSTATE: 42K03", "PATH_NOT_FOUND", "42K03")
        def truthy(v):
            return str(v).lower() == "true"
        cols = _ddl_columns(schema)
        if fmt == "csv":
            files = [_list_data_files(p, "csv") for p in paths]
            args = ["header=" + ("true" if truthy(opts.get("header", False)) else "false")]
            args.append("delim='%s'" % str(opts.get("sep", opts.get("delimiter", ","))).replace("'", "''"))
            if cols:
                args.append("columns={" + ", ".join(f"'{k}': '{v}'" for k, v in cols.items()) + "}")
                if truthy(opts.get("header", False)):
                    args.append("skip=0")
            elif not truthy(opts.get("inferSchema", False)):
                args.append("all_varchar=true")
            if "nullValue" in opts:
                args.append("nullstr='%s'" % str(opts["nullValue"]).replace("'", "''"))
            if not truthy(opts.get("header", False)) and not cols:
                args.append("names=[" + ", ".join(f"'_c{i}'" for i in range(_csv_width(files[0]))) + "]")
            source = f"read_csv({_list_sql(files)}, {', '.join(args)}, union_by_name=true, hive_partitioning=true)"
        elif fmt == "json":
            files = [_list_data_files(p, "json") for p in paths]
            args = ["format='array'" if truthy(opts.get("multiLine", False)) else "format='newline_delimited'"]
            if cols:
                args.append("columns={" + ", ".join(f"'{k}': '{v}'" for k, v in cols.items()) + "}")
            source = f"read_json({_list_sql(files)}, {', '.join(args)}, union_by_name=true)"
        elif fmt == "parquet":
            files = [_list_data_files(p, "parquet") for p in paths]
            source = f"read_parquet({_list_sql(files)}, hive_partitioning=true, union_by_name=true)"
        elif fmt == "text":
            files = [_list_data_files(p, "") for p in paths]
            source = f"(SELECT line AS value FROM read_csv({_list_sql(files)}, columns={{'line': 'VARCHAR'}}, delim='\x01', header=false, quote=''))"
        else:
            raise _not_supported(f"Data source format {fmt!r}", "נתמכים: csv, json, parquet, text. פורמט delta זמין רק ב-Databricks.")
        view = f"__atlas_read_{next(_tmp_counter)}"
        try:
            con.execute(f'CREATE OR REPLACE TABLE "{view}" AS SELECT * FROM {source}')
            df = self.table(view)
            df.schema  # noqa: B018
            return df
        except duckdb.Error as e:
            if "No files found" in str(e):
                raise AnalysisException(f"[PATH_NOT_FOUND] Path does not exist: file:{paths[0]}. SQLSTATE: 42K03", "PATH_NOT_FOUND", "42K03") from None
            raise _translate(e, []) or e

    def csv(self, path, schema=None, **options):
        return self.load(path, "csv", schema, **options)

    def json(self, path, schema=None, **options):
        return self.load(path, "json", schema, **options)

    def parquet(self, *paths, **options):
        return self.load(list(paths) if len(paths) > 1 else paths[0], "parquet", None, **options)

    def text(self, path, **options):
        return self.load(path, "text", None, **options)

    def table(self, name):
        try:
            df = _ORIG_READ.fget(self._session).table(name)  # sqlframe's own reader: session.table() calls read.table()
            df.schema  # noqa: B018 - a missing table only fails here ("SELECT clause without selection list")
            return df
        except (ParseException, duckdb.Error):
            raise _translate(Exception(f"Table with name {name} does not exist"), []) from None


def _csv_width(pattern: str) -> int:
    import glob

    files = [pattern] if os.path.isfile(pattern) else sorted(glob.glob(pattern, recursive=True))
    for f in files:
        if os.path.isfile(f):
            with open(f, encoding="utf-8") as fh:
                line = fh.readline()
                return max(1, line.count(",") + 1)
    return 1


def _list_sql(files: list[str]) -> str:
    quoted = ["'" + f.replace("'", "''") + "'" for f in files]
    return quoted[0] if len(quoted) == 1 else "[" + ", ".join(quoted) + "]"


class AtlasWriter:
    def __init__(self, df):
        self._df = df
        self._format = "parquet"
        self._mode = "errorifexists"
        self._options: dict = {}
        self._partition_by: list[str] = []

    def format(self, source: str):
        self._format = source.lower()
        return self

    def mode(self, saveMode: str):
        m = str(saveMode).lower()
        self._mode = {"error": "errorifexists", "default": "errorifexists"}.get(m, m)
        if self._mode not in ("overwrite", "append", "ignore", "errorifexists"):
            raise IllegalArgumentException(f"Unknown save mode: {saveMode}. Accepted save modes are 'overwrite', 'append', 'ignore', 'error', 'errorifexists', 'default'.")
        return self

    def option(self, key, value):
        self._options[str(key)] = value
        return self

    def options(self, **opts):
        self._options.update(opts)
        return self

    def partitionBy(self, *cols):
        self._partition_by = list(cols[0]) if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else list(cols)
        return self

    def bucketBy(self, *a, **k):
        raise _not_supported("bucketBy", "bucketing דורש טבלאות מנוהלות של Spark; התרגול כאן הוא partitionBy.")

    def sortBy(self, *a, **k):
        return self

    def save(self, path=None, format=None, mode=None, partitionBy=None, **options):
        if format:
            self._format = format.lower()
        if mode:
            self.mode(mode)
        if partitionBy:
            self.partitionBy(*([partitionBy] if isinstance(partitionBy, str) else partitionBy))
        opts = {**self._options, **options}
        path = str(path)
        if os.path.exists(path):
            if self._mode == "errorifexists":
                raise AnalysisException(f"[PATH_ALREADY_EXISTS] Path file:{path} already exists. Set mode as \"overwrite\" to overwrite the existing path. SQLSTATE: 42K04", "PATH_ALREADY_EXISTS", "42K04")
            if self._mode == "ignore":
                return
            if self._mode == "overwrite":
                shutil.rmtree(path) if os.path.isdir(path) else os.remove(path)
        fmt = self._format
        if fmt not in ("parquet", "csv", "json"):
            raise _not_supported(f"Writing format {fmt!r}", "נתמכים: parquet, csv, json. כתיבת Delta זמינה רק ב-Databricks.")
        df = self._df
        session = df.session
        con = session._conn
        missing = [c for c in self._partition_by if c not in df.columns]
        if missing:
            raise AnalysisException(f"[COLUMN_NOT_FOUND] The column {_q(missing[0])} does not exist among the columns [{', '.join(df.columns)}]. SQLSTATE: 42703", "COLUMN_NOT_FOUND", "42703")
        view = "(" + _duck_sql(df) + ") AS __atlas_src"
        os.makedirs(path, exist_ok=True)
        token = uuid.uuid4().hex[:8]
        ext = {"parquet": "snappy.parquet", "csv": "csv", "json": "json"}[fmt]

        def copy_opts() -> str:
            parts = []
            if fmt == "parquet":
                parts.append("FORMAT PARQUET, COMPRESSION SNAPPY")
            elif fmt == "csv":
                header = str(opts.get("header", False)).lower() == "true"
                parts.append("FORMAT CSV, HEADER " + ("true" if header else "false"))
                if "sep" in opts or "delimiter" in opts:
                    parts.append("DELIMITER '%s'" % str(opts.get("sep", opts.get("delimiter"))).replace("'", "''"))
            else:
                parts.append("FORMAT JSON")
            return ", ".join(parts)

        def write_one(directory: str, query: str, index: int) -> None:
            os.makedirs(directory, exist_ok=True)
            target = os.path.join(directory, f"part-{index:05d}-{token}-c000.{ext}")
            con.execute(f"COPY ({query}) TO '{target}' ({copy_opts()})")

        all_cols = df.columns
        if self._partition_by:
            keep = [c for c in all_cols if c not in self._partition_by]
            if not keep:
                raise AnalysisException("[WRITE_PARTITION_COLUMNS_ONLY] Cannot use all columns for partition columns. SQLSTATE: 42000", "WRITE_PARTITION_COLUMNS_ONLY")
            pcols = ", ".join(f'"{c}"' for c in self._partition_by)
            keys = con.execute(f"SELECT DISTINCT {pcols} FROM {view} ORDER BY {pcols}").fetchall()
            for i, key in enumerate(keys):
                segs, conds = [], []
                for c, v in zip(self._partition_by, key):
                    sv = "__HIVE_DEFAULT_PARTITION__" if v is None else str(v)
                    segs.append(f"{c}={sv}")
                    conds.append(f'"{c}" IS NULL' if v is None else f'"{c}" = ' + ("'" + str(v).replace("'", "''") + "'" if not isinstance(v, (int, float)) else str(v)))
                sel = ", ".join(f'"{c}"' for c in keep)
                write_one(os.path.join(path, *segs), f"SELECT {sel} FROM {view} WHERE {' AND '.join(conds)}", i)
        else:
            write_one(path, f"SELECT * FROM {view}", 0)
        with open(os.path.join(path, "_SUCCESS"), "w", encoding="utf-8"):
            pass

    def parquet(self, path, mode=None, partitionBy=None, compression=None):
        return self.save(path, "parquet", mode, partitionBy)

    def csv(self, path, mode=None, header=None, sep=None, **options):
        if header is not None:
            options["header"] = header
        if sep is not None:
            options["sep"] = sep
        return self.save(path, "csv", mode, **options)

    def json(self, path, mode=None, **options):
        return self.save(path, "json", mode, **options)

    def saveAsTable(self, name, format=None, mode=None, partitionBy=None, **options):
        if mode is not None:
            self.mode(mode)  # validates the name and turns "error" into "errorifexists"
        m = self._mode
        con = self._df.session._conn
        sql = _duck_sql(self._df)
        exists = bool(con.execute("SELECT count(*) FROM duckdb_tables() WHERE table_name = ?", [name]).fetchone()[0])
        if exists and m == "errorifexists":
            raise AnalysisException(f"[TABLE_OR_VIEW_ALREADY_EXISTS] Cannot create table or view {_q(name)} because it already exists. SQLSTATE: 42P07", "TABLE_OR_VIEW_ALREADY_EXISTS", "42P07")
        if exists and m == "ignore":
            return
        if exists and m == "append":
            con.execute(f'INSERT INTO "{name}" {sql}')
        else:
            con.execute(f'CREATE OR REPLACE TABLE "{name}" AS {sql}')

    def insertInto(self, tableName, overwrite=None):
        con = self._df.session._conn
        sql = _duck_sql(self._df)
        if overwrite:
            con.execute(f'DELETE FROM "{tableName}"')
        con.execute(f'INSERT INTO "{tableName}" {sql}')


# ----------------------------------------------------------------------------------------------------------------------
# Functions module (pyspark.sql.functions)
# ----------------------------------------------------------------------------------------------------------------------


def _arg_name(a) -> str:
    if isinstance(a, str):
        return a
    if isinstance(a, _BaseColumn):
        e = a.expression
        if isinstance(e, exp.Alias):
            return e.alias
        if isinstance(e, exp.Column):
            return e.name
        if isinstance(e, exp.Literal):
            return str(e.this)
        return re.sub(r"`", "", e.sql(dialect="spark"))
    if isinstance(a, bool):
        return "true" if a else "false"
    if a is None:
        return "NULL"
    if isinstance(a, (list, tuple)):
        return ", ".join(_arg_name(x) for x in a)
    return str(a)


_NAME_FIX = {"countDistinct": "count", "count_distinct": "count", "mean": "avg", "sumDistinct": "sum", "sum_distinct": "sum", "stddev_samp": "stddev_samp"}


def _spark_auto_name(fname: str, args: tuple, kwargs: dict) -> str:
    base = _NAME_FIX.get(fname, fname)
    if fname in ("count", "countDistinct", "count_distinct") and len(args) == 1 and args[0] == "*":
        return "count(1)"
    parts = [_arg_name(a) for a in args]
    if fname in ("countDistinct", "count_distinct", "sumDistinct", "sum_distinct"):
        return f"{base}(DISTINCT {', '.join(parts)})"
    return f"{base}({', '.join(parts)})"


def _case_sensitive_ident(name: str):
    """A quoted identifier that sqlframe's SQL generation will not lower-case (same marker as its own display names)."""
    ident = exp.to_identifier(name, quoted=True)
    ident._meta = {"case_sensitive": True}
    return ident


def _alias(col, name: str):
    """col.alias(name) without sqlframe parsing `name` as SQL (which lowercases keywords such as DISTINCT)."""
    alias = exp.Alias(this=col.column_expression.copy(), alias=_case_sensitive_ident(name))
    alias._meta = {"display_name": name}  # sqlframe names the Row fields of collect() from this
    return type(col)(alias)


def _skip_nulls(column):
    """collect_list and collect_set drop nulls in Spark; `_patch_sql_generator` writes the filter."""
    for node in column.expression.find_all(exp.ArrayAgg):
        node.set("nulls_excluded", True)
    return column


def _wrap_function(name: str, fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        res = fn(*args, **kwargs)
        if isinstance(res, _BaseColumn) and name in ("countDistinct", "count_distinct", "sumDistinct", "sum_distinct"):
            return _alias(res, _spark_auto_name(name, args, kwargs))
        if isinstance(res, _BaseColumn) and isinstance(res.expression, exp.Alias):
            alias = res.expression.alias
            if re.fullmatch(r"[A-Za-z0-9_]+?__.*__", alias):  # the auto alias sqlframe gives to un-aliased functions
                return _alias(res, "col" if name == "explode" else _spark_auto_name(name, args, kwargs))
        return res

    return wrapper


# the spellings Spark's trunc and date_trunc accept, as DuckDB names them
_TRUNC_UNITS = {"yyyy": "year", "yy": "year", "mon": "month", "mm": "month", "q": "quarter", "dd": "day"}


def _build_functions_module(session_getter) -> types.ModuleType:
    mod = types.ModuleType("pyspark.sql.functions")
    for name in dir(_sf_functions):
        if name.startswith("_"):
            continue
        obj = getattr(_sf_functions, name)
        if callable(obj) and getattr(obj, "__module__", "").startswith("sqlframe"):
            setattr(mod, name, _wrap_function(name, obj))
        else:
            setattr(mod, name, obj)

    F = mod

    def broadcast(df):
        return df.hint("broadcast")

    def udf(f=None, returnType=None):
        def build(fn, rtype):
            if rtype is None:
                rtype = _types.StringType()
            name = re.sub(r"\W", "_", f"__atlas_udf_{getattr(fn, '__name__', 'f')}_{next(_tmp_counter)}")

            def make(*cols):
                session = session_getter()
                if not getattr(fn, "_atlas_registered", {}).get(id(session)):
                    _register_udf(session, name, fn, rtype)
                    reg = getattr(fn, "_atlas_registered", {})
                    reg[id(session)] = True
                    try:
                        fn._atlas_registered = reg  # type: ignore[attr-defined]
                    except AttributeError:
                        pass
                base = re.sub(r"\W", "_", getattr(fn, "__name__", "udf"))
                return _sf_functions.call_function(name, *cols).alias(f"{base}({', '.join(_arg_name(c) for c in cols)})")

            make.__name__ = getattr(fn, "__name__", "udf")
            make.func = fn  # type: ignore[attr-defined]
            make.returnType = rtype  # type: ignore[attr-defined]
            return make

        if f is not None and not callable(f):  # @udf("int") / udf("int")
            return lambda fn: build(fn, f)
        if f is None:
            return lambda fn: build(fn, returnType)
        return build(f, returnType)

    def pandas_udf(*a, **k):
        raise _not_supported("`pandas_udf`", "Pandas UDF דורש Arrow ו-JVM; בסימולציה השתמשו ב-`udf` רגיל או בפונקציות מובנות. ה-pandas UDF נלמד במעבדת Databricks.")

    def monotonically_increasing_id():
        return F.expr("(row_number() OVER ()) - 1").alias("monotonically_increasing_id()")

    def spark_partition_id():
        return F.lit(0).alias("SPARK_PARTITION_ID()")

    def input_file_name():
        return F.lit("").alias("input_file_name()")

    def explode_outer(col):
        # built from the column itself, not from its name: `split(tags, ",")` is an expression, not a column
        c = F.col(col) if isinstance(col, str) else col
        return F.explode(F.when(c.isNull() | (F.size(c) == 0), F.array(F.lit(None))).otherwise(c)).alias("col")

    def collect_list(col):
        return _skip_nulls(_collect_list(col))

    def collect_set(col):
        return _skip_nulls(_collect_set(col))

    def trunc(date, format):
        return _trunc(date, _TRUNC_UNITS.get(format.lower(), format))

    def date_trunc(format, timestamp):
        return _date_trunc(_TRUNC_UNITS.get(format.lower(), format), timestamp)

    def call_udf(udfName, *cols):
        return _sf_functions.call_function(udfName, *cols)

    _collect_list, _collect_set, _trunc, _date_trunc = mod.collect_list, mod.collect_set, mod.trunc, mod.date_trunc
    mod.collect_list = collect_list
    mod.collect_set = collect_set
    mod.trunc = trunc
    mod.date_trunc = date_trunc
    mod.broadcast = broadcast
    mod.udf = udf
    mod.pandas_udf = pandas_udf
    mod.monotonically_increasing_id = monotonically_increasing_id
    mod.spark_partition_id = spark_partition_id
    mod.input_file_name = input_file_name
    if not hasattr(_sf_functions, "explode_outer"):
        mod.explode_outer = explode_outer
    if not hasattr(_sf_functions, "call_udf"):
        mod.call_udf = call_udf
    return mod


def _register_udf(session, name: str, fn, rtype) -> None:
    ret = rtype if isinstance(rtype, str) else rtype.simpleString()
    from sqlframe.base.util import spark_to_sqlglot

    if not isinstance(rtype, str):
        ret = spark_to_sqlglot(rtype).sql(dialect="duckdb")
    session._conn.create_function(name, fn, return_type=ret, null_handling="special")


# ----------------------------------------------------------------------------------------------------------------------
# Session and install()
# ----------------------------------------------------------------------------------------------------------------------

_session = None
_functions_mod: types.ModuleType | None = None
_installed = False


def _get_session():
    global _session
    if _session is None:
        _session = _new_session()
    return _session


def _new_session():
    DuckDBSession._instance = None
    from sqlframe.base.session import _BaseSession

    _BaseSession._instance = None
    s = DuckDBSession()
    s._atlas_conf = {}
    # x / 0 is null, as in Spark 3.5 by default. DuckDB 1.x needs the first setting, 2.x has the second as well
    for setting in ("ieee_floating_point_ops", "error_on_division_by_zero"):
        try:
            s._conn.execute(f"SET {setting} = false")
        except duckdb.CatalogException:
            pass
    return s


class _Conf:
    def __init__(self):
        self._d = {
            "spark.sql.shuffle.partitions": "200",
            "spark.sql.autoBroadcastJoinThreshold": "-1",
            "spark.sql.ansi.enabled": "true",
            "spark.app.name": "atlas",
        }

    def set(self, key, value):
        self._d[str(key)] = str(value)

    def get(self, key, default=None):
        if key in self._d:
            return self._d[key]
        if default is None:
            raise AnalysisException(f"[SQL_CONF_NOT_FOUND] The SQL config {_q(key)} cannot be found. SQLSTATE: 42K0I", "SQL_CONF_NOT_FOUND")
        return default

    def unset(self, key):
        self._d.pop(key, None)


class _Builder:
    def __init__(self):
        self._conf: dict = {}

    def appName(self, name):
        self._conf["spark.app.name"] = name
        return self

    def master(self, master):
        return self

    def config(self, key=None, value=None, conf=None, *, map=None):
        if key is not None:
            self._conf[str(key)] = str(value)
        return self

    def enableHiveSupport(self):
        return self

    def getOrCreate(self):
        s = _get_session()
        for k, v in self._conf.items():
            s.conf.set(k, v)
        return s


class _SparkContext:
    def __init__(self, session):
        self._session = session
        self.appName = "atlas"
        self.master = "local[*]"
        self.defaultParallelism = 1

    def setLogLevel(self, level):
        return None

    def parallelize(self, *a, **k):
        raise _not_supported("`SparkContext.parallelize` (RDD)", "RDD אינו נתמך בסימולציה; השתמשו ב-`spark.createDataFrame`.")

    @property
    def version(self):
        return SPARK_VERSION


def _patch_types() -> None:
    """DuckDB's SUM(int) is HUGEINT (and unsigned ints exist); sqlframe cannot map those to Spark types.
    Spark says `bigint` for sum(int), so map the wide integers to LongType."""
    import sqlframe.base.dataframe as _sf_df
    import sqlframe.base.util as _sf_util

    orig = _sf_util.sqlglot_to_spark
    if getattr(orig, "_atlas", False):
        return
    wide = {
        exp.DataType.Type.INT128: _types.LongType,
        exp.DataType.Type.UINT128: _types.LongType,
        exp.DataType.Type.UBIGINT: _types.LongType,
        exp.DataType.Type.UINT: _types.LongType,
        exp.DataType.Type.USMALLINT: _types.IntegerType,
        exp.DataType.Type.UTINYINT: _types.ShortType,
    }

    def sqlglot_to_spark(dtype):
        if dtype.this in wide:
            return wide[dtype.this]()
        if dtype.this == exp.DataType.Type.ARRAY and dtype.expressions:
            return _types.ArrayType(sqlglot_to_spark(dtype.expressions[0]))
        return orig(dtype)

    sqlglot_to_spark._atlas = True  # type: ignore[attr-defined]
    _sf_util.sqlglot_to_spark = sqlglot_to_spark
    _sf_df.sqlglot_to_spark = sqlglot_to_spark


def _patch_column_alias() -> None:
    """Spark keeps the case of `.alias("Total")`; sqlframe lower-cases the identifier (display_name keeps the original)."""
    orig = _BaseColumn.alias
    if getattr(orig, "_atlas", False):
        return

    @functools.wraps(orig)
    def alias(self, name, *names):
        res = orig(self, name, *names)
        e = res.expression
        if not names and isinstance(name, str) and isinstance(e, exp.Alias):
            ident = e.args.get("alias")
            if isinstance(ident, exp.Identifier) and not ident.args.get("quoted") and ident.name != name and ident.name == name.lower():
                e.set("alias", _case_sensitive_ident(name))
        return res

    alias._atlas = True  # type: ignore[attr-defined]
    _BaseColumn.alias = alias
    for cls in (getattr(_BaseColumn, "__subclasses__", lambda: [])()):
        if "alias" in vars(cls):
            cls.alias = alias


_using_joins = 0
_FULL_OR_RIGHT = {"full", "outer", "fullouter", "right", "rightouter"}


def _patch_using_join() -> None:
    """full / right join on column names: the key is `coalesce(left, right)`, which sqlframe loses at the next step
    (it resolves the name against the left table again, so a right-only key turns into null). Materialise the join."""
    original = DuckDBDataFrame.join

    def join(self, other, on=None, how="inner", **kwargs):
        global _using_joins
        out = original(self, other, on, how, **kwargs)
        keys = [on] if isinstance(on, str) else on
        if str(how).lower().replace("_", "") in _FULL_OR_RIGHT and keys and all(isinstance(k, str) for k in keys):
            _using_joins += 1
            return out.alias(f"atlas_using_{_using_joins}")
        return out

    DuckDBDataFrame.join = _keep_wrapped(join, original)


def _patch_column_lookup() -> None:
    """Spark matches column names case-insensitively. sqlframe lower-cases the name it looks for but not the
    (case-kept) column it compares with, so `withColumn` added a duplicate of `Total` and renaming it failed."""

    original = DuckDBDataFrame.withColumns.__wrapped__

    def withColumns(self, *colsMap):
        # after sqlframe moves a step into a CTE, `columns` is lower-cased and the real spelling is in the mapping
        columns = [self.display_name_mapping.get(c, c).strip("`") for c in self.columns]
        new = list(colsMap[0]) if len(colsMap) == 1 else []
        if all(n == n.lower() and n.isidentifier() for n in columns + new):
            return original(self, *colsMap)  # sqlframe is right for plain lower-case names
        names = [n.lower() for n in columns]
        exprs = [_alias(_sf_functions.col(exp.column(n, quoted=True)), n) for n in columns]
        for name, value in colsMap[0].items():
            item = _alias(self._ensure_and_normalize_col(value), name)
            if name.lower() in names:
                exprs[names.index(name.lower())] = item
            else:
                names.append(name.lower())
                exprs.append(item)
        result = self.select.__wrapped__(self, *exprs)
        result.display_name_mapping.update({self.session._normalize_string(n): n for n in colsMap[0]})
        return result

    def _rename_columns(self, cols_map, raise_on_missing):
        """sqlframe's own in-place rename, matching without case. Spark: renaming a missing column does nothing."""
        df = self
        if df.last_op == Operation.INIT:
            df = df._convert_leaf_to_cte()
            df.last_op = Operation.NO_OP
        if Operation.SELECT < df.last_op:
            df = df._convert_leaf_to_cte()
        expression = df.expression.copy()
        outer = expression.find(exp.Select)
        wanted = {k.lower(): v for k, v in cols_map.items()}
        updates = {}
        for i, projection in enumerate(outer.expressions if outer else []):
            new_name = wanted.get(projection.alias_or_name.lower())
            if new_name is None:
                continue
            inner = projection.this if isinstance(projection, exp.Alias) else projection
            alias = exp.Alias(this=inner.copy(), alias=_case_sensitive_ident(new_name))
            alias._meta = {"display_name": new_name}
            outer.expressions[i] = alias
            updates[df.session._normalize_string(new_name)] = new_name
        result = df.copy(expression=expression)
        result.last_op = Operation.SELECT
        result.display_name_mapping.update(updates)
        return result

    DuckDBDataFrame.withColumns = operation(Operation.SELECT)(withColumns)
    lowered = DuckDBDataFrame.columns.fget

    def columns(self):
        # a step that moved into a CTE reports `total` for `Total`: show the spelling the column was given
        return [self.display_name_mapping.get(c, c).strip("`") if c == c.lower() else c for c in lowered(self)]

    DuckDBDataFrame.columns = property(columns)
    DuckDBDataFrame._rename_columns = _rename_columns


_INT_TYPES = (exp.DataType.Type.TINYINT, exp.DataType.Type.SMALLINT, exp.DataType.Type.INT, exp.DataType.Type.BIGINT)


def _patch_sql_generator() -> None:
    """Three places where the same SQL means something else in DuckDB than in Spark."""
    from sqlglot.dialects.duckdb import DuckDB

    generator = DuckDB.Generator
    cast_sql, arrayagg_sql, window_sql = generator.cast_sql, generator.arrayagg_sql, generator.window_sql

    def cast(self, expression, safe_prefix=None):
        """A fraction cast to an integer is cut in Spark (2.7 is 2); DuckDB rounds it."""
        plain = cast_sql(self, expression, safe_prefix)
        inner = expression.this
        if expression.to.this not in _INT_TYPES or isinstance(inner, exp.Null) or (isinstance(inner, exp.Literal) and (inner.is_string or inner.is_int)):
            return plain
        if inner.find(exp.Explode, exp.Unnest):  # may not be repeated, nor sit inside a CASE
            return plain
        value = self.sql(inner)
        kind = f"TYPEOF({value})"
        cut = f"{safe_prefix or ''}CAST(TRUNC(TRY_CAST({value} AS DOUBLE)) AS {self.sql(expression, 'to')})"
        return f"CASE WHEN {kind} IN ('DOUBLE', 'FLOAT') OR {kind} LIKE 'DECIMAL%' THEN {cut} ELSE {plain} END"

    def arrayagg(self, expression):
        """A group with nothing but nulls collects an empty array, not null."""
        sql = arrayagg_sql(self, expression)
        if expression.args.get("nulls_excluded") and not isinstance(expression.parent, exp.Window):
            return f"COALESCE({sql}, [])"
        return sql

    def window(self, expression):
        sql = window_sql(self, expression)
        if isinstance(expression.this, exp.ArrayAgg) and expression.this.args.get("nulls_excluded"):
            return f"COALESCE({sql}, [])"
        return sql

    generator.cast_sql = cast
    generator.arrayagg_sql = arrayagg
    generator.window_sql = window


def _patch_windows() -> None:
    from sqlframe.base.window import WindowSpec

    order_by, over = WindowSpec.orderBy, _BaseColumn.over

    def orderBy(self, *cols):
        """Spark sorts nulls first in ascending order; DuckDB sorts them last unless told."""
        spec = order_by(self, *cols)
        order = spec.expression.args.get("order")
        if order is not None:
            order.set("expressions", [e if isinstance(e, exp.Ordered) else exp.Ordered(this=e, desc=False, nulls_first=True) for e in order.expressions])
        return spec

    def _over(self, window):
        """first/last(ignorenulls=True): sqlframe writes a FILTER, which DuckDB refuses for a window function."""
        expression = self.expression
        inner = expression.this if isinstance(expression, exp.Alias) else expression
        if isinstance(inner, exp.Filter) and isinstance(inner.this, (exp.First, exp.Last)):
            value = exp.LastValue if isinstance(inner.this, exp.Last) else exp.FirstValue
            self = type(self)(exp.IgnoreNulls(this=value(this=inner.this.this.copy())))
        return over(self, window)

    WindowSpec.orderBy = orderBy
    _BaseColumn.over = _over


def _patch_once() -> None:
    if getattr(DuckDBDataFrame, "_atlas_patched", False):
        return
    _patch_types()
    _patch_sql_generator()
    _patch_windows()
    _patch_using_join()
    _patch_column_lookup()
    _patch_column_alias()
    DuckDBDataFrame.show = _show
    DuckDBDataFrame.printSchema = _print_schema
    DuckDBDataFrame.dtypes = property(_dtypes)
    DuckDBDataFrame.selectExpr = _select_expr
    DuckDBDataFrame.tail = _tail
    DuckDBDataFrame.describe = _describe
    DuckDBDataFrame.sample = _sample
    DuckDBDataFrame.subtract = lambda self, other: self.distinct().exceptAll(other.distinct())
    DuckDBDataFrame.take = _take
    DuckDBDataFrame.sortWithinPartitions = _sort_within_partitions
    DuckDBDataFrame.rollup = _rollup_cube("rollup")
    DuckDBDataFrame.cube = _rollup_cube("cube")
    DuckDBDataFrame.rdd = property(_rdd)
    DuckDBDataFrame.mapInPandas = _unsupported_method("`mapInPandas`", "פעולה זו דורשת pandas על אשכול; השתמשו בפונקציות מובנות או ב-udf.")
    DuckDBDataFrame.mapInArrow = _unsupported_method("`mapInArrow`", "פעולה זו דורשת Arrow על אשכול.")
    DuckDBDataFrame.foreach = _unsupported_method("`foreach`", "foreach רץ על ה-executors; בסימולציה אספו עם collect().")
    DuckDBDataFrame.foreachPartition = _unsupported_method("`foreachPartition`", "foreachPartition רץ על ה-executors.")
    DuckDBSession.readStream = property(lambda self: (_ for _ in ()).throw(_not_supported("Structured Streaming", "סטרימינג מוסבר בשיעורים ומתורגל ב-Databricks.")))
    DuckDBGroupedData.applyInPandas = _unsupported_method("`applyInPandas`", "פעולה זו דורשת pandas על אשכול; השתמשו בפונקציות חלון או ב-agg.")
    DuckDBDataFrame.writeStream = property(lambda self: (_ for _ in ()).throw(_not_supported("Structured Streaming", "סטרימינג מוסבר בשיעורים ומתורגל ב-Databricks.")))
    DuckDBDataFrame.write = property(_write_property)
    DuckDBDataFrame.explain = lambda self, extended=None, mode=None: print(
        _explain_text(self, "extended" if extended is True else (mode or (extended if isinstance(extended, str) else "simple")))
    )
    DuckDBDataFrame.cache = _noop("cache")
    DuckDBDataFrame.persist = _noop("persist")
    DuckDBDataFrame.unpersist = _noop("unpersist")
    DuckDBDataFrame.checkpoint = _noop("checkpoint")
    DuckDBDataFrame.localCheckpoint = _noop("localCheckpoint")
    DuckDBDataFrame.repartition = _noop("repartition")
    DuckDBDataFrame.repartitionByRange = _noop("repartitionByRange")
    DuckDBDataFrame.coalesce = _noop("coalesce")
    DuckDBDataFrame.isStreaming = property(lambda self: False)
    DuckDBDataFrame.is_cached = property(lambda self: False)
    DuckDBGroupedData.pivot = _pivot(DuckDBGroupedData.pivot)
    DuckDBDataFrame.select = _select_keeps_case(DuckDBDataFrame.select)
    for method in ("agg", "count", "sum", "avg", "mean", "min", "max"):
        setattr(DuckDBGroupedData, method, _group_keeps_case(method, getattr(DuckDBGroupedData, method)))
    DuckDBSession.read = property(_read_property)
    DuckDBSession.sparkContext = property(lambda self: _SparkContext(self))
    DuckDBSession.version = SPARK_VERSION
    DuckDBSession.conf = property(lambda self: self.__dict__.setdefault("_atlas_conf_obj", _Conf()))
    DuckDBSession.newSession = lambda self: self
    DuckDBSession.stop = lambda self: reset()
    DuckDBSession.getActiveSession = staticmethod(lambda: _session)

    DuckDBDataFrame.fillna = _fillna_typed(DuckDBDataFrame.fillna)
    _guard_class(DuckDBDataFrame, True)
    _guard_class(DuckDBGroupedData, True)
    _guard_class(DuckDBDataFrameNaFunctions, True)
    for method in ("sql", "table", "createDataFrame", "range"):
        orig = getattr(DuckDBSession, method)
        setattr(DuckDBSession, method, _guard_session(orig))
    DuckDBDataFrame._atlas_patched = True


def _guard_session(fn):
    @functools.wraps(fn)
    def wrapper(self, *args, **kwargs):
        global _depth
        if _depth > 0:
            return fn(self, *args, **kwargs)
        _depth += 1
        try:
            res = fn(self, *args, **kwargs)
            if isinstance(res, DuckDBDataFrame):
                res.schema  # noqa: B018
            return res
        except BaseException as e:  # noqa: BLE001
            translated = _translate(e, [])
            if translated is None:
                raise
            raise translated from None
        finally:
            _depth -= 1

    return wrapper


def reset():
    """Forget the session, its views, UDFs and the temporary tables: the next getOrCreate() starts clean."""
    global _session
    if _session is not None:
        try:
            _session._conn.close()
        except Exception:  # noqa: BLE001
            pass
    _session = None
    DuckDBSession._instance = None


def session():
    """A fresh session (what `spark` is in problems and in the sandbox)."""
    reset()
    return _get_session()


def _module(name: str, **attrs) -> types.ModuleType:
    m = types.ModuleType(name)
    m.__dict__.update(attrs)
    if "." in name:
        m.__package__ = name.rsplit(".", 1)[0]
    return m


def install() -> None:
    """Register `pyspark`, `pyspark.sql`, `pyspark.sql.functions` ... so that real PySpark code imports and runs."""
    global _installed, _functions_mod
    _patch_once()
    if _installed:
        return
    _functions_mod = _build_functions_module(_get_session)

    class _Meta(type):
        def __instancecheck__(cls, obj):
            return isinstance(obj, DuckDBSession)

    SparkSession = _Meta(
        "SparkSession",
        (),
        {"builder": _Builder(), "getActiveSession": staticmethod(lambda: _session), "__new__": lambda cls, *a, **k: _get_session()},
    )

    errors = _module(
        "pyspark.errors",
        PySparkException=PySparkException,
        AnalysisException=AnalysisException,
        ParseException=ParseException,
        IllegalArgumentException=IllegalArgumentException,
        ArithmeticException=ArithmeticException,
        NumberFormatException=NumberFormatException,
        PythonException=PythonException,
        PySparkNotImplementedError=PySparkNotImplementedError,
        UnsupportedOperationException=UnsupportedOperationException,
    )
    errors.exceptions = _module("pyspark.errors.exceptions", captured=_module("pyspark.errors.exceptions.captured", **{
        k: getattr(errors, k) for k in ("AnalysisException", "ParseException", "IllegalArgumentException", "ArithmeticException", "PythonException")}))
    sql_utils = _module("pyspark.sql.utils", AnalysisException=AnalysisException, ParseException=ParseException,
                        IllegalArgumentException=IllegalArgumentException, PythonException=PythonException)
    window = _module("pyspark.sql.window", Window=Window, WindowSpec=WindowSpec)
    types_mod = _module("pyspark.sql.types", **{n: getattr(_types, n) for n in dir(_types) if not n.startswith("_")})
    dataframe = _module("pyspark.sql.dataframe", DataFrame=DuckDBDataFrame, DataFrameNaFunctions=DuckDBDataFrameNaFunctions)
    column = _module("pyspark.sql.column", Column=Column)
    group = _module("pyspark.sql.group", GroupedData=DuckDBGroupedData)
    readwriter = _module("pyspark.sql.readwriter", DataFrameReader=AtlasReader, DataFrameWriter=AtlasWriter)
    session_mod = _module("pyspark.sql.session", SparkSession=SparkSession)
    sql_mod = _module(
        "pyspark.sql",
        SparkSession=SparkSession,
        DataFrame=DuckDBDataFrame,
        Column=Column,
        Row=Row,
        GroupedData=DuckDBGroupedData,
        DataFrameReader=AtlasReader,
        DataFrameWriter=AtlasWriter,
        Window=Window,
        WindowSpec=WindowSpec,
        functions=_functions_mod,
        types=types_mod,
        window=window,
        utils=sql_utils,
        dataframe=dataframe,
        column=column,
        group=group,
        readwriter=readwriter,
        session=session_mod,
    )
    storage = _module("pyspark.storagelevel", StorageLevel=type("StorageLevel", (), {
        "MEMORY_ONLY": "MEMORY_ONLY", "MEMORY_AND_DISK": "MEMORY_AND_DISK", "DISK_ONLY": "DISK_ONLY", "MEMORY_AND_DISK_SER": "MEMORY_AND_DISK_SER"}))
    top = _module(
        "pyspark",
        __version__=SPARK_VERSION,
        sql=sql_mod,
        errors=errors,
        StorageLevel=storage.StorageLevel,
        storagelevel=storage,
        SparkContext=_SparkContext,
        __atlas__=ATLAS_NOTE,
    )
    top.__path__ = []  # makes it a package for the import system
    for m in (sql_mod, errors):
        m.__path__ = []
    for name, m in {
        "pyspark": top,
        "pyspark.sql": sql_mod,
        "pyspark.sql.functions": _functions_mod,
        "pyspark.sql.types": types_mod,
        "pyspark.sql.window": window,
        "pyspark.sql.utils": sql_utils,
        "pyspark.sql.dataframe": dataframe,
        "pyspark.sql.column": column,
        "pyspark.sql.group": group,
        "pyspark.sql.readwriter": readwriter,
        "pyspark.sql.session": session_mod,
        "pyspark.errors": errors,
        "pyspark.errors.exceptions": errors.exceptions,
        "pyspark.errors.exceptions.captured": errors.exceptions.captured,
        "pyspark.storagelevel": storage,
    }.items():
        sys.modules[name] = m
    _installed = True
