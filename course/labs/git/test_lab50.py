"""Module m50 (Git and GitHub): the eight labs and two repository checks.

    python -m pytest course/labs/git/test_lab50.py -q                 # reference solutions pass
    python -m pytest course/labs/git/test_lab50.py -q -k lab2         # one lab

Your own work: build the starting repo, solve it, then check it (see labs.py):

    python course/labs/git/labs.py setup 2 /tmp/lab2
    python course/labs/git/labs.py check 2 /tmp/lab2
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
import labs  # noqa: E402

REPO = Path(__file__).resolve().parents[3]


@pytest.mark.parametrize("n", labs.LABS, ids=[f"lab{n}" for n in labs.LABS])
def test_lab_not_solved_before_the_work(n, tmp_path):
    labs._fn("setup", n)(tmp_path / "r")
    assert labs._fn("check", n)(tmp_path / "r"), "check must fail on the starting repo"


@pytest.mark.parametrize("n", labs.LABS, ids=[f"lab{n}" for n in labs.LABS])
def test_lab_reference_solution_passes(n, tmp_path):
    d = tmp_path / "r"
    labs._fn("setup", n)(d)
    labs._fn("reference", n)(d)
    assert labs._fn("check", n)(d) == []


def test_workflows_have_triggers_and_least_privilege():
    """Lesson 9 and 10: every workflow names its triggers, and none asks for write-all."""
    files = sorted((REPO / ".github" / "workflows").glob("*.yml"))
    assert files
    for f in files:
        doc = yaml.safe_load(f.read_text(encoding="utf-8"))
        assert doc.get(True) or doc.get("on"), f"{f.name}: no trigger"  # YAML 1.1 reads `on` as True
        assert doc.get("permissions") != "write-all", f"{f.name}: write-all"
        assert "jobs" in doc


def test_release_versions_agree():
    """Lesson 12: the release routine keeps four places in step."""
    version = (REPO / "course" / "VERSION").read_text().strip()
    pkg = re.search(r'"version":\s*"([^"]+)"', (REPO / "site" / "package.json").read_text()).group(1)
    assert version == pkg
    changelog = (REPO / "CHANGELOG.md").read_text(encoding="utf-8")
    assert "## [Unreleased]" in changelog
    assert re.search(rf"## \[{re.escape(version)}\] - \d{{4}}-\d{{2}}-\d{{2}}", changelog) or version in changelog
