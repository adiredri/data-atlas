# Architecture Decision Records

An ADR is a short note that records one significant decision: the context, the
options considered, what was chosen, and the trade-offs accepted. They are
never edited after acceptance; a changed decision gets a new ADR that
supersedes the old one, so the history of *why* stays readable.

ADRs 0001-0014 (the data platform) are in [atlas-platform](https://github.com/adiredri/atlas-platform/tree/main/docs/adr). This repository holds 0015 and up.

| # | Decision | Status |
|---|---|---|
| [0015](0015-course-runtime.md) | Course runtime: in-browser SQL and Python, and the tutor function | Accepted |
| [0016](0016-accounts-and-backend.md) | Accounts and backend for the Data Atlas site: Supabase, username-only auth, RLS, event-log progress | Accepted, invite-only signup superseded by 0025 |
| [0016](0016-site-shell-and-design-system.md) | Site shell: React SPA, path routes, token-driven design system, Vercel | Accepted |
| [0017](0017-lesson-renderer-and-learning-path.md) | Lesson renderer, path map and Phase A content | Accepted |
| [0018](0018-sql-academy-and-arena.md) | SQL academy and arena: datasets, widgets, progress events | Accepted |
| [0019](0019-project-hub-generated-from-code.md) | The project hub is generated from the repository, with hand-written Hebrew notes on top | Accepted |
| [0020](0020-org-map-and-business-english.md) | The organisation map is data, not lessons, and business English is a first-class course area | Accepted |
| [0021](0021-social-layer.md) | The social layer is friends-only, enforced by RLS, with the server's clock deciding races | Accepted |
| [0022](0022-two-repositories.md) | Two repositories: the platform and Data Atlas, joined by a pinned commit | Accepted |
| [0025](0025-open-signup.md) | Open signup: username and password, no invite | Accepted |
| [0026](0026-fixed-root-size-and-page-widths.md) | Fixed 16px root and page widths by kind of page | Accepted |
| [0027](0027-wide-fluid-pages-and-rings-with-inside-percent.md) | Wide fluid pages, grids that add columns, rings with the percentage inside | Accepted (amends 0026) |
| [0028](0028-desktop-redesign-building-blocks.md) | Desktop redesign: title in the top bar, inner side menu, containers and form rows | Accepted (amends 0026, 0027) |
| [0029](0029-desktop-scale-and-flowing-containers.md) | Desktop scale and flowing containers | Accepted (amends 0027, 0028) |
| [0030](0030-content2-foundations.md) | Content2 foundations: skeletons, term claims, arena package policy, mini-Spark engine | Accepted |
| [0031](0031-tpm-and-cloud-devops-skeletons.md) | TPM academy and cloud/DevOps track: skeletons, role tracks, term claims | Accepted |
| [0032](0032-mini-spark-engine.md) | Mini-Spark engine: how PySpark runs in the browser and in the content CI | Accepted |
| [0033](0033-cloud-simulator-engine.md) | Cloud simulator engine: one JSON session, six kinds, graded on the final state | Accepted |
| [0034](0034-github-simulator.md) | GitHub simulator on top of the Git engine (was 0031 until the duplicate was resolved) | Accepted |
| [0035](0035-mini-terminal.md) | Mini-terminal: a browser shell on a simulated filesystem for module m58 (lazy chunk, honest limits) | Accepted |
| [0036](0036-learning-map-design.md) | The learning map: five coloured lines and a self-hosted typeface | Accepted (amends 0024, 0028) |
| [0037](0037-system-fonts-again.md) | Back to each device's system font | Accepted (amends 0036) |
| [0038](0038-phone-design.md) | A phone has its own design; the iPad and the desktop do not change | Accepted |
| [0039](0039-phone-offline-worker.md) | Offline on a phone with a hand-written service worker | Accepted |

Note: two ADRs carry the number 0016 because two threads picked the free number at the same time (see lesson m45-l4). Both stay as they are, since ADRs are never renumbered and lessons link to both files. Numbering is shared with atlas-platform; the next free number is in `CLAUDE.md`.

Template: [`template.md`](template.md).
