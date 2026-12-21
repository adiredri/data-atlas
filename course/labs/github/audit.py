"""Small, dependency-light checks for the GitHub-as-a-platform module (m55).

Everything here is plain Python plus PyYAML. It never calls GitHub: it reads files that GitHub reads
(`CODEOWNERS`, workflow YAML, `dependabot.yml`) and applies rules from the lessons.

    python course/labs/github/audit.py            # audit this repository and the pinned platform checkout
"""

from __future__ import annotations

import itertools
import re
import sys
from pathlib import Path

import yaml

REPO = Path(__file__).resolve().parents[3]

# Actions that GitHub itself publishes. Everything else is "third party" and a bigger supply-chain risk.
FIRST_PARTY_OWNERS = {"actions", "github"}
FLOATING_REFS = {"main", "master", "latest", "HEAD"}
SHA_RE = re.compile(r"^[0-9a-f]{40}$")
# Event fields an outsider controls. Putting them inside a `run:` script is script injection.
UNTRUSTED_CONTEXT = re.compile(
    r"\$\{\{\s*github\.(event\.(issue\.title|issue\.body|pull_request\.title|pull_request\.body|"
    r"comment\.body|review\.body|head_commit\.message)|head_ref)\s*\}\}"
)


# ---------------------------------------------------------------- CODEOWNERS

def parse_codeowners(text: str) -> tuple[list[tuple[str, list[str]]], list[str]]:
    """Return (rules, errors). A rule is (pattern, owners); the LAST matching rule wins on GitHub."""
    rules: list[tuple[str, list[str]]] = []
    errors: list[str] = []
    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.split(" #", 1)[0].strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split()
        pattern, owners = parts[0], parts[1:]
        if pattern.startswith("!"):
            errors.append(f"line {n}: negation (!) is not supported in CODEOWNERS")
        if "[" in pattern:
            errors.append(f"line {n}: character ranges ([ ]) are not supported in CODEOWNERS")
        bad = [o for o in owners if not (o.startswith("@") or re.fullmatch(r"[^@\s]+@[^@\s]+", o))]
        if bad:
            errors.append(f"line {n}: owner must be @user, @org/team or an email: {bad}")
        rules.append((pattern, owners))
    return rules, errors


def code_owner_of(rules: list[tuple[str, list[str]]], path: str) -> list[str]:
    """Owners of `path`: the last rule that matches (a simplified gitignore match)."""
    owners: list[str] = []
    for pattern, who in rules:
        if _glob_match(pattern, path):
            owners = who
    return owners


def _glob_match(pattern: str, path: str) -> bool:
    anchored = pattern.startswith("/")
    pat = pattern.lstrip("/")
    if pat.endswith("/"):
        pat += "**"
    rx = re.escape(pat).replace(r"\*\*", ".*").replace(r"\*", "[^/]*").replace(r"\?", "[^/]")
    if anchored or "/" in pat.rstrip("/"):
        return re.fullmatch(rx, path) is not None or (not pat.endswith("**") and path.startswith(pat.rstrip("/") + "/"))
    return re.search(rf"(^|/){rx}(/|$)", path) is not None


# ---------------------------------------------------------------- workflows

def _triggers(doc: dict) -> dict:
    on = doc.get("on", doc.get(True))  # YAML 1.1 reads the key `on` as the boolean True
    if isinstance(on, str):
        return {on: None}
    if isinstance(on, list):
        return {k: None for k in on}
    return on or {}


def audit_workflow(doc: dict, name: str = "workflow") -> list[str]:
    """Findings for one parsed workflow. Each finding is `<rule>: <detail>`."""
    out: list[str] = []
    jobs = doc.get("jobs") or {}
    top_perm = doc.get("permissions")
    if top_perm == "write-all":
        out.append(f"write-all: {name} gives every job write access")
    for jid, job in jobs.items():
        if top_perm is None and "permissions" not in job and "uses" not in job:
            out.append(f"no-permissions: job {jid} relies on the repository default for GITHUB_TOKEN")
        if "timeout-minutes" not in job and "uses" not in job:
            out.append(f"no-timeout: job {jid} can run for the 6 hour default")
        for step in job.get("steps") or []:
            use = step.get("uses")
            if use and "@" in use and not use.startswith("./"):
                action, ref = use.split("@", 1)
                owner = action.split("/", 1)[0]
                if ref in FLOATING_REFS:
                    out.append(f"floating-ref: {use} follows a moving branch")
                elif owner not in FIRST_PARTY_OWNERS and not SHA_RE.match(ref):
                    out.append(f"unpinned-third-party: {use} is a tag, not a commit SHA")
            run = step.get("run") or ""
            if UNTRUSTED_CONTEXT.search(run):
                out.append(f"script-injection: job {jid} puts event text inside a run script")
            if use and use.startswith("actions/checkout") and "pull_request_target" in _triggers(doc):
                ref = str((step.get("with") or {}).get("ref", ""))
                if "head" in ref:
                    out.append("pwn-request: pull_request_target checks out the pull request head")
    if "pull_request_target" in _triggers(doc):
        out.append("pull_request_target: runs with the base repository's secrets; review it by hand")
    return out


