"""Module m81 (building web software): small, runnable models of the ideas in the six lessons.

Standard library only (plus `jsonschema`, which the course tooling already installs). Nothing here talks to a network.
Every function is a few lines on purpose: the lab is about the rule, not about a framework.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import sqlite3
from dataclasses import dataclass, field

# ---- lesson 1: anatomy of a screen ---------------------------------------------------------------------------------------------


def _channel(v: int) -> float:
    c = v / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def luminance(hex_color: str) -> float:
    """Relative luminance of `#rrggbb` as WCAG defines it (sRGB, weights 0.2126, 0.7152, 0.0722)."""
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) for i in (0, 2, 4))
    return 0.2126 * _channel(r) + 0.7152 * _channel(g) + 0.0722 * _channel(b)


def contrast_ratio(fg: str, bg: str) -> float:
    lo, hi = sorted((luminance(fg), luminance(bg)))
    return (hi + 0.05) / (lo + 0.05)


def passes_aa(fg: str, bg: str, *, large_text: bool = False, ui_component: bool = False) -> bool:
    """WCAG 2.x level AA: 4.5:1 for body text, 3:1 for large text and for the edges of controls."""
    need = 3.0 if (large_text or ui_component) else 4.5
    return contrast_ratio(fg, bg) >= need


def sidebar_mode(window_px: int, *, narrow_below: int = 1180, phone_below: int = 768) -> str:
    """What the sidebar does at a window width: a phone gets a drawer, a narrow laptop gets icons only, a wide one the full menu."""
    if window_px < phone_below:
        return "drawer"
    if window_px < narrow_below:
        return "icons"
    return "full"


def next_button_side(direction: str) -> str:
    """Previous and Next sit on opposite sides, and 'start' follows the reading direction (rtl: start is the right side)."""
    sides = {"ltr": {"previous": "left", "next": "right"}, "rtl": {"previous": "right", "next": "left"}}
    return sides[direction]["next"], sides[direction]["previous"]  # type: ignore[return-value]


# ---- lesson 2: forms and filters -------------------------------------------------------------------------------------------------


def choose_control(n_values: int, *, multiple: bool = False, free_text: bool = False) -> str:
    """The control that fits a filter, by how many values it has (the rule of thumb of lesson 2)."""
    if free_text:
        return "text-input"
    if n_values <= 1:
        return "toggle"
    if multiple:
        return "checkbox-group" if n_values <= 6 else "multi-select-combobox"
    if n_values <= 4:
        return "segmented-control"
    if n_values <= 30:
        return "listbox"
    return "combobox"


class Debouncer:
    """Collects calls and lets one through only when `wait_ms` passed without a newer one (a model with an explicit clock)."""

    def __init__(self, wait_ms: int):
        self.wait_ms = wait_ms
        self._pending: tuple[int, str] | None = None
        self.fired: list[str] = []

    def call(self, now_ms: int, value: str) -> None:
        self.tick(now_ms)
        self._pending = (now_ms, value)

    def tick(self, now_ms: int) -> None:
        if self._pending and now_ms - self._pending[0] >= self.wait_ms:
            self.fired.append(self._pending[1])
            self._pending = None


def validate_percent(raw: str) -> tuple[bool, str]:
    """The same rule runs in the browser and on the server. Returns (ok, message in Hebrew)."""
    try:
        v = float(raw)
    except ValueError:
        return False, "צריך להקליד מספר"
    if not 0 <= v <= 100:
        return False, "האחוז חייב להיות בין 0 ל-100"
    return True, ""


# ---- lesson 3: the front end in the browser ---------------------------------------------------------------------------------


def match_route(patterns: list[str], path: str) -> tuple[str, dict[str, str]] | None:
    """A client-side router: `/lesson/:id` matches `/lesson/m81-l3`; a static pattern beats a parameterised one."""
    path = path.rstrip("/") or "/"
    best: tuple[int, str, dict[str, str]] | None = None
    for p in patterns:
        ps, parts = p.strip("/").split("/"), path.strip("/").split("/")
        if p == "/":
            ps = [""]
        if len(ps) != len(parts):
            continue
        params, score, ok = {}, 0, True
        for a, b in zip(ps, parts):
            if a.startswith(":"):
                params[a[1:]] = b
            elif a == b:
                score += 1
            else:
                ok = False
                break
        if ok and (best is None or score > best[0]):
            best = (score, p, params)
    return (best[1], best[2]) if best else None


def cache_policy(path: str) -> str:
    """What a static host should send: hashed assets never change, the entry page must be checked every time."""
    if re.search(r"/assets/.+-[A-Za-z0-9_]{8,}\.(js|css|woff2|png|webp|svg)$", path):
        return "public, max-age=31536000, immutable"
    if path.endswith((".html", "/")) or "." not in path.rsplit("/", 1)[-1]:
        return "public, max-age=0, must-revalidate"
    return "public, max-age=3600"


def bundle_within_budget(sizes_kb: dict[str, int], budget_kb: int) -> tuple[bool, str]:
    """A CI check of the first-load JavaScript: returns (ok, the heaviest chunk)."""
    total = sum(sizes_kb.values())
    heaviest = max(sizes_kb, key=sizes_kb.__getitem__)
    return total <= budget_kb, heaviest


# ---- lesson 4: the back end: HTTP, authentication, limits ----------------------------------------------------------------------


@dataclass
class Request:
    method: str
    path: str
    headers: dict[str, str]
    body: str


def parse_request(raw: str) -> Request:
    """Parse the text of an HTTP/1.1 request: request line, headers, a blank line, the body."""
    head, _, body = raw.replace("\r\n", "\n").partition("\n\n")
    lines = head.split("\n")
    method, path, _version = lines[0].split(" ")
    headers = {}
    for line in lines[1:]:
        k, _, v = line.partition(":")
        headers[k.strip().lower()] = v.strip()
    return Request(method.upper(), path, headers, body)


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def jwt_sign(claims: dict, secret: str) -> str:
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64(json.dumps(claims, separators=(",", ":")).encode())
    sig = hmac.new(secret.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64(sig)}"


def jwt_peek(token: str) -> dict:
    """Anyone can read a signed JWT: base64url is an encoding, not encryption. Never put secrets in the payload."""
    return json.loads(_unb64(token.split(".")[1]))


def jwt_verify(token: str, secret: str, *, now: int) -> dict:
    """Check the algorithm, the signature (constant time) and `exp`. Raises ValueError with a short reason."""
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        header = json.loads(_unb64(header_b64))
    except (ValueError, json.JSONDecodeError) as e:
        raise ValueError("malformed") from e
    if header.get("alg") != "HS256":
        raise ValueError("unexpected algorithm")  # never trust the algorithm the token names for itself
    want = hmac.new(secret.encode(), f"{header_b64}.{payload_b64}".encode(), hashlib.sha256).digest()
    if not hmac.compare_digest(want, _unb64(sig_b64)):
        raise ValueError("bad signature")
    claims = json.loads(_unb64(payload_b64))
    if "exp" in claims and now >= claims["exp"]:
        raise ValueError("expired")
    return claims


def cors_headers(origin: str | None, allowed: set[str], method: str) -> dict[str, str]:
    """Answer a browser's cross-origin question. A preflight is an OPTIONS request; an unknown origin gets no CORS headers at all."""
    if origin is None or origin not in allowed:
        return {}
    h = {"Access-Control-Allow-Origin": origin, "Vary": "Origin"}
    if method == "OPTIONS":
        h["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE"
        h["Access-Control-Allow-Headers"] = "authorization, content-type"
        h["Access-Control-Max-Age"] = "600"
    return h


@dataclass
class TokenBucket:
    """Rate limiting: `capacity` requests, refilled at `per_second`. `allow` returns (ok, retry_after_seconds)."""

    capacity: int
    per_second: float
    tokens: float = field(init=False)
    last: float = field(init=False, default=0.0)

    def __post_init__(self) -> None:
        self.tokens = float(self.capacity)

    def allow(self, now: float) -> tuple[bool, int]:
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.per_second)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True, 0
        return False, int((1 - self.tokens) / self.per_second) + 1


