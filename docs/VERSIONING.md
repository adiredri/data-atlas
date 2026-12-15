# Versioning and releases

## Two repositories, one project

| Repository | Deploys to | Version lives in | Changelog |
|---|---|---|---|
| `data-atlas` (this one) | Vercel (site) and Supabase (backend migrations, applied by hand) | `site/package.json` and `course/VERSION` | `CHANGELOG.md` |
| `data-atlas-platform` | Databricks (bundle, GitHub Actions CD) | `pyproject.toml` | its own `CHANGELOG.md` |

They are versioned **independently**. The link between them is `platform.lock` (repo + commit SHA): every code link in the lessons points at that commit, and coverage ("every significant platform file is taught") is measured against it.

## What a version bump means here

- **patch** (0.1.1): fixes in content or UI, typos, new problems that change nothing else.
- **minor** (0.2.0): new scope: a module, an academy level, a feature, new content areas.
- **major** (1.0.0): breaking changes to content structure or the Supabase schema, or the public launch.

`course/VERSION` and `site/package.json` always carry the same number. Content added in a minor release is described in the changelog by module id and count.

## Changing the platform pin

1. The weekly workflow `bump-platform-pin` (or a manual run) opens a pull request that moves `platform.lock` to the platform's latest `main`, runs the validators, and lists lessons whose `code_refs` no longer resolve.
2. Fix those lessons in the same pull request (the line numbers move, symbols get renamed), regenerate the hub (`python -m tools.course_ci.hub`), add a changelog line, merge.
3. A platform change that renames or deletes a file the lessons use should be followed by a pin bump within the week.

## Release routine

The numbered routine is in [`CLAUDE.md`](../CLAUDE.md#release-routine). In short: changelog, bump, tag `vX.Y.Z`, GitHub Release, README status table, memory note. A **production deploy** is a separate act: a commit on `main` whose message contains the deploy tag (see `CLAUDE.md`), made rarely because Vercel deploys are limited per month.

## Releases and tags

Tags look like `vX.Y.Z` and are created on `main` by the release routine. Each tag has a GitHub Release whose body is the matching changelog section.
