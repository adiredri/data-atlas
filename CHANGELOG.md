# Changelog

All notable changes are listed here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning: [SemVer](https://semver.org/). The platform repository ([atlas-platform](https://github.com/adiredri/atlas-platform)) has its own changelog; the platform commit this site points at is in `platform.lock`.

## [Unreleased]

### Added
- Wikipedia-style term links in the glossary: every mention of another entry in a definition or extended entry links to it (first mention per section, never in code or headings, Hebrew prefixes understood), with a hover/focus preview card and a "מופיע גם ב" back-links list. Lesson text gets the same links (tap opens the definition card).
- Module m50 "Git and GitHub" (order 130): 12 Hebrew lessons with quizzes, bug hunts and interview questions, 55 glossary terms, eight runnable Git labs in `course/labs/git/` and two repository checks (workflows, release versions); `roles.yaml` gets a `git` skill and a weight per role. Lessons use the `git-sandbox*` widgets and the arena problems `git-001..030` from the Git sandbox work.
- Learning path with 211 lessons in 37 modules (Phase A and B, SQL academy m20-m25, Python academy m30-m35, beyond-the-project m14-m17, organisation and business m40-m44, AI Solution Architect m45), 260 practice problems and 30 architect design cases.
- Project hub generated from the platform code (tables, lineage, jobs, ADRs, history) with Hebrew notes.
- Organisation map, business English, interview room, progress meters, weak spots, "continue where I left off", gaps notebook, theme and accessibility panel.
- Social layer: friends, progress comparison, challenges, discussion and chat (Supabase, RLS).
- Repository split: this repository holds the site, content, backend and tools; the platform lives in `atlas-platform` and is pinned by `platform.lock`. New `scripts/fetch-platform.sh`, `bump-platform-pin` workflow, changelog check, `CLAUDE.md` with the release routine, `docs/VERSIONING.md`, ADR 0022.

### Changed
- First production deploy from this repository: Vercel project `data-atlas` is connected to `adiredri/data-atlas` (root `site`), and the build fetches the pinned platform checkout itself.
- Content links to platform code point at the commit in `platform.lock`; coverage, the hub and the validators read the platform from `platform-src/`.
- CI workflows check out the pinned platform before building.
- The platform repository is now `atlas-platform` (renamed from `insurance-agent-commissions`); `platform.lock`, code links and docs use the new name.

### Fixed
### Removed

## [0.1.0] - 2026-12-15
### Added
- Site shell and design system, content pipeline and CI, engines, accounts backend, glossary batch 1.