def status_for(error: str) -> int:
    """The status code an API should use for the common failures."""
    return {
        "bad_json": 400,
        "unauthenticated": 401,
        "forbidden": 403,
        "not_found": 404,
        "method_not_allowed": 405,
        "conflict": 409,
        "invalid_input": 422,
        "rate_limited": 429,
        "server_error": 500,
    }[error]


# ---- lesson 5: data, queues, migrations ---------------------------------------------------------------------------------------


class CountingDb:
    """An in-memory SQLite that counts statements, to see the N+1 problem."""

    def __init__(self) -> None:
        self.con = sqlite3.connect(":memory:")
        self.queries = 0
        self.con.executescript(
            "create table agency(id integer primary key, name text);"
            "create table statement(id integer primary key, agency_id integer, amount real, unique(agency_id, id));"
        )

    def run(self, sql: str, args: tuple = ()) -> list[tuple]:
        self.queries += 1
        return self.con.execute(sql, args).fetchall()

    def seed(self, agencies: int, statements_each: int) -> None:
        for a in range(1, agencies + 1):
            self.con.execute("insert into agency values (?, ?)", (a, f"agency-{a}"))
            for s in range(statements_each):
                self.con.execute("insert into statement(agency_id, amount) values (?, ?)", (a, 100.0 + s))


