"""Module m55 (GitHub as a platform): labs for the nine lessons. Plain pytest, no network, no GitHub account.

    python -m pytest course/labs/github/test_lab55.py -q            # everything
    python -m pytest course/labs/github/test_lab55.py -q -k codeowners   # one lesson's lab
    python course/labs/github/audit.py                               # the audit report on this repo and the platform pin

The -k names per lesson: l1 codeowners, l2 oidc, l3 closing, l4 wip, l5 pwn, l6 merge_methods or required_check,
l7 matrix, l8 dependabot or workflow_audit, l9 tag_filter.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audit  # noqa: E402

REPO = audit.REPO
PLATFORM = REPO / "platform-src"


# ---- l1: organisations, teams, CODEOWNERS -------------------------------------------------

def test_codeowners_file_of_this_repo_is_valid_and_has_a_catch_all():
    text = (REPO / ".github" / "CODEOWNERS").read_text(encoding="utf-8")
    rules, errors = audit.parse_codeowners(text)
    assert errors == []
    assert any(p == "*" for p, _ in rules), "a catch-all rule means no file is ever ownerless"


def test_codeowners_last_matching_rule_wins():
    text = "* @org/platform\n/course/ @org/content\n/course/schema/ @org/platform @org/content\n"
    rules, errors = audit.parse_codeowners(text)
    assert errors == []
    assert audit.code_owner_of(rules, "README.md") == ["@org/platform"]
    assert audit.code_owner_of(rules, "course/modules/m55/m55-l1.md") == ["@org/content"]
    assert audit.code_owner_of(rules, "course/schema/lesson.schema.json") == ["@org/platform", "@org/content"]


def test_codeowners_rejects_what_github_does_not_support():
    _, errors = audit.parse_codeowners("!docs/ @a\n/data[0-9]/ @b\nsrc/ not-an-owner\n")
    assert len(errors) == 3


# ---- l2: OIDC instead of stored keys --------------------------------------------------------

def test_oidc_subject_formats():
    assert audit.oidc_subject("acme/pay", environment="prod") == "repo:acme/pay:environment:prod"
    assert audit.oidc_subject("acme/pay", ref="refs/heads/main") == "repo:acme/pay:ref:refs/heads/main"
    assert audit.oidc_subject("acme/pay", pull_request=True) == "repo:acme/pay:pull_request"


def test_oidc_trust_policy_scopes_who_can_assume_the_role():
    prod_only = "repo:acme/pay:environment:prod"
    assert audit.trust_allows(prod_only, audit.oidc_subject("acme/pay", environment="prod"))
    assert not audit.trust_allows(prod_only, audit.oidc_subject("acme/pay", environment="dev"))
    assert not audit.trust_allows(prod_only, audit.oidc_subject("acme/pay", pull_request=True))
    # the lazy policy that lets any branch, tag and pull request of any repo in the org in:
    assert audit.trust_allows("repo:acme/*", audit.oidc_subject("acme/other", pull_request=True))


def test_oidc_platform_infra_workflow_asks_for_id_token_and_stores_no_client_secret():
    f = PLATFORM / ".github" / "workflows" / "cd-infra.yml"
    if not f.exists():
        pytest.skip("platform-src is not checked out (scripts/fetch-platform.sh)")
    doc = yaml.safe_load(f.read_text(encoding="utf-8"))
    assert doc["permissions"]["id-token"] == "write"
    assert "AZURE_CLIENT_SECRET" not in f.read_text(encoding="utf-8")


# ---- l3: issues that close ------------------------------------------------------------------

def test_closing_keywords_need_one_keyword_per_issue():
    assert audit.closing_issues("Closes #12") == [12]
    assert audit.closing_issues("Fixes #3 and resolves #4") == [3, 4]
    assert audit.closing_issues("Closes #1, #2") == [1], "the second issue stays open"
    assert audit.closing_issues("See #9 for context") == []


# ---- l4: a Kanban board and its WIP limit -----------------------------------------------------

def test_wip_violations():
    board = [{"status": "In progress"}] * 4 + [{"status": "Review"}] * 2 + [{"status": "Todo"}] * 9
    assert audit.wip_violations(board, {"In progress": 3, "Review": 3}) == {"In progress": 1}


# ---- l5: fork pull requests and the pwn request ---------------------------------------------

def test_pwn_request_is_found():
    bad = yaml.safe_load(
        """
on: pull_request_target
permissions: {contents: read}
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with: {ref: "${{ github.event.pull_request.head.sha }}"}
      - run: ./run-tests.sh
