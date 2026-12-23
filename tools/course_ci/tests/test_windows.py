"""The site and the content tools are also built on Windows, on the owner's computer."""

import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]


def test_no_two_paths_differ_only_by_case():
    """Windows file names ignore case, and imports leave the extension out: trackMap.ts once shadowed TrackMap.tsx."""
    files = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True).stdout.decode("utf8")
    seen: dict[str, str] = {}
    clashes = []
    for name in filter(None, files.split("\0")):
        key = re.sub(r"\.(tsx?|jsx?)$", "", name).lower()
        if key in seen and re.sub(r"\.(tsx?|jsx?)$", "", seen[key]) != re.sub(r"\.(tsx?|jsx?)$", "", name):
            clashes.append((seen[key], name))
        seen[key] = name
    assert clashes == []


def test_the_python_checker_keeps_system_root(monkeypatch):
    from tools.course_ci.problems import _child_env

    monkeypatch.setenv("SystemRoot", r"C:\Windows")
    assert _child_env()["SystemRoot"] == r"C:\Windows"
    monkeypatch.delenv("SystemRoot")
    assert "SystemRoot" not in _child_env()
