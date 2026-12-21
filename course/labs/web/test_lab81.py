"""Module m81 (building web software): one lab per lesson. Plain pytest, no network.

    python -m pytest course/labs/web/test_lab81.py -q                 # everything
    python -m pytest course/labs/web/test_lab81.py -q -k contrast      # one lesson's lab

The -k names per lesson: l1 contrast or sidebar or sides, l2 control or debounce or percent, l3 route or cache or bundle,
l4 jwt or cors or bucket or request, l5 nplus or migration or idempotent or visible or queue, l6 breaking or rollout or deploy.
"""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import webkit as w  # noqa: E402

# ---- l1 ----------------------------------------------------------------------------------------------------------------------


def test_contrast_black_on_white_is_21_to_1():
    assert w.contrast_ratio("#000000", "#ffffff") == pytest.approx(21.0, rel=1e-3)


def test_contrast_grey_text_fails_aa_for_body_but_passes_for_large_text():
    assert not w.passes_aa("#8a8a8a", "#ffffff")
    assert w.passes_aa("#767676", "#ffffff")  # the lightest grey that still passes on white is #767676
    assert w.passes_aa("#8a8a8a", "#ffffff", large_text=False) is False
    assert w.passes_aa("#949494", "#ffffff", large_text=True)


def test_sidebar_modes_follow_the_window_width():
    assert [w.sidebar_mode(x) for x in (390, 1024, 1366, 1440)] == ["drawer", "icons", "full", "full"]


def test_sides_of_next_and_previous_mirror_in_rtl():
    assert w.next_button_side("ltr") == ("right", "left")
    assert w.next_button_side("rtl") == ("left", "right")


# ---- l2 ----------------------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "n, multiple, free_text, want",
    [
        (1, False, False, "toggle"),
        (3, False, False, "segmented-control"),
        (12, False, False, "listbox"),
        (420, False, False, "combobox"),
        (5, True, False, "checkbox-group"),
        (40, True, False, "multi-select-combobox"),
        (0, False, True, "text-input"),
    ],
)
def test_control_fits_the_number_of_values(n, multiple, free_text, want):
    assert w.choose_control(n, multiple=multiple, free_text=free_text) == want


def test_debounce_sends_one_request_per_pause():
    d = w.Debouncer(300)
    for t, v in [(0, "ב"), (100, "בי"), (200, "ביט"), (250, "ביטו")]:
        d.call(t, v)
    d.tick(400)
    assert d.fired == []
    d.tick(560)
    assert d.fired == ["ביטו"]


def test_percent_rule_is_the_same_on_both_sides():
    assert w.validate_percent("7.5") == (True, "")
    assert w.validate_percent("140")[0] is False
    assert w.validate_percent("abc")[0] is False


# ---- l3 ----------------------------------------------------------------------------------------------------------------------


def test_route_static_beats_parameter_and_params_are_returned():
    routes = ["/", "/lesson/:id", "/lesson/new", "/term/:id"]
    assert w.match_route(routes, "/lesson/new") == ("/lesson/new", {})
    assert w.match_route(routes, "/lesson/m81-l3/") == ("/lesson/:id", {"id": "m81-l3"})
    assert w.match_route(routes, "/") == ("/", {})
    assert w.match_route(routes, "/nope") is None


def test_cache_policy_hashed_assets_are_immutable_and_the_entry_page_is_not():
    assert w.cache_policy("/assets/index-3fa91c2d.js").endswith("immutable")
    assert "must-revalidate" in w.cache_policy("/index.html")
    assert "must-revalidate" in w.cache_policy("/lesson/m81-l3")


def test_bundle_budget_names_the_heaviest_chunk():
    ok, heaviest = w.bundle_within_budget({"index": 120, "editor": 90, "charts": 60}, 185)
    assert not ok and heaviest == "index"
    ok, _ = w.bundle_within_budget({"index": 100, "editor": 60}, 185)
    assert ok


# ---- l4 ----------------------------------------------------------------------------------------------------------------------


def test_request_parse_reads_method_path_headers_and_body():
    raw = "POST /agencies/12/approve HTTP/1.1\r\nHost: api.example\r\nAuthorization: Bearer abc\r\nContent-Type: application/json\r\n\r\n{\"ok\":true}"
    r = w.parse_request(raw)
    assert (r.method, r.path) == ("POST", "/agencies/12/approve")
    assert r.headers["authorization"] == "Bearer abc" and r.body == '{"ok":true}'


def test_jwt_round_trip_and_the_payload_is_readable_by_anyone():
    token = w.jwt_sign({"sub": "moshe", "role": "agency-manager", "exp": 2000}, "s3cret")
    assert w.jwt_verify(token, "s3cret", now=1000)["sub"] == "moshe"
    assert w.jwt_peek(token)["role"] == "agency-manager"  # signed, not secret


def test_jwt_rejects_expired_tampered_and_wrong_key():
    token = w.jwt_sign({"sub": "a", "role": "user", "exp": 2000}, "k")
    with pytest.raises(ValueError, match="expired"):
        w.jwt_verify(token, "k", now=2000)
    with pytest.raises(ValueError, match="bad signature"):
        w.jwt_verify(token, "other", now=10)
    head, payload, sig = token.split(".")
    forged = w.jwt_sign({"sub": "a", "role": "admin", "exp": 2000}, "zzz").split(".")[1]
    with pytest.raises(ValueError, match="bad signature"):
        w.jwt_verify(f"{head}.{forged}.{sig}", "k", now=10)


