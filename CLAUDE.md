# CLAUDE.md: Data Atlas (אטלס הדאטה)

Hebrew-first learning site and course content. The data platform it teaches with is a separate repository, [data-atlas-platform](https://github.com/adiredri/data-atlas-platform), pinned in `platform.lock`. Read `README.md` and `docs/VERSIONING.md` first.

## Rules

- Talk to Adir in Hebrew. Code, ADRs, commit messages and PR titles are English. Explain every new term and translate it to Hebrew (he is learning).
- **Zero cost:** free tiers only (Vercel Hobby, Supabase free, GitHub Actions). Never enable a paid plan or add a billing API key (no `ANTHROPIC_API_KEY`: the tutor stays off). Keep CI runs minimal; re-run only what failed.
- **Deploys are rare.** Vercel builds only for a commit on `main` whose message contains the deploy tag (the word `deploy` in square brackets, see `site/scripts/vercel-ignore.sh`). Never put it in a message unless Adir or the coordinator asked for a production deploy. No preview deploys.
- Never touch the MyBiz Supabase project (`mywfwzdrlbpxeheszasd`) or the Vercel project `business-os`. This site's backend is the Supabase project `data-atlas`; its Vercel project is `data-atlas`.
- No secrets in the repo. The Supabase URL and anon key are public by design; the service role key and any model key live only in Supabase / Vercel secrets.
- Design is independent of other products; never mention MyBiz in the repo or UI.

## Layout

`site/` app · `course/` content (schemas in `course/schema`, authoring guides `course/AUTHORING*.md`) · `backend/` Supabase · `tools/course_ci/` validators, build, hub · `platform.lock` + `platform-src/` (git-ignored checkout of the platform) · `docs/adr/` (0015+; next free number **0023**).

## Commands

```bash
scripts/fetch-platform.sh                                   # platform-src at the pinned commit
python -m pytest tools/course_ci -q                          # validator and generator tests
python -m tools.course_ci validate --enforce-coverage        # content gate (0 errors, 100% coverage)
python -m tools.course_ci.hub                                # regenerate the project hub after notes or pin changes
cd site && npm ci && npm run lint && npm run typecheck && npm test && npm run build
```

CI: `course.yml` (content), `site.yml` (lint, types, unit, build, Playwright, axe, visual baselines; label `update-visual` regenerates screenshots on the runner), `engines.yml`, `hub.yml`, `backend.yml`, `changelog.yml`, `bump-platform-pin.yml`, `supabase-keepalive.yml`. Local visual baselines differ from CI: trust CI.

## Working with the platform pin

- Lessons point into the platform with `code_refs` (`path` + `symbol`); the build resolves them in `platform-src/` and links to the commit in `platform.lock`. A file that exists in this repo wins over the platform's.
- When the platform changes a file lessons use, bump the pin (workflow `bump-platform-pin`), fix broken refs, regenerate the hub, add a changelog line.
- Never edit `platform-src/`. Platform changes are made in the platform repository.

## Pull requests

Branch from `main`, one concern per PR, English title. **Add a line under `Unreleased` in `CHANGELOG.md`** (the `changelog` check fails otherwise; label `no-changelog` skips it for pure CI or docs-only changes). Record a decision that is hard to reverse as an ADR in `docs/adr/`.

## Release routine

When Adir says "update version", "release", or "add this to the next version":

1. Add each change to `CHANGELOG.md` under `Unreleased` (Added / Changed / Fixed / Removed).
2. Choose the bump (`docs/VERSIONING.md`): new scope = minor, fixes = patch, breaking content or schema = major.
3. Rename `Unreleased` to `X.Y.Z - YYYY-MM-DD` and open a new empty `Unreleased`.
4. Set the same version in `site/package.json` and `course/VERSION` (keep `package-lock.json` in step: `npm install --package-lock-only` in `site/`).
5. Refresh the status table in `README.md`.
6. Tag `vX.Y.Z` on `main` and create a GitHub Release whose body is that changelog section.
7. Tell the coordinator to update the spec artifact's version line and the live registry in `build-plan.md`.
8. Save one line to project memory.

Releasing is not deploying: ask before a production deploy (the deploy tag).
