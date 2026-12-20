"""Lab 53 check: a system teardown whose every claim points at evidence that exists.

    python -m pytest course/labs/systems/lab53_teardown/test_lab53.py -q

Point ATLAS_LAB53_DIR at the folder that holds your own teardown.yaml. The reference tears down this repository
(data-atlas); if you tore down another repository, set ATLAS_LAB53_REPO to its root.
The tests read structure and check that evidence exists. They cannot tell whether the file really supports the claim.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

import pytest
import yaml

HERE = Path(__file__).resolve().parent
TARGET = Path(os.environ.get("ATLAS_LAB53_DIR") or HERE / "reference").resolve()
REPO = Path(os.environ.get("ATLAS_LAB53_REPO") or HERE.parents[3]).resolve()
REPORT = yaml.safe_load((TARGET / "teardown.yaml").read_text(encoding="utf8"))

QUESTIONS = [
    "q1_context",
    "q2_containers",
    "q3_data_flow",
    "q4_nfr",
    "q5_decisions",
    "q6_risks",
    "q7_health",
]
LEVELS = {"claimed", "observed", "measured"}
SEVERITIES = {"high", "medium", "low"}
HEBREW = re.compile(r"[\u0590-\u05ff]")
ABSOLUTE = re.compile(r"\b(always|never|guaranteed|100%|impossible)\b|תמיד|אף פעם|מובטח|בלתי אפשרי")


def all_claims():
    for q in QUESTIONS:
        for claim in REPORT[q]["claims"]:
            yield q, claim


def split_evidence(item: str) -> tuple[str, str | None]:
    path, _, anchor = item.partition("::")
    return path, (anchor or None)


def all_evidence():
    for q, c in all_claims():
        for e in c.get("evidence", []):
            yield f"{q}", e
    for r in REPORT["risks"]:
        for e in r.get("evidence", []):
            yield r["id"], e
    for item in REPORT["checked_not_a_finding"]:
        for e in item.get("evidence", []):
            yield "checked_not_a_finding", e


# --- structure --------------------------------------------------------------------------------------------------


def test_structure_has_the_seven_questions_each_with_a_summary_and_claims():
    for q in QUESTIONS:
        assert q in REPORT, f"missing question {q}"
        assert HEBREW.search(REPORT[q]["summary"]), f"{q}: the summary is written in Hebrew"
        assert len(REPORT[q]["claims"]) >= 1, f"{q}: at least one claim"
    assert sum(len(REPORT[q]["claims"]) for q in QUESTIONS) >= 15


def test_structure_every_claim_has_text_a_known_level_and_evidence():
    for q, c in all_claims():
        assert c["text"].strip(), f"{q}: empty claim"
        assert c["level"] in LEVELS, f"{q}: level must be one of {sorted(LEVELS)}"
        assert c["evidence"], f"{q}: a claim without evidence is an opinion: {c['text'][:40]}"


def test_structure_risks_are_complete():
    risks = REPORT["risks"]
    assert len(risks) >= 5, "at least five risks"
    ids = [r["id"] for r in risks]
    assert len(set(ids)) == len(ids), "risk ids are unique"
    for r in risks:
        assert r["severity"] in SEVERITIES
        for field in ("text", "mitigation", "owner"):
            assert str(r[field]).strip(), f"{r['id']}: empty {field}"
        assert r["evidence"], f"{r['id']}: a risk needs evidence"


# --- evidence ---------------------------------------------------------------------------------------------------


def test_evidence_every_path_exists_and_every_anchor_text_is_in_the_file():
    for where, item in all_evidence():
        path, anchor = split_evidence(item)
        target = REPO / path
        assert target.exists(), f"{where}: evidence file not found: {path}"
        if anchor:
            assert target.is_file(), f"{where}: an anchor needs a file, not a folder: {path}"
            text = target.read_text(encoding="utf8", errors="replace")
            assert anchor in text, f"{where}: {anchor!r} does not appear in {path}"


def test_evidence_the_report_shows_a_check_that_found_nothing():
    assert REPORT["checked_not_a_finding"], "list what looked like a finding and was not, with the reason"
    for item in REPORT["checked_not_a_finding"]:
        assert item["why"].strip() and item["evidence"]


# --- honesty ----------------------------------------------------------------------------------------------------


def test_honest_a_measured_claim_names_the_command_and_the_date():
    measured = [c for _, c in all_claims() if c["level"] == "measured"]
    assert measured, "at least one claim you measured yourself, not only read"
    for c in measured:
        assert c.get("command", "").strip(), "a measured claim states the command"
        assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(c.get("checked_on", ""))), "and the date, YYYY-MM-DD"


def test_honest_a_claimed_level_never_carries_an_absolute_word():
    for q, c in all_claims():
        if c["level"] == "claimed":
            assert not ABSOLUTE.search(c["text"]), f"{q}: a claim you only read cannot say 'always' or 'never'"


def test_honest_there_are_unknowns_and_each_says_how_to_find_out():
    unknowns = REPORT["unknowns"]
    assert len(unknowns) >= 3
    for u in unknowns:
        assert u["what"].strip() and u["how_to_find_out"].strip()


def test_honest_at_most_three_high_severity_risks():
    high = [r for r in REPORT["risks"] if r["severity"] == "high"]
    assert len(high) <= 3, "when everything is high, nothing is: rank them"


# --- the summary for the steering committee ---------------------------------------------------------------------


def test_summary_fits_a_page_and_points_at_real_risks():
    ex = REPORT["executive_summary"]
    words = len(ex["verdict"].split())
    assert 30 <= words <= 180, f"{words} words: 30 to 180"
    ids = {r["id"] for r in REPORT["risks"]}
    assert 1 <= len(ex["top_risks"]) <= 3
    assert set(ex["top_risks"]) <= ids, "the top risks are ids from the risk list"


def test_summary_asks_for_decisions_with_an_owner_and_a_date():
    asks = REPORT["executive_summary"]["asks"]
    assert len(asks) >= 1
    for a in asks:
        assert a["decision"].strip() and a["owner"].strip()
        assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(a["by_when"]))


# --- the facts tool ---------------------------------------------------------------------------------------------


@pytest.fixture()
def mini_repo(tmp_path: Path) -> Path:
    (tmp_path / ".github" / "workflows").mkdir(parents=True)
    (tmp_path / ".github" / "workflows" / "ci.yml").write_text(
        "jobs:\n  a:\n    steps:\n"
        "      - uses: actions/checkout@v4\n"
        f"      - uses: actions/setup-python@{'a' * 40}\n",
        encoding="utf8",
    )
    adr = tmp_path / "docs" / "adr"
    adr.mkdir(parents=True)
    (adr / "0001-first.md").write_text("# 1", encoding="utf8")
    (adr / "0002-second.md").write_text("# 2", encoding="utf8")
    (adr / "0002-also-second.md").write_text("# 2b", encoding="utf8")
    (tmp_path / "tests").mkdir()
    (tmp_path / "tests" / "test_a.py").write_text("def test_a(): pass\n", encoding="utf8")
    (tmp_path / "pyproject.toml").write_text('[project.scripts]\nrun = "pkg:main"\n', encoding="utf8")
    (tmp_path / "README.md").write_text("# x", encoding="utf8")
    return tmp_path


def run_facts(root: Path) -> dict:
    sys.path.insert(0, str(HERE))
    try:
        import repo_facts
    finally:
        sys.path.remove(str(HERE))
    return repo_facts.collect(root)


def test_facts_counts_adrs_flags_a_repeated_number_and_unpinned_actions(mini_repo: Path):
    facts = run_facts(mini_repo)
    assert facts["adrs"] == {"count": 3, "duplicate_numbers": ["0002"]}
    assert facts["workflows"]["actions_not_pinned_to_a_commit"] == ["actions/checkout@v4"]
    assert facts["tests"]["test_files"] == 1
    assert facts["entry_points"]["pyproject_scripts"] == ["run"]
    assert facts["docs_present"]["README.md"] is True and facts["docs_present"]["CONTRIBUTING.md"] is False


def test_facts_says_when_history_cannot_be_measured(mini_repo: Path):
    assert run_facts(mini_repo)["history"]["available"] is False
    subprocess.run(["git", "-C", str(mini_repo), "init", "-q"], check=True)
    subprocess.run(
        ["git", "-C", str(mini_repo), "-c", "user.name=t", "-c", "user.email=t@t", "add", "."], check=True
    )
    subprocess.run(
        ["git", "-C", str(mini_repo), "-c", "user.name=Ada", "-c", "user.email=a@a", "commit", "-qm", "x"],
        check=True,
    )
    history = run_facts(mini_repo)["history"]
    assert history["available"] is True
    assert history["authors"] == [{"name": "Ada", "commits": 1}]