def test_jwt_refuses_alg_none():
    import base64
    import json

    b = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b"=").decode()  # noqa: E731
    token = f"{b({'alg': 'none'})}.{b({'sub': 'x'})}."
    with pytest.raises(ValueError):
        w.jwt_verify(token, "k", now=1)


def test_cors_allows_only_listed_origins_and_never_a_star_with_credentials():
    allowed = {"https://portal.example"}
    assert w.cors_headers("https://evil.example", allowed, "GET") == {}
    assert w.cors_headers(None, allowed, "GET") == {}
    h = w.cors_headers("https://portal.example", allowed, "GET")
    assert h["Access-Control-Allow-Origin"] == "https://portal.example" and "Access-Control-Allow-Methods" not in h
    pre = w.cors_headers("https://portal.example", allowed, "OPTIONS")
    assert "authorization" in pre["Access-Control-Allow-Headers"] and "*" not in pre.values()


def test_token_bucket_refuses_then_says_when_to_retry():
    b = w.TokenBucket(capacity=3, per_second=1)
    assert [b.allow(0)[0] for _ in range(3)] == [True, True, True]
    ok, retry = b.allow(0)
    assert not ok and retry >= 1
    assert b.allow(5)[0] is True


def test_status_codes():
    assert w.status_for("unauthenticated") == 401 and w.status_for("forbidden") == 403
    assert w.status_for("rate_limited") == 429 and w.status_for("conflict") == 409


# ---- l5 ----------------------------------------------------------------------------------------------------------------------


def test_nplus_one_counts_queries_and_one_query_gives_the_same_answer():
    a, b = w.CountingDb(), w.CountingDb()
    a.seed(20, 5)
    b.seed(20, 5)
    slow, fast = w.totals_n_plus_one(a), w.totals_one_query(b)
    assert slow == fast
    assert a.queries == 21 and b.queries == 1


def test_migration_runs_in_order_once_and_skips_on_second_run():
    con = sqlite3.connect(":memory:")
    migrations = {"002_add_status": "alter table t add column status text;", "001_create": "create table t(id integer);"}
    assert w.apply_migrations(con, migrations) == ["001_create", "002_add_status"]
    assert w.apply_migrations(con, migrations) == []


def test_idempotent_write_a_retry_does_not_duplicate():
    con = sqlite3.connect(":memory:")
    assert w.record_event(con, "u1", "e-1", "lesson_completed") is True
    assert w.record_event(con, "u1", "e-1", "lesson_completed") is False
    assert w.record_event(con, "u2", "e-1", "lesson_completed") is True
    assert con.execute("select count(*) from events").fetchone()[0] == 2


def test_visible_rows_owner_sees_own_and_admin_sees_all():
    rows = [{"user_id": "a", "v": 1}, {"user_id": "b", "v": 2}]
    assert w.visible_rows(rows, "a", "user") == [rows[0]]
    assert w.visible_rows(rows, "z", "admin") == rows
    assert w.visible_rows(rows, "z", "user") == []


def test_queue_retries_then_parks_a_poison_job_in_dead_letters():
    q = w.JobQueue(max_attempts=3)
    for name in ("ok-1", "poison", "ok-2"):
        q.put(name)
    calls = []

    def handler(name):
        calls.append(name)
        if name == "poison":
            raise RuntimeError("boom")

    q.run(handler)
    assert q.done == ["ok-1", "ok-2"] and q.dead == ["poison"] and calls.count("poison") == 3


# ---- l6 ----------------------------------------------------------------------------------------------------------------------

OLD = {"type": "object", "properties": {"agency": {"type": "string"}, "amount": {"type": "number"}}, "required": ["agency"]}


def test_breaking_changes_adding_an_optional_field_is_safe():
    new = {**OLD, "properties": {**OLD["properties"], "currency": {"type": "string"}}}
    assert w.breaking_changes(OLD, new) == []


def test_breaking_changes_removal_type_change_and_new_required_all_break():
    new = {"type": "object", "properties": {"agency": {"type": "integer"}, "tax": {"type": "number"}}, "required": ["agency", "tax"]}
    problems = w.breaking_changes(OLD, new)
    assert "removed field amount" in problems and "type of agency changed" in problems and "new required field tax" in problems


def test_response_is_checked_against_the_contract_with_jsonschema():
    jsonschema = pytest.importorskip("jsonschema")
    jsonschema.validate({"agency": "north", "amount": 10.5}, OLD)
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate({"amount": "ten"}, OLD)


def test_rollout_is_stable_per_user_and_roughly_the_percentage():
    users = [f"user-{i}" for i in range(2000)]
    first = [w.in_rollout("new-table", u, 10) for u in users]
    assert first == [w.in_rollout("new-table", u, 10) for u in users]
    assert 120 < sum(first) < 280
    assert not any(w.in_rollout("x", u, 0) for u in users[:200]) and all(w.in_rollout("x", u, 100) for u in users[:200])


def test_deploy_only_for_main_with_the_tag():
    assert w.should_deploy("main", "Release 0.11.0 [deploy]")
    assert not w.should_deploy("main", "Fix typo")
    assert not w.should_deploy("claude/feature", "Fix typo [deploy]")
