"""Check 9: term claims (course/content2/claims/<thread>.yaml).

A claim file lists the glossary term ids one build thread is allowed to create (Content 2 plan, X0 item 3). It exists so that
parallel threads never create the same term twice (the lesson from the systems modules m51-m53). Rules:
  * the file matches course/schema/claims.schema.json and its `domain` values are in glossary/domains.yaml
  * an id is claimed by exactly one thread, and appears once in its file
  * a claim must not collide with a term that someone else already created: its id, English name or Hebrew name must not be
    the id, name or alias of a *different* existing term (link that term, or add the spelling as an alias, instead of claiming)
  * once a claimed term exists, its first domain should be the claimed one (warning only: the author may refine it)
"""

from __future__ import annotations

import re

from .common import Content, Doc, schema_errors

_STRIP = re.compile(r"[^a-z0-9\u0590-\u05ff]")


def norm(s: str) -> str:
    """Case, spacing and punctuation insensitive key (keeps Hebrew letters)."""
    return _STRIP.sub("", str(s).lower())


def _paren_free(s: str) -> str:
    return re.sub(r"\s*\(.*?\)", "", s)


def _term_keys(tid: str, data: dict) -> set[str]:
    keys = {norm(tid), norm(data.get("en", "")), norm(data.get("he", ""))}
    keys |= {norm(a) for a in data.get("aliases") or []}
    return {k for k in keys if k}


def check(c: Content) -> None:
    folder = c.root / "content2" / "claims"
    if not folder.is_dir():
        return
    index: dict[str, set[str]] = {}  # key -> ids of existing terms that own it
    for tid, d in c.terms.items():
        if isinstance(d.data, dict):
            for k in _term_keys(tid, d.data):
                index.setdefault(k, set()).add(tid)
    claimed: dict[str, str] = {}
    for path in sorted(folder.glob("*.yaml")):
        doc = Doc(path, None)
        try:
            import yaml

            doc.data = yaml.safe_load(path.read_text(encoding="utf8"))
        except Exception as e:  # noqa: BLE001 - report any parse problem as a finding
            c.error("claims", path, f"cannot parse: {e}")
            continue
        for e in schema_errors("claims", doc.data):
            c.error("claims", path, e)
        if not isinstance(doc.data, dict) or not isinstance(doc.data.get("terms"), list):
            continue
        thread = str(doc.data.get("thread"))
        if path.stem != thread:
            c.error("claims", path, f"file name must be {thread}.yaml")
        for t in doc.data["terms"]:
            if not isinstance(t, dict) or "id" not in t:
                continue
            tid = str(t["id"])
            if tid in claimed:
                c.error("claims", path, f"term {tid!r} is also claimed by thread {claimed[tid]}")
            claimed[tid] = thread
            if c.domains and t.get("domain") not in c.domains:
                c.error("claims", path, f"{tid}: domain {t.get('domain')!r} is not in glossary/domains.yaml")
            keys = {norm(tid), norm(str(t.get("en", ""))), norm(_paren_free(str(t.get("en", "")))), norm(str(t.get("he", ""))), norm(_paren_free(str(t.get("he", ""))))}
            for k in keys:
                for other in index.get(k, ()):
                    if other != tid:
                        c.error("claims", path, f"{tid}: collides with the existing term {other!r} ({k!r}); link it or add an alias instead of claiming")
                        break
            existing = c.terms.get(tid)
            if existing and isinstance(existing.data, dict):
                doms = existing.data.get("domains") or []
                if doms and doms[0] != t.get("domain"):
                    c.warn("claims", path, f"{tid}: created with first domain {doms[0]!r}, claimed as {t.get('domain')!r}")
