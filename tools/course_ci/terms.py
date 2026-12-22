"""Check 4: glossary integrity, and "no term is used before it is explained".

Lesson body syntax: [[term-id]] / [[term-id|text]]. Rules, per lesson L at path position p:
  * every id in L.terms, L.prereq_terms and every [[id]] in the body exists in the glossary
  * every id in L.terms is used at least once in the body (that is where it gets explained)
  * every [[id]] used in the body is one of: L.terms, L.prereq_terms, or a term introduced in
    the `terms` of a lesson that comes earlier on the path (module order, then lesson order)
  * every ref:<name> link in the body matches one of L.code_refs
"""

from __future__ import annotations

import re

from .common import Content
from .link_lessons import stale
from .markup import broken_ref_links, match_ref, ref_links, term_refs

KEBAB = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def check_glossary(c: Content) -> None:
    if not c.terms:
        return
    for tid, d in c.terms.items():
        data = d.data
        if not isinstance(data, dict):
            c.error("glossary", d.path, "term file must be a mapping")
            continue
        for dom in data.get("domains") or []:
            if c.domains and dom not in c.domains:
                c.error("glossary", d.path, f"domain {dom!r} is not in glossary/domains.yaml")
        if not c.domains and data.get("domains"):
            c.error("glossary", d.path, "glossary/domains.yaml is missing")
        for s in data.get("see") or []:
            if s not in c.terms:
                c.error("glossary", d.path, f"see: {s!r} is not a term")
            if s == tid:
                c.error("glossary", d.path, "see: lists the term itself")
        long = data.get("long")
        if isinstance(long, str) and not (c.root / long).is_file():
            c.error("glossary", d.path, f"long: {long} does not exist under {c.rel(c.root)}")
        for lid in data.get("lessons") or []:
            if lid not in c.lessons:
                c.error("glossary", d.path, f"lessons: {lid!r} is not a lesson")
        if data.get("status") == "ready" and data.get("tier") is None:
            c.error("glossary", d.path, "ready term needs a tier")
        _check_example(c, d.path, data)
    # a term is a stub until completed: report how many (info for the coverage of the glossary)
    stubs = sorted(
        t for t, d in c.terms.items() if isinstance(d.data, dict) and d.data.get("status") == "stub"
    )
    if stubs:
        c.warn(
            "glossary",
            c.rel(c.root / "glossary"),
            f"{len(stubs)} stub term(s): {', '.join(stubs[:8])}{' ...' if len(stubs) > 8 else ''}",
        )


def _check_example(c: Content, path, data: dict) -> None:
    """`example` is a concrete scenario in the org (course/AUTHORING-examples.md); `example_cast` names who is in it."""
    example, cast = data.get("example"), data.get("example_cast")
    if cast is not None and not example:
        c.error("glossary", path, "example_cast without example")
    if not isinstance(example, str):
        return
    plain = re.sub(r"\s+", " ", example).strip()
    if plain == re.sub(r"\s+", " ", str(data.get("short", ""))).strip():
        c.error("glossary", path, "example repeats `short`; it must be a concrete scenario")
    if example.count("**") % 2 or example.count("`") % 2:
        c.error("glossary", path, "example has an unclosed ** or ` (markdown-lite supports **bold** and `code` only)")
    if re.search(r"^\s*([#>*+-]|\d+\.)\s", example, re.M) or "](" in example or "<" in example:
        c.error("glossary", path, "example is markdown-lite: no headings, lists, links or HTML, one paragraph")
    sentences = len(re.findall(r"[.!?]\s|[.!?]$", plain))
    if sentences < 2 or sentences > 5:
        c.warn("glossary", path, f"example should be 2-4 sentences (counted {sentences})")
    if c.org_people is not None and isinstance(c.org_people.data, list):
        people = {p.get("id") for p in c.org_people.data if isinstance(p, dict)}
        for pid in cast or []:
            if pid not in people:
                c.error("glossary", path, f"example_cast: {pid!r} is not a person in org/people.yaml")


