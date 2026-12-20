"""First-hour facts about a repository, collected the same way every time (lab 53, lesson m53-l2).

    python course/labs/systems/lab53_teardown/repo_facts.py <repo root>

Standard library only. The output is a JSON object you paste into the `facts` block of your teardown report.
Every number comes from files or from git, never from a guess. When git history is missing or shallow, the
fact says so instead of reporting a misleading count.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

SKIP_DIRS = {".git", "node_modules", "dist", "build", "__pycache__", ".venv", "platform-src"}
FULL_SHA = re.compile(r"@[0-9a-f]{40}\b")
USES = re.compile(r"^\s*-?\s*uses:\s*(\S+)", re.MULTILINE)


def _git(root: Path, *args: str) -> str | None:
    try:
        out = subprocess.run(
            ["git", "-C", str(root), *args], capture_output=True, text=True, timeout=60, check=True
        )
    except (OSError, subprocess.SubprocessError):
        return None
    return out.stdout


def files(root: Path) -> list[Path]:
    """Tracked files when git knows the repo, otherwise a plain walk that skips vendored folders."""
    listed = _git(root, "ls-files")
    if listed:
        return [root / line for line in listed.splitlines() if line]
    return [
        p
        for p in root.rglob("*")
        if p.is_file() and not (set(p.relative_to(root).parts) & SKIP_DIRS)
    ]


def extensions(paths: list[Path]) -> dict[str, int]:
    counts = Counter(p.suffix.lower() or "(none)" for p in paths)
    return dict(counts.most_common(8))


def workflows(root: Path) -> dict:
    wf_dir = root / ".github" / "workflows"
    names = sorted(p.name for p in wf_dir.glob("*.y*ml")) if wf_dir.is_dir() else []
    unpinned: list[str] = []
    for name in names:
        for ref in USES.findall((wf_dir / name).read_text(encoding="utf8", errors="replace")):
            if ref.startswith("./") or ref.startswith("docker://"):
                continue
            if not FULL_SHA.search(ref):
                unpinned.append(ref)
    return {"files": names, "actions_not_pinned_to_a_commit": sorted(set(unpinned))}


def adrs(root: Path) -> dict:
    folder = root / "docs" / "adr"
    numbers = [p.name[:4] for p in folder.glob("[0-9][0-9][0-9][0-9]-*.md")] if folder.is_dir() else []
    dupes = sorted(n for n, c in Counter(numbers).items() if c > 1)
    return {"count": len(numbers), "duplicate_numbers": dupes}


def tests(paths: list[Path], root: Path) -> dict:
    rels = [p.relative_to(root).as_posix() for p in paths]
    pattern = re.compile(
        r"(^|/)(test_[^/]+\.py|[^/]+_test\.py|[^/]+\.(test|spec)\.([jt]sx?|sql))$"
    )
    return {"test_files": sum(1 for r in rels if pattern.search(r))}


def entry_points(root: Path) -> dict:
    found: dict[str, list[str]] = {}
    pyproject = root / "pyproject.toml"
    if pyproject.exists():
        text = pyproject.read_text(encoding="utf8")
        block = re.search(r"\[project\.scripts\](.*?)(\n\[|\Z)", text, re.DOTALL)
        if block:
            found["pyproject_scripts"] = re.findall(r"^([\w.-]+)\s*=", block.group(1), re.MULTILINE)
    for pkg in [root / "package.json", root / "site" / "package.json"]:
        if pkg.exists():
            scripts = json.loads(pkg.read_text(encoding="utf8")).get("scripts", {})
            found[pkg.relative_to(root).as_posix() + " scripts"] = sorted(scripts)
    return found


def history(root: Path) -> dict:
    shallow = (_git(root, "rev-parse", "--is-shallow-repository") or "").strip()
    if shallow == "":
        return {"available": False, "note": "not a git checkout"}
    if shallow == "true":
        return {"available": False, "note": "shallow checkout: authors and hotspots cannot be measured here"}
    authors = _git(root, "shortlog", "-sn", "HEAD") or ""
    people = [line.split("\t", 1) for line in authors.splitlines() if "\t" in line]
    changed = _git(root, "log", "--name-only", "--pretty=format:", "-n", "500") or ""
    hot = Counter(line for line in changed.splitlines() if line.strip())
    return {
        "available": True,
        "authors": [{"name": name.strip(), "commits": int(count)} for count, name in people][:5],
        "hotspots_last_500_commits": [{"path": p, "changes": n} for p, n in hot.most_common(5)],
    }


def docs(root: Path) -> dict:
    names = ["README.md", "CLAUDE.md", "CONTRIBUTING.md", "CHANGELOG.md", "LICENSE", "docs/architecture.md"]
    return {n: (root / n).exists() for n in names}


def collect(root: Path) -> dict:
    root = root.resolve()
    paths = files(root)
    tops = sorted({p.relative_to(root).parts[0] for p in paths if len(p.relative_to(root).parts) > 1})
    return {
        "root": root.name,
        "tracked_files": len(paths),
        "top_level_folders": tops,
        "extensions": extensions(paths),
        "docs_present": docs(root),
        "workflows": workflows(root),
        "adrs": adrs(root),
        "tests": tests(paths, root),
        "entry_points": entry_points(root),
        "history": history(root),
    }


def main(argv: list[str] | None = None) -> None:
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1 or not Path(args[0]).is_dir():
        print("usage: python repo_facts.py <repo root>", file=sys.stderr)
        raise SystemExit(2)
    print(json.dumps(collect(Path(args[0])), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
