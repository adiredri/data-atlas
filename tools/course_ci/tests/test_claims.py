"""Term claims (course/content2/claims): the check that keeps parallel threads from creating the same term twice."""

from __future__ import annotations

CLAIM = "content2/claims/B1.yaml"
OTHER = "content2/claims/B2.yaml"


def _file(thread: str, terms: list[str]) -> str:
    rows = "\n".join(f"  - {t}" for t in terms)
    return f'thread: {thread}\nscope: "test claims"\nmodules: [m36]\nterms:\n{rows}\n'


def _term(i: str, en: str, he: str = "מונח בדיקה", domain: str = "processing") -> str:
    return f'{{id: {i}, en: "{en}", he: "{he}", domain: {domain}}}'


def test_valid_claims_pass(sandbox):
    sandbox.write(CLAIM, _file("B1", [_term("ndarray", "NumPy ndarray"), _term("broadcasting", "Broadcasting")]))
    sandbox.write(OTHER, _file("B2", [_term("github-issue", "GitHub issue")]))
    assert sandbox.errors("claims") == []


def test_same_id_in_two_threads_is_an_error(sandbox):
    sandbox.write(CLAIM, _file("B1", [_term("ndarray", "NumPy ndarray")]))
    sandbox.write(OTHER, _file("B2", [_term("ndarray", "Array")]))
    assert any("also claimed by thread B1" in e for e in sandbox.errors("claims"))


def test_claim_that_collides_with_an_existing_term_is_an_error(sandbox):
    # `scd2` exists in the examples: claiming its id, its English name or its Hebrew name must fail
    sandbox.write(CLAIM, _file("B1", [_term("slowly-changing-dim", "SCD Type 2"), _term("scd-two", "Two", "ממד משתנה לאט, סוג 2")]))
    errs = sandbox.errors("claims")
    assert len([e for e in errs if "collides with the existing term 'scd2'" in e]) == 2


def test_claim_matches_an_existing_alias(sandbox):
    sandbox.mutate("glossary/terms/join.yaml", lambda d: d.setdefault("aliases", []).append("inner join thing"))
    sandbox.write(CLAIM, _file("B1", [_term("inner-join-thing", "Inner join thing")]))
    assert any("collides with the existing term 'join'" in e for e in sandbox.errors("claims"))


def test_unknown_domain_is_an_error(sandbox):
    sandbox.write(CLAIM, _file("B1", [_term("ndarray", "NumPy ndarray", domain="no-such-domain")]))
    assert any("domain 'no-such-domain'" in e for e in sandbox.errors("claims"))


def test_a_claimed_term_that_exists_is_not_a_collision_with_itself(sandbox):
    sandbox.write(CLAIM, _file("B1", [_term("scd2", "SCD Type 2", "ממד משתנה לאט, סוג 2", "storage")]))
    assert sandbox.errors("claims") == []


def test_file_name_must_match_the_thread(sandbox):
    sandbox.write(CLAIM, _file("B2", [_term("ndarray", "NumPy ndarray")]))
    assert any("file name must be B2.yaml" in e for e in sandbox.errors("claims"))


def test_real_claim_files_cover_the_planned_threads():
    import yaml

    from tools.course_ci.common import REPO_ROOT

    folder = REPO_ROOT / "course" / "content2" / "claims"
    counts = {p.stem: len(yaml.safe_load(p.read_text(encoding="utf8"))["terms"]) for p in folder.glob("*.yaml")}
    # the management glossary threads have exact targets (Content 2 plan, X0 item 3)
    # G3 was 110; b2b-vs-b2c was later merged into the existing b2b-b2c entry
    assert (counts["G1"], counts["G2"], counts["G3"]) == (130, 120, 109)
    assert {"B1", "B2", "B3", "B4", "C1", "C2", "C3", "C4", "C5", "C6", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "R1", "R2", "R3", "R4", "R6", "R7"} <= set(counts)
