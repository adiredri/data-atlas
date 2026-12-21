# 0031. TPM academy and cloud/DevOps track: skeletons, role tracks, term claims

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
ADR 0030 fixed the skeletons of the 23 modules of the content2 release. Two later additions grew the scope: a technology project management (TPM) academy (m73-m76) and a cloud and DevOps track (m77-m80). They need the same protection against parallel-writer collisions: fixed module ids and path orders, one owner per glossary term, and valid placeholders so validate, coverage and roles checks stay green while threads fill them in.

## Options considered
1. **Fold the new modules into ADR 0030 and the X0 PR.** Rejected: X0 had already merged, and a second PR keeps the diff reviewable.
2. **Insert m77-m80 next to m11, m12 and m48 by renumbering every later module.** Rejected: it rewrites 40 module files, the visual baselines and hub numbers for no reader benefit. The path map groups by `stage`, so a module sits "next to" another through its stage, not through an adjacent order number.
3. **Same pattern as ADR 0030 (chosen).** Append orders, place the module by stage, create every lesson as a draft placeholder, claim terms per thread.

## Decision
- **Modules and orders.** m73 36, m74 37, m75 38, m76 39 (stage `career`, after m72). m77 40 and m78 41 (stage `storage`, beside m48 second cloud and m15), m79 42 and m80 43 (stage `processing`, beside m11 DataOps and m12 observability). All coverage `theory`. Lesson counts: m73 10, m74 7, m75 21 (one "how to use" index lesson plus the 20 templates, one template per lesson), m76 12, m77 8, m78 9, m79 8, m80 6; 81 placeholders in total, `status: draft`, `terms: []`, `adr: ['0031']`. Later threads overwrite one lesson file and its quiz, never `module.yaml`; a final check must grep for leftover `status: draft` in m73-m80 (same rule as ADR 0030).
- **Level tags L1-L4.** The existing required lesson field `level` (1 to 5) already carries them, so no schema change: each placeholder gets its planned level (m73 3-4, m74 1-3, m75 1-3, m76 3-4, m77 1-2, m78 1-3, m79 2-3, m80 2-3). Old lessons are untouched.
- **Skills.** New: `tpm` (module m73, modules m74-m76) and `cloud` (module m77, module m78). `devops` and `observability` already existed (m11 and m12), so m79 joined `devops` and m80 joined `observability` through `modules`, which means their lessons credit those meters without new role weights.
- **Role tracks.** `roles.yaml` gained the ninth and tenth tracks, `tpm` (Technical Program Manager) and `cloud_devops` (cloud, DevOps and SRE), with a weight for every module that has a skill, and `extra` weights. The eight old roles got a weight for m73 and m77. Every interview round in `rounds.yaml` got a `depth` for both new roles (the interview check requires it). The per-lesson and per-module `roles` object still has its six keys (its schema is closed and the site type `RoleKey` lists exactly those); only the progress meters know the new tracks. Role pages, the TPM and cloud interview rounds and their questions belong to threads T6 and Q6.
- **Template library overlap check (m75).** The 16 existing org documents are adr, brd, data-contract, data-dictionary, data-product-canvas, data-product-spec, design-doc, dpia, functional-spec, postmortem, prd, raci, runbook, sla-doc, status-report and test-plan. None of the 20 new templates duplicates them. `incident-report` and `rca` sit next to the existing `postmortem` and must say how they differ (the report is the live record, the RCA is the method, the postmortem is the blameless review). `raid-log` is a glossary term, not an org document, and stays out of the 20.
- **Term claims.** `course/content2/claims/T1-T6.yaml` (TPM, 108 terms) and `Q1-Q6.yaml` (cloud and DevOps, 103 terms), checked by the `claims` check of ADR 0030. Candidates already claimed by another thread or already existing were not duplicated: they are listed in `course/content2/README.md` as link-only, and the lesson threads must link them (for example wbs, gantt-chart, critical-path, pmbok, prince2, programme-management, project-charter, cidr, subnet, dns, caio, cio). Exception found while deduping: `dataops` is an alias of `platform-engineer`, so Q3 teaches DataOps with that alias and no new term.

## Consequences
- The path map shows m77-m80 inside their stage groups and m73-m76 at the end of the career stage; nothing in `site/` changed.
- The progress page will list two more role tracks once it reads them from `roles.yaml`; the static fallback `ROLE_TRACKS` in `curriculum.ts` still has the old seven and was left alone (no site code in this change).
- The Python and Git academy pages do not show these modules and need no change.
- Facts that change (Azure certification names and exam codes, COBIT 2019, ITIL 4, ISO 27001:2022, PMBOK 7 or 8, PRINCE2 7, OpenTelemetry signals) must be web-checked by the lesson threads and QA, with the date.
