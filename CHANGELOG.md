# Changelog

All notable changes are listed here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning: [SemVer](https://semver.org/). The platform repository ([atlas-platform](https://github.com/adiredri/atlas-platform)) has its own changelog; the platform commit this site points at is in `platform.lock`.

## [Unreleased]

### Changed
- Site shell (redesign D1): the top bar now ends in one round avatar that opens a menu (profile, progress, friends, personal settings, theme, accessibility panel, keyboard shortcuts, sign out; visitors get sign-in and sign-up), replacing the separate theme, accessibility and sign-in icons. The desktop sidebar is sticky for the full page height, grouped (learning, project and business, library, personal), marks the current page with a navy edge, and ends with a profile block. The "חסר לי כאן" button moved to the opposite edge so it no longer sits against the sidebar. `ui/Menu` gains `header`, `align`, label and checked entries; new `Avatar` primitive. The phone bottom bar is unchanged.
- Redesign D4: the learning path is a transit map (every stage of the data lifecycle is a column, every module a named station with state done / in progress / next / optional / soon, cross-cutting topics as their own line, one legend, hover card with the first lessons). The seven role buttons became one menu (a bottom sheet on phone), the module's lessons are rows instead of cards, and on phone a sticky "next lesson" bar sits above the tab bar. The home page drops the gradient title and the identical area cards: a greeting, continue and reviews, the next stations on your own line, numbers only when there is something to show, and a quiet list of areas.

### Added
- Profile and settings pages (redesign D3b): `/me` is now a personal profile (photo upload shrunk to 256 px WebP or 24 preset glyphs, first and last name, display name, role now and target, company, years of experience, LinkedIn/GitHub links, weekly goals, private birth year and city shown only to the owner, with the age computed in the browser) and `/me/settings` holds the password change (re-checks the current one and signs out other devices), who sees my progress, a link to appearance and accessibility, a JSON export of my data and sign-out. Replaces `account/MePage.tsx` (now a re-export); new code in `site/src/features/profile` and `site/src/platform/profile.ts`.
- Profile backend (redesign D3a, migration 8): personal fields (first and last name, experience, company, links) for `profile_details`, an owner-only `profile_private` table (birth year, city), an uploaded-photo path on `profiles` with a public `avatars` Storage bucket (512 KB, own folder only), and a `change-password` Edge Function that re-checks the current password. pgTAP and e2e tests included. See `backend/SCHEMA.md`.
- 40 more SQL arena problems `sql-108..147` (147 in total), interview-oriented and in Hebrew: window functions (LAG, running totals, moving average, NTILE, FIRST/LAST_VALUE), gaps-and-islands, SCD2 point-in-time joins, deduplication of versioned rows, reconciliation, pivots, recursive hierarchy. They use the existing eight datasets and are validated by running each solution on sqlite.
- Spaced repetition for glossary terms: the review page (`/progress/review`) can start a batch of new terms from the dictionary, filtered by domain and ordered by core tier and finished lessons, and every term page has an "add to spaced repetition" button. Reviews use the existing Leitner cards and `srs_review` events, so progress syncs with the account and needs no backend change.
- Git sandbox: a simulated Git engine in the browser (`site/src/engines/git`, no dependencies: init, add, commit, branch, switch, merge with conflicts, rebase, reset, revert, stash, cherry-pick, reflog, bisect, tags, remote, fetch, pull, push and a tiny `gh pr`), a terminal, a visual commit graph, the lesson widget `git-sandbox*`, and 30 Hebrew Git problems `git-001..030` graded on the final state of the repository (`/arena?l=git`). ADR 0023, `course/AUTHORING-git.md`.
- Wikipedia-style term links in the glossary: every mention of another entry in a definition or extended entry links to it (first mention per section, never in code or headings, Hebrew prefixes understood), with a hover/focus preview card and a "מופיע גם ב" back-links list. Lesson text gets the same links (tap opens the definition card).
- Module m50 "Git and GitHub" (order 130): 12 Hebrew lessons with quizzes, bug hunts and interview questions, 55 glossary terms, eight runnable Git labs in `course/labs/git/` and two repository checks (workflows, release versions); `roles.yaml` gets a `git` skill and a weight per role. Lessons use the `git-sandbox*` widgets and the arena problems `git-001..030` from the Git sandbox work.
- Learning path with 211 lessons in 37 modules (Phase A and B, SQL academy m20-m25, Python academy m30-m35, beyond-the-project m14-m17, organisation and business m40-m44, AI Solution Architect m45), 260 practice problems and 30 architect design cases.
- Project hub generated from the platform code (tables, lineage, jobs, ADRs, history) with Hebrew notes.
- Organisation map, business English, interview room, progress meters, weak spots, "continue where I left off", gaps notebook, theme and accessibility panel.
- Social layer: friends, progress comparison, challenges, discussion and chat (Supabase, RLS).
- AI Solution Architect interview track: 13 new questions (6 to 19 for the role) across AI design, Python, pipeline, quality, DevOps, cloud, modeling, stakeholders and behavioral rounds, so the mock interview gets a full warm-up, core and design stage for this role; a CI test keeps every core round covered.
- Repository split: this repository holds the site, content, backend and tools; the platform lives in `atlas-platform` and is pinned by `platform.lock`. New `scripts/fetch-platform.sh`, `bump-platform-pin` workflow, changelog check, `CLAUDE.md` with the release routine, `docs/VERSIONING.md`, ADR 0022.

### Changed
- Design foundations (redesign D0, ADR 0024): palette is now white / near-black / navy with a true-black dark theme, no gradients or glow, three radius tiers, self-hosted Frank Ruhl Libre (headings), IBM Plex Sans Hebrew (UI) and IBM Plex Mono (code) instead of Heebo and Geist, a compass-rose brand mark, new `Display`, `Eyebrow` and `Rule` primitives, and the repo design skill `.claude/skills/atlas-design`.
- Production deploy of the full build after a site-wide scan (38 modules, 223 lessons, 330 problems, 1,088 terms).
- Layout and type pass for phone, iPad, laptop and 27-inch screens: body text scale raised (small text 13 px, body 16 px), the root size grows on wide screens (112.5% from 1536 px, 125% from 1920 px, 150% from 2400 px) so the page no longer looks like a small column, the "missing here" button is a compact icon on phone, and segmented controls fill the row on phone.
- Faster first load: supabase-js (about 40% of the old main bundle) is now loaded on demand behind the same `supabase` import, so a visitor who is not signed in never downloads it; vendor code (React, router, Radix) is split into its own cached chunks; the web fonts no longer block first paint. On an emulated slow phone (Pixel 5 profile, 4x CPU, slow 4G, brotli) first contentful paint went from about 3.5 s to 1.9 s and main-path JS from 201 KB to 164 KB.
- First production deploy from this repository: Vercel project `data-atlas` is connected to `adiredri/data-atlas` (root `site`), and the build fetches the pinned platform checkout itself.
- Content links to platform code point at the commit in `platform.lock`; coverage, the hub and the validators read the platform from `platform-src/`.
- CI workflows check out the pinned platform before building.
- The platform repository is now `atlas-platform` (renamed from `insurance-agent-commissions`); `platform.lock`, code links and docs use the new name.

### Fixed
- The desktop top bar was clipped: the `safe-pt` utility replaced the bar's own top padding with the (zero on desktop) safe-area inset; it now keeps the larger of the two.
- Home area cards no longer quote outdated counts (18 modules, about 600 terms); the wording now matches 38 modules and 1,000+ terms.
### Removed

## [0.1.0] - 2026-12-15
### Added
- Site shell and design system, content pipeline and CI, engines, accounts backend, glossary batch 1.
