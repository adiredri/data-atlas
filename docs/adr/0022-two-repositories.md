# 0022. Two repositories: the platform and Data Atlas, joined by a pinned commit

- **Status:** Accepted
- **Date:** 2026-12-15

## Context
`insurance-agent-commissions` held two systems with different lifecycles: the Databricks / PySpark data platform (deployed to Databricks by GitHub Actions) and Data Atlas, the Hebrew learning site and course (deployed to Vercel, with a Supabase backend). The mix had costs: CI needed `paths-ignore` workarounds in two workflows plus `sync.exclude` in the Databricks bundle, a merge of site work could trigger a bundle deploy, one history and one PR list carried both, and the README could describe only one of them.

The two are still tightly coupled in one direction: lessons point at exact lines of platform code (`code_refs`), the project hub is generated from the platform's code, and a coverage gate demands that every significant platform file is taught.

## Options considered
1. **One repository restructured** (`platform/`, `apps/atlas-site/`). Lowest risk, but keeps the mixed CI, history and workarounds. Rejected.
2. **Two repositories under the personal account** (chosen). Different deploy targets, secrets and cadence; clean history for each.
3. **A GitHub organisation holding both.** A cleaner umbrella, but only creatable in the web UI. Can be done later by transferring the repositories; nothing here prevents it.
4. **Git submodule or monorepo tooling** to share the platform with the site. Extra moving parts for a one-person project. Rejected in favour of a lock file.

## Decision
- `atlas-platform` (renamed from `insurance-agent-commissions`; the umbrella name is Data Atlas) keeps the platform, its history, ADRs 0001-0014, the Databricks environments and secrets.
- `data-atlas` (new) holds `site/`, `course/`, `backend/`, `tools/course_ci/`, the site's workflows and ADRs 0015 and up. It was extracted with `git filter-repo`, so the history of those paths is preserved.
- The site depends on the platform through **`platform.lock`** (repository and commit SHA). `scripts/fetch-platform.sh` checks that commit out into `platform-src/` (CI, the Vercel build and a fresh laptop all do this); validators, the hub generator and the coverage gate read it through `PLATFORM_ROOT`. Links in built content point at the pinned commit of whichever repository holds the file.
- The pin is moved on purpose: a weekly `bump-platform-pin` workflow opens a pull request that shows which lessons broke. The platform needs no knowledge of the site.
- Both repositories are public (the platform already was), which also keeps GitHub Actions minutes unlimited. Secrets stay where they were: Databricks tokens in the platform's `dev` environment, Supabase and Vercel secrets in their own consoles.

## Consequences
- Platform CI and CD no longer ignore site paths; the site workflows no longer run the platform's.
- A platform refactor can break lessons, but only when the pin is bumped, and that pull request says exactly which ones.
- The Vercel build needs network access to the public platform repository.
- Renaming the platform repository changes `platform.lock` and a few links; GitHub redirects the old name.
- Revisit if the platform becomes private (the site build would need a token) or if a third repository appears (then a GitHub organisation makes sense).
