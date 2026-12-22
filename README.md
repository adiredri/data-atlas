# Data Atlas (אטלס הדאטה)

A Hebrew-first (right-to-left) learning system for the data world: a learning path, SQL and Python academies with an in-browser practice arena, a glossary and library, an interview room, business and organisation modules, an AI Solution Architect track, and accounts with friends, progress comparison and challenges.

It teaches with a **real platform**: every lesson that talks about code links to the exact line in [atlas-platform](https://github.com/adiredri/atlas-platform), the Databricks / PySpark / Delta lakehouse for insurance agent commissions. The two repositories are one project with two lifecycles: the platform deploys to Databricks, Data Atlas deploys to Vercel.

| Area | Status | Version |
|---|---|---|
| App shell, design system, themes, accessibility panel | done | 0.1.0 |
| Content pipeline (validators, build, coverage gate) and CI | done | 0.1.0 |
| Engines: SQL and Python in the browser, answer checker | done | 0.1.0 |
| Accounts, friends, social layer, backend (Supabase) | done | 0.1.0 |
| Apple-style redesign of every screen (phone, iPad, desktop), launch page with remember-me, profile and settings, site guide | done | 0.2.0 |
| Learning path, SQL and Python academies, arena, project hub | done | 0.2.0 |
| Organisation map, business modules, business English, AI Solution Architect track | done | 0.2.0 |
| Interview room, progress meters, weak spots, gaps notebook | done | 0.2.0 |
| Git sandbox and Git module, spaced repetition for terms, 147 SQL problems (38 modules, 223 lessons, 330 problems, 1,088 terms) | done | 0.2.0 |
| UI/UX audit: fixed 16px root and page widths by kind (ADR 0026), list/split/reading pages resized, view transitions, route prefetch, bundle budget and knip in CI | done | 0.3.0 |
| Content gaps: 7 new modules (Head of Data, insurance domain, databases and distributed systems, dbt, analytics and statistics, second cloud, streaming in depth), 7 extra lessons, deeper core lessons, 250 interview questions, 20 modeling problems (45 modules, 270 lessons, 350 problems, 1,352 terms) | done | 0.4.0 |
| Wide fluid layout after voice review round 1: pages use the whole desktop width, card grids add columns, library and glossary entry sheet, split problem page, rings with the percentage inside, animated sign-in background | done | 0.5.0 |
| Voice review round 2 and aesthetic tidy-up (round 3): bigger text, live home widget, library and problem page fixes, profile photo and details, path/module header, tidy screens across the site | done | 0.6.0 |
| Desktop redesign (rounds 4-6): title and centred search in the top bar, inner side menu attached to the sidebar in every area, academies inside the path, merged arena, home dashboard, WhatsApp-style chat, settings and profile in one page, Git CI/CD lesson | done | 0.7.0 |
| Round 7/8 desktop redesign from the approved mockups: filter bars on top, resizable side menus with no titles, third-rail lists, learning map rail, panes as the only scroll, home dashboard pane, WhatsApp-style interview practice, org chart with department chips and person pane, progress top tabs, friends with leaderboard periods, one hub story page | done | 0.8.0 |
| Round 9: the live site matched to the approved round-7 mockups: 14px desktop text, rows of cards and boxes that always fill the width, side menus and rails as rounded boxes with a drag footer, scrollbars on the right, one-line filter bars, colour tiles by kind, pane header rows, full breadcrumbs in the top bar | done | 0.9.0 |
| Systems modules: how modern systems are built end to end (SDLC, discovery and requirements, classic systems analysis, roles, C4/UML/ADR, threat modeling, delivery, operations, AI agents), architectures by system type, and system teardowns with lab 53 (48 modules, 291 lessons, 360 problems, 1,433 terms, 280 interview questions) | done | 0.10.0 |
| GitHub as a platform, NumPy, PySpark in the browser, Python for data and infrastructure, command line and containers, cloud simulator and DevOps track, project management, business, law and AI roles, examples on every term (80 modules, 559 lessons, 694 problems, 2,568 terms, 526 interview questions) | done | 0.11.0 |
| The learning map: every screen redesigned as a metro map of five lines (ADR 0036), phone and desktop, light and dark | done | 0.12.0 |
| Finishing round: device fonts again (ADR 0037), a company logo or fitting glyph on every term, explanations on hover across the site, org chart with drag and zoom, module m82 on working well with AI | done | 0.13.0 |
| Phone design of its own (ADR 0038): compact app-like screens, practice rounds of 5, 10 or 20 minutes, a tab for every other area, filters in a sheet, offline use from the home screen (ADR 0039); iPad and desktop unchanged | done | 0.14.0 |
| The platform's files explained inside the site (an explorer with code and a Hebrew explanation for every file and folder), portraits for the whole org chart, fixes from a full-site QA round | done | 0.15.0 |

The version list lives in [`CHANGELOG.md`](CHANGELOG.md). The platform has its own changelog.

## Structure

| Path | What |
|---|---|
| `site/` | React 19 + Vite + TypeScript app, Playwright and Vitest tests (hosted on Vercel, root directory `site`) |
| `course/` | all learning content as data: modules, lessons, problems, glossary, org map, interview, labs, design cases |
| `backend/` | Supabase migrations, RLS tests and Edge Functions |
| `tools/course_ci/` | validators, content build, coverage gate, hub generator |
| `platform.lock` | the exact commit of the platform repository the lessons point into |
| `scripts/fetch-platform.sh` | checks that commit out into `platform-src/` (CI and the site build do this automatically) |
| `docs/adr/` | decisions 0015 and up (0001-0014 are in the platform repository) |

## Run it

```bash
scripts/fetch-platform.sh                 # once, and after platform.lock changes
pip install -r requirements-course.txt -r requirements-course-python.txt
python -m tools.course_ci validate --enforce-coverage
python -m tools.course_ci.hub --check     # the generated project hub is up to date
cd site && npm ci && npm run dev          # http://localhost:5173
```

See [`site/README.md`](site/README.md) for the site's own commands and [`course/AUTHORING.md`](course/AUTHORING.md) for how to write content.

## Working on it

- [`CLAUDE.md`](CLAUDE.md): rules for Claude (and anyone), including the release routine.
- [`docs/VERSIONING.md`](docs/VERSIONING.md): what a version means here and how the two repositories stay in step.
- Every pull request adds a line to [`CHANGELOG.md`](CHANGELOG.md) (a check fails otherwise; the `no-changelog` label skips it).
- Free tiers only: Vercel Hobby, Supabase free, GitHub Actions. Production deploys are rare and tagged (see `CLAUDE.md`).