def _report_missing_examples(c: Content) -> None:
    ready = {t: d.data for t, d in c.terms.items() if isinstance(d.data, dict)}
    missing = sorted(t for t, v in ready.items() if not v.get("example"))
    if not missing:
        return
    gate = c.require_examples
    must = [t for t in missing if gate == "all" or (gate == "tier12" and ready[t].get("tier") in (1, 2))]
    where = c.rel(c.root / "glossary")
    head = ", ".join(missing[:6]) + (" ..." if len(missing) > 6 else "")
    msg = f"{len(missing)} of {len(ready)} term(s) have no `example` (tier 1-2: {sum(ready[t].get('tier') in (1, 2) for t in missing)}): {head}"
    if must:
        c.error("glossary", where, f"{len(must)} term(s) still need an `example` ({gate}): {', '.join(must[:8])}{' ...' if len(must) > 8 else ''}")
    else:
        c.warn("glossary", where, msg)


def check_lesson_links(c: Content) -> None:
    """`lessons:` in a term file mirrors the lessons that introduce it. Report-only: a lesson PR that lands first
    makes the list stale for a while, and `python -m tools.course_ci link-lessons` fixes it in one command."""
    old = stale(c)
    if old:
        c.warn(
            "glossary",
            c.rel(c.root / "glossary"),
            f"{len(old)} term(s) have an out-of-date `lessons:` list; run `python -m tools.course_ci link-lessons`",
        )


def check_lessons(c: Content) -> None:
    order = c.path_order()
    introduced: set[str] = set()
    for lid in order:
        les = c.lessons[lid]
        f = les.front
        own = [t for t in (f.get("terms") or []) if isinstance(t, str)]
        prereq = [t for t in (f.get("prereq_terms") or []) if isinstance(t, str)]
        for t in own + prereq:
            if not KEBAB.match(t):
                c.error(
                    "terms", les.path, f"term id {t!r} must be kebab-case ASCII (e.g. as-of-join)"
                )
            elif t not in c.terms:
                c.error(
                    "terms",
                    les.path,
                    f"term {t!r} is not in the glossary (add course/glossary/terms/{t}.yaml, status: stub is fine)",
                )
        both = set(own) & set(prereq)
        if both:
            c.error("terms", les.path, f"terms and prereq_terms overlap: {', '.join(sorted(both))}")
        allowed = introduced | set(own) | set(prereq)
        used: set[str] = set()
        for tid, line in term_refs(les.body):
            used.add(tid)
            where = f"{c.rel(les.path)}:{les.body_line + line - 1}"
            if not KEBAB.match(tid):
                c.error("terms", where, f"[[{tid}]] is not a kebab-case term id")
            elif tid not in c.terms:
                c.error("terms", where, f"[[{tid}]] is not in the glossary")
            elif tid not in allowed:
                c.error(
                    "terms",
                    where,
                    f"[[{tid}]] is used before it is explained: it is not in this lesson's terms/prereq_terms "
                    "and no earlier lesson on the path introduces it",
                )
        for t in own:
            if t not in used:
                c.error(
                    "terms",
                    les.path,
                    f"term {t!r} is listed in terms but never used as [[{t}]] in the body (that is where it is explained)",
                )
        for name, line in ref_links(les.body):
            if match_ref(f.get("code_refs") or [], name) is None:
                c.error(
                    "terms",
                    f"{c.rel(les.path)}:{les.body_line + line - 1}",
                    f"ref:{name} matches no entry of code_refs",
                )
        for line in broken_ref_links(les.body):
            c.error(
                "terms",
                f"{c.rel(les.path)}:{les.body_line + line - 1}",
                "a ref: link that cannot be read (unbalanced brackets or a line break in the name); the page would show it as raw text",
            )
        introduced |= set(own)
        if f.get("status") == "ready":
            for t in used & set(c.terms):
                d = c.terms[t].data
                if isinstance(d, dict) and d.get("status") == "stub":
                    c.warn(
                        "terms",
                        les.path,
                        f"ready lesson uses stub term {t!r} (WS-D completes stubs)",
                    )


def check(c: Content) -> None:
    check_glossary(c)
    if c.terms:
        _report_missing_examples(c)
    check_lesson_links(c)
    check_lessons(c)
