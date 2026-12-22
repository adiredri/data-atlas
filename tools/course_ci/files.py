"""The project file explorer (/project/files): every file and folder of the platform repository, with its explanation.

Inputs
  * the platform checkout (`Content.platform`, pinned in platform.lock): the tree and the source text;
  * `course/files/*.yaml`: the Hebrew explanations (format: course/files/README.md).

Outputs (inside the content directory)
  * `files-tree-N.json`   one record per folder and file, with its explanation (read whole by the page);
  * `files/<hash>.json`   the source text of one file, fetched when the file is opened.

`check` fails on an explanation or a trail station that points at nothing, so a rename in the platform is noticed when the
pin moves. A file without an explanation is only a warning until `require_all: true` (course/files/_settings.yaml).
"""

from __future__ import annotations

import hashlib
import json
import subprocess
from pathlib import Path
from typing import Any

from .common import ERROR, WARN, Content, load_yaml_text, read_lock

MAX_SOURCE_BYTES = 200_000
ENTRY_FIELDS = {"summary", "layer", "name", "what", "place", "without", "question", "links"}
REQUIRED_FIELDS = ("summary", "name", "what", "place", "without", "question")


def platform_paths(root: Path) -> list[str]:
    """Every file the platform repository tracks, as posix paths."""
    try:
        out = subprocess.run(["git", "-C", str(root), "ls-files", "-z"], capture_output=True, check=True).stdout.decode("utf8")
        paths = [p for p in out.split("\0") if p]
    except (OSError, subprocess.CalledProcessError):
        paths = []
    if not paths and root.is_dir():
        paths = [p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file() and ".git" not in p.parts]
    return sorted(paths)


def folders_of(paths: list[str]) -> set[str]:
    out: set[str] = set()
    for p in paths:
        parts = p.split("/")[:-1]
        out.update("/".join(parts[: i + 1]) for i in range(len(parts)))
    return out


def load_notes(c: Content) -> dict[str, Any]:
    """The YAML of course/files merged: entries by path, trails, local-only names, settings."""
    notes: dict[str, Any] = {"entries": {}, "trails": [], "local": [], "require_all": False, "problems": []}
    d = c.repo / "course" / "files"
    for f in sorted(d.glob("*.yaml")) if d.is_dir() else []:
        where = f.relative_to(c.repo).as_posix()
        data = load_yaml_text(f.read_text(encoding="utf8")) or {}
        if not isinstance(data, dict):
            notes["problems"].append((where, "the file must be a mapping"))
            continue
        for path, entry in (data.get("entries") or {}).items():
            if path in notes["entries"]:
                notes["problems"].append((where, f"{path} is explained twice"))
            if not isinstance(entry, dict) or set(entry) - ENTRY_FIELDS:
                extra = sorted(set(entry) - ENTRY_FIELDS) if isinstance(entry, dict) else entry
                notes["problems"].append((where, f"{path}: unknown fields {extra}"))
                continue
            notes["entries"][path] = entry
        notes["trails"] += data.get("trails") or []
        notes["local"] += data.get("local") or []
        if data.get("require_all"):
            notes["require_all"] = True
    return notes


def _lines(path: Path) -> list[str]:
    return path.read_text(encoding="utf8", errors="replace").splitlines()


def station_lines(path: Path, match: list[str]) -> tuple[list[int], list[str]]:
    """The 1-based line numbers of the first line holding each `match` text, and the texts found nowhere."""
    text = _lines(path)
    found, missing = [], []
    for needle in match:
        n = next((i + 1 for i, line in enumerate(text) if needle in line), 0)
        if n:
            found.append(n)
        else:
            missing.append(needle)
    return sorted(set(found)), missing


def check(c: Content) -> None:
    paths = platform_paths(c.platform)
    if not paths:
        return  # no checkout: the code_refs check already says so
    notes = load_notes(c)
    for where, msg in notes["problems"]:
        c.add(ERROR, "files", where, msg)
    known = set(paths) | folders_of(paths)
    for path, entry in notes["entries"].items():
        if path not in known:
            c.add(ERROR, "files", "course/files", f"{path} is explained but is not in the platform repository")
        gone = [f for f in REQUIRED_FIELDS if not entry.get(f)]
        if gone and notes["require_all"]:
            c.add(ERROR, "files", "course/files", f"{path}: missing {', '.join(gone)}")
        q = entry.get("question")
        if q and not (isinstance(q, dict) and q.get("q") and q.get("a")):
            c.add(ERROR, "files", "course/files", f"{path}: question needs q and a")
    for trail in notes["trails"]:
        for i, st in enumerate(trail.get("stations") or [], 1):
            where = f"trail {trail.get('id')} station {i}"
            path = st.get("path")
            if path not in paths:
                c.add(ERROR, "files", where, f"{path} is not a file in the platform repository")
                continue
            for needle in station_lines(c.platform / path, st.get("match") or [])[1]:
                c.add(ERROR, "files", where, f"no line of {path} holds {needle!r}")
    missing = sorted(known - set(notes["entries"]))
    if missing:
        level = ERROR if notes["require_all"] else WARN
        c.add(level, "files", "course/files", f"{len(missing)} files and folders have no explanation (first: {', '.join(missing[:5])})")


def build(c: Content, out: Path) -> tuple[list[dict], None]:
    """Write files/<hash>.json for every file; return the tree records (for write_area)."""
    paths = platform_paths(c.platform)
    notes = load_notes(c)
    src_dir = out / "files"
    src_dir.mkdir(parents=True, exist_ok=True)
    for old in src_dir.glob("*.json"):
        old.unlink()

    lessons: dict[str, list[dict]] = {}
    for doc in sorted(c.lessons.values(), key=lambda d: str(d.front.get("id"))):
        for path in dict.fromkeys(r.get("path") for r in doc.front.get("code_refs") or []):
            lessons.setdefault(str(path), []).append({"id": doc.front.get("id"), "title": doc.front.get("title_he")})

    items: list[dict] = []
    for path in sorted(folders_of(paths)):
        items.append({"id": path, "dir": True, **notes["entries"].get(path, {})})
    for path in paths:
        data = (c.platform / path).read_bytes()
        item: dict[str, Any] = {"id": path, **notes["entries"].get(path, {})}
        if len(data) > MAX_SOURCE_BYTES or b"\0" in data:
            item["binary"] = True
        else:
            text = data.decode("utf8", errors="replace")
            body = json.dumps({"path": path, "source": text}, ensure_ascii=False, separators=(",", ":")).encode("utf8")
            digest = hashlib.sha1(body).hexdigest()[:12]  # noqa: S324 - a cache key
            name = f"{hashlib.sha1(path.encode('utf8')).hexdigest()[:12]}.json"  # noqa: S324
            (src_dir / name).write_bytes(body)
            item["src"] = f"files/{name}?v={digest}"
            item["lines"] = len(text.splitlines())
        if path in lessons:
            item["lessons"] = lessons[path]
        items.append(item)

    trails = []
    for trail in notes["trails"]:
        stations = [
            {**{k: v for k, v in st.items() if k != "match"}, "lines": station_lines(c.platform / st["path"], st.get("match") or [])[0]}
            for st in trail.get("stations") or []
            if st.get("path") in paths
        ]
        trails.append({**trail, "stations": stations})
    lock = read_lock()
    items.append({"id": "@meta", "repo": lock.get("repo", "adiredri/atlas-platform"), "sha": lock.get("sha", "main"), "trails": trails, "local": notes["local"]})
    return items, None