"""
    )
    findings = audit.audit_workflow(bad, "bad.yml")
    assert any(f.startswith("pwn-request") for f in findings)


def test_no_workflow_in_this_repo_or_the_platform_uses_pull_request_target():
    for root in (REPO, PLATFORM):
        wf = root / ".github" / "workflows"
        if not wf.is_dir():
            continue
        for name, findings in audit.audit_workflows(wf).items():
            assert not [f for f in findings if f.startswith(("pull_request_target", "pwn-request"))], name


# ---- l6: pull requests in depth -----------------------------------------------------------

@pytest.mark.parametrize(
    "method,new_commits,linear",
    [("merge", 6, False), ("squash", 1, True), ("rebase", 5, True)],
)
def test_merge_methods(method, new_commits, linear):
    r = audit.merge_result(method, 5)
    assert (r["new_commits"], r["linear"]) == (new_commits, linear)


def test_required_check_stuck_when_paths_filter_skips_the_change():
    site_filter = ["site/**", "course/**"]
    assert audit.required_check_stuck(site_filter, ["README.md"]) is True
    assert audit.required_check_stuck(site_filter, ["README.md", "course/VERSION"]) is False


# ---- l7: matrix, cache, environments ------------------------------------------------------

def test_matrix_size_with_exclude_and_include():
    m = {"os": ["ubuntu", "windows"], "py": ["3.10", "3.11", "3.12"]}
    assert audit.matrix_size(m) == 6
    assert audit.matrix_size({**m, "exclude": [{"os": "windows", "py": "3.10"}]}) == 5
    assert audit.matrix_size({**m, "include": [{"os": "ubuntu", "py": "3.13"}]}) == 7
    assert audit.matrix_size({**m, "include": [{"os": "ubuntu", "py": "3.11", "experimental": True}]}) == 6


def test_matrix_stays_under_the_documented_256_job_limit():
    big = {"a": list(range(16)), "b": list(range(16))}
    assert audit.matrix_size(big) == 256


def test_platform_prod_deploy_is_behind_an_environment():
    f = PLATFORM / ".github" / "workflows" / "cd-databricks.yml"
    if not f.exists():
        pytest.skip("platform-src is not checked out")
    doc = yaml.safe_load(f.read_text(encoding="utf-8"))
    assert doc["jobs"]["deploy-prod"]["environment"] == "prod"
    assert doc["concurrency"]["cancel-in-progress"] is False, "never cancel a deploy half way"


# ---- l8: supply chain ---------------------------------------------------------------------------

def test_dependabot_config_of_this_repo():
    doc = yaml.safe_load((REPO / ".github" / "dependabot.yml").read_text(encoding="utf-8"))
    assert audit.audit_dependabot(doc) == []


def test_dependabot_audit_finds_the_classic_mistakes():
    doc = {"version": 2, "updates": [{"package-ecosystem": "pip", "directory": "/"}]}
    findings = audit.audit_dependabot(doc)
    assert any(f.startswith("no-schedule") for f in findings)
    assert any(f.startswith("missing-ecosystem") for f in findings)
    assert any(f.startswith("no-directory") for f in audit.audit_dependabot({"version": 2, "updates": [{"package-ecosystem": "pip"}]}))


def test_workflow_audit_finds_injection_floating_refs_and_wide_permissions():
    bad = yaml.safe_load(
        """
on: issues
permissions: write-all
jobs:
  triage:
    runs-on: ubuntu-latest
    steps:
      - uses: someone/tool@main
      - uses: other/tool@v1
      - run: echo "${{ github.event.issue.title }}"
"""
    )
    rules = {f.split(":")[0] for f in audit.audit_workflow(bad, "bad.yml")}
    assert {"write-all", "floating-ref", "unpinned-third-party", "script-injection", "no-timeout"} <= rules


def test_workflow_audit_of_the_platform_pin_finds_no_floating_ref():
    wf = PLATFORM / ".github" / "workflows"
    if not wf.is_dir():
        pytest.skip("platform-src is not checked out")
    for name, findings in audit.audit_workflows(wf).items():
        assert not [f for f in findings if f.startswith("floating-ref")], name


def test_first_party_actions_of_this_repo_use_a_version_tag_not_a_branch():
    for name, findings in audit.audit_workflows(REPO / ".github" / "workflows").items():
        assert not [f for f in findings if f.startswith("floating-ref")], name


# ---- l9: releases ----------------------------------------------------------------------------

def test_tag_filter_matches():
    assert audit.tag_filter_matches(["v*"], "v1.2.0")
    assert audit.tag_filter_matches(["v*"], "version-x"), "v* is wide: it also matches this"
    assert not audit.tag_filter_matches(["v*"], "platform-v0.4.0"), "the platform's tags never start its prod deploy"
    assert not audit.tag_filter_matches(["platform-v*"], "v1.2.0")
    assert audit.tag_filter_matches(["platform-v*"], "platform-v0.4.0")
    assert not audit.tag_filter_matches(["v*"], "v1/2"), "* does not cross a slash"