def audit_workflows(directory: Path) -> dict[str, list[str]]:
    result: dict[str, list[str]] = {}
    for f in sorted(directory.glob("*.y*ml")):
        doc = yaml.safe_load(f.read_text(encoding="utf-8")) or {}
        result[f.name] = audit_workflow(doc, f.name)
    return result


# ---------------------------------------------------------------- matrix and OIDC helpers

def matrix_size(matrix: dict) -> int:
    """How many jobs `strategy.matrix` creates: product of the axes, minus `exclude`, plus `include`."""
    axes = {k: v for k, v in matrix.items() if k not in ("include", "exclude")}
    combos = [dict(zip(axes, vals)) for vals in itertools.product(*axes.values())] if axes else []

    def hit(combo: dict, rule: dict) -> bool:
        return all(combo.get(k) == v for k, v in rule.items())

    combos = [c for c in combos if not any(hit(c, e) for e in matrix.get("exclude", []))]
    extra = 0
    for inc in matrix.get("include", []):
        # an include that only adds keys to existing combinations adds no job; a new combination adds one
        matches = [c for c in combos if all(c.get(k) == v for k, v in inc.items() if k in axes)]
        if not matches:
            extra += 1
    return len(combos) + extra


def oidc_subject(repo: str, *, environment: str | None = None, ref: str | None = None, pull_request: bool = False) -> str:
    """The default `sub` claim GitHub puts in the OIDC token (classic format)."""
    if environment:
        return f"repo:{repo}:environment:{environment}"
    if pull_request:
        return f"repo:{repo}:pull_request"
    return f"repo:{repo}:ref:{ref}"


def trust_allows(condition: str, subject: str) -> bool:
    """A cloud trust policy compares `sub` with a string or a `*` pattern (as AWS StringLike does)."""
    rx = re.escape(condition).replace(r"\*", ".*")
    return re.fullmatch(rx, subject) is not None


# ---------------------------------------------------------------- dependabot

def audit_dependabot(doc: dict) -> list[str]:
    out: list[str] = []
    updates = doc.get("updates") or []
    if doc.get("version") != 2:
        out.append("version: dependabot.yml must say version: 2")
    ecosystems = {u.get("package-ecosystem") for u in updates}
    if "github-actions" not in ecosystems:
        out.append("missing-ecosystem: github-actions is not updated")
    for u in updates:
        eco = u.get("package-ecosystem")
        if "schedule" not in u or "interval" not in (u.get("schedule") or {}):
            out.append(f"no-schedule: {eco} has no schedule.interval")
        if "directory" not in u and "directories" not in u:
            out.append(f"no-directory: {eco} must say where its manifest lives (`/` for the repository root)")
    return out


# ---------------------------------------------------------------- issues, boards, merges, tags

CLOSING = re.compile(r"\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+(?:[\w.-]+/[\w.-]+)?#(\d+)", re.I)


def closing_issues(body: str) -> list[int]:
    """Issues a merged pull request closes. Every issue needs its own keyword: `Closes #1, #2` closes only #1."""
    return [int(n) for _, n in CLOSING.findall(body)]


def wip_violations(items: list[dict], limits: dict[str, int]) -> dict[str, int]:
    """Kanban: columns whose number of items is above the work-in-progress limit. Returns column -> excess."""
    counts: dict[str, int] = {}
    for item in items:
        counts[item["status"]] = counts.get(item["status"], 0) + 1
    return {col: counts[col] - lim for col, lim in limits.items() if counts.get(col, 0) > lim}


def merge_result(method: str, commits: int) -> dict:
    """What lands on the base branch for a pull request of `commits` commits."""
    if method == "merge":
        return {"new_commits": commits + 1, "original_shas_kept": True, "linear": False}
    if method == "squash":
        return {"new_commits": 1, "original_shas_kept": False, "linear": True}
    if method == "rebase":
        return {"new_commits": commits, "original_shas_kept": False, "linear": True}
    raise ValueError(method)


def required_check_stuck(paths_filter: list[str], changed: list[str]) -> bool:
    """A required status check whose workflow has a `paths` filter stays 'Expected' forever when no changed file matches."""
    return not any(_glob_match(p, f) or _fnmatch_paths(p, f) for p in paths_filter for f in changed)


def _fnmatch_paths(pattern: str, path: str) -> bool:
    rx = re.escape(pattern).replace(r"\*\*", ".*").replace(r"\*", "[^/]*")
    return re.fullmatch(rx, path) is not None


def tag_filter_matches(patterns: list[str], tag: str) -> bool:
    """`on.push.tags` filters use glob patterns where `*` does not cross `/` and `**` does."""
    return any(re.fullmatch(re.escape(p).replace(r"\*\*", ".*").replace(r"\*", "[^/]*"), tag) for p in patterns)


def main() -> int:
    for label, root in (("this repository", REPO), ("platform-src (pinned)", REPO / "platform-src")):
        wf = root / ".github" / "workflows"
        if not wf.is_dir():
            print(f"[{label}] not available")
            continue
        print(f"[{label}]")
        for name, findings in audit_workflows(wf).items():
            print(f"  {name}: {len(findings)} finding(s)")
            for item in findings:
                print(f"    - {item}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