def totals_n_plus_one(db: CountingDb) -> dict[str, float]:
    out: dict[str, float] = {}
    for aid, name in db.run("select id, name from agency order by id"):
        out[name] = sum(r[0] for r in db.run("select amount from statement where agency_id = ?", (aid,)))
    return out


def totals_one_query(db: CountingDb) -> dict[str, float]:
    rows = db.run("select a.name, sum(s.amount) from agency a join statement s on s.agency_id = a.id group by a.id order by a.id")
    return {name: total for name, total in rows}


def apply_migrations(con: sqlite3.Connection, migrations: dict[str, str]) -> list[str]:
    """Apply `{version: sql}` in version order, once each, and record them. Re-running applies nothing (a migration is idempotent as a set)."""
    con.execute("create table if not exists schema_migrations(version text primary key)")
    done = {r[0] for r in con.execute("select version from schema_migrations")}
    applied = []
    for version in sorted(migrations):
        if version in done:
            continue
        con.executescript(migrations[version])
        con.execute("insert into schema_migrations values (?)", (version,))
        applied.append(version)
    con.commit()
    return applied


def record_event(con: sqlite3.Connection, user: str, client_event_id: str, kind: str) -> bool:
    """An idempotent write: a retry with the same client_event_id changes nothing. Returns True when a new row was written."""
    con.execute("create table if not exists events(user_id text, client_event_id text, kind text, unique(user_id, client_event_id))")
    cur = con.execute("insert or ignore into events values (?, ?, ?)", (user, client_event_id, kind))
    return cur.rowcount == 1


def visible_rows(rows: list[dict], user: str, role: str) -> list[dict]:
    """Row-level security as a rule: an owner sees own rows, an admin sees all. The database enforces it, not the screen."""
    return rows if role == "admin" else [r for r in rows if r["user_id"] == user]


class JobQueue:
    """A background queue with retries and a dead-letter list."""

    def __init__(self, max_attempts: int = 3) -> None:
        self.max_attempts = max_attempts
        self.jobs: list[tuple[str, int]] = []
        self.dead: list[str] = []
        self.done: list[str] = []

    def put(self, name: str) -> None:
        self.jobs.append((name, 0))

    def run(self, handler) -> None:
        while self.jobs:
            name, attempts = self.jobs.pop(0)
            try:
                handler(name)
                self.done.append(name)
            except Exception:  # noqa: BLE001 - a worker must survive a bad job
                if attempts + 1 >= self.max_attempts:
                    self.dead.append(name)
                else:
                    self.jobs.append((name, attempts + 1))


# ---- lesson 6: contracts and delivery -------------------------------------------------------------------------------------------


def breaking_changes(old: dict, new: dict) -> list[str]:
    """Compare two JSON Schemas for an object response. A removed field, a changed type or a new required field breaks clients."""
    problems = []
    old_p, new_p = old.get("properties", {}), new.get("properties", {})
    for name, spec in old_p.items():
        if name not in new_p:
            problems.append(f"removed field {name}")
        elif new_p[name].get("type") != spec.get("type"):
            problems.append(f"type of {name} changed")
    for name in set(new.get("required", [])) - set(old.get("required", [])):
        problems.append(f"new required field {name}")
    return problems


def in_rollout(feature: str, user: str, percent: int) -> bool:
    """A feature flag with a stable percentage rollout: the same user always gets the same answer."""
    h = int(hashlib.sha256(f"{feature}:{user}".encode()).hexdigest(), 16) % 100
    return h < percent


def should_deploy(branch: str, message: str, tag: str = "[deploy]") -> bool:
    """The site's ignoreCommand in one line: only a commit on main that carries the tag builds production."""
    return branch == "main" and tag in message
