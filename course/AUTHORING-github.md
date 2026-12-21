# Writing GitHub problems and lesson widgets

GitHub is a layer on the Git engine (`site/src/engines/github`, ADR 0034). The simulated server keeps pull requests, issues, labels, branch protection, CODEOWNERS, environments, secrets, workflow runs and releases on the remote repository (`Repo.hub`). Nothing a workflow says is ever executed: runs are decided by rules (below). Read `AUTHORING-git.md` first; everything there (shell, `@origin`, `@clone`, check types of Git) still applies.

## A problem file
`course/problems/git/github-NNN.yaml`, `lang: git`, id `github-NNN`. Two fields replace the Git ones (use one pair, never both):

```yaml
github_setup: |       # commands before the learner starts
  @repo commissions
  git switch -c feature/x
github_checks:        # all must pass; graded on the final state of GitHub and the repos
- type: pr_state
  title: Make rounding explicit     # a PR or issue is found by `title` (exact) or `number`
  state: open
  hint_he: ...
solution: |           # run by the test, no @-directives
  git push -u origin feature/x
  gh pr create --title "Make rounding explicit"
```

`topics` are glossary term ids, `lessons` are m55 lesson ids (github-001..006 are linked to m55-l1, l6 and l7). In the arena the problem number is 100 + NNN (so `github-003` shows as 103 and never collides with `git-003`).

## Setup
- `@repo commissions`: a GitHub repository `acme/project` (Dana owns it) with README, `requirements.txt`, `src/commissions.py`, `tests/test_commissions.py` and `.github/workflows/ci.yml` (jobs `test` and `lint`), cloned for the learner (`You`, role admin). Start every problem from it unless the scenario needs something else.
- `@actor <user> <cmd>`: run one command as another GitHub user (for example `@actor Dana gh pr create ...`). `@origin <cmd>` writes in the server repository as Dana.
- Settings that the real `gh` has no command for are `gh sim ...`: `protect <branch> [--require-pr --approvals N --checks a,b --codeowners --dismiss-stale --strict --linear --enforce-admins]`, `env <name> [--reviewer U --branch B --secret S]`, `team <name> <members...>`, `role <user> read|write|admin`, `approve <runId>` (environment approval), `dependabot`. `@actor You gh sim role You write` demotes the learner. Learner commands in a problem may use them too (the prompt should say so, as in problem 003).
- Writing files: `printf` with `\n`. Use the `put()` helper of `scenarios.ts` (or copy a solution) to get the escaping right.

## Real `gh` that works
`pr create|list|view|checks|review|merge|ready|close|reopen|comment|edit`, `issue ...`, `label create|list|delete`, `workflow list|view|run`, `run list|view|rerun|cancel`, `release create|list|view|delete` (`--generate-notes`), `secret|variable set|list|delete`, and the shell builtin `actionlint`. `gh pr merge` needs `--merge`, `--squash` or `--rebase` like real gh. Squash commit message is `<title> (#n)`; "Closes #n" in a PR body closes the issue on merge into the default branch.

## What a simulated run decides
- Test commands (`pytest`, `npm test`, ...) fail if a file under a test path has a line starting `assert False`, `FAIL` or `raise AssertionError`. Lint commands (`ruff`, `flake8`, `eslint`, ...) fail on trailing whitespace in `.py .js .ts .sql .sh .yml`.
- A repo-needing command without `actions/checkout` fails; `pip install -r f` fails if `f` is missing; `npm ci` needs `package-lock.json`.
- Cloud CLIs (`databricks`, `az`, `aws`, `terraform`, ...) and steps that read `${{ secrets.X }}` fail when the secret is not defined (repo or environment). Environments with reviewers put the job in `waiting` until `gh sim approve <runId>`; environments can limit branches.
- Cache: `actions/cache` and `setup-* cache:` use `hashFiles`, exact hit, `restore-keys` partial hit, saved after success. Matrix (`include`, `exclude`, `fail-fast`), `needs`, `if`, `always()`, job outputs, reusable workflows (`workflow_call`, inputs, secrets, `secrets: inherit`), concurrency (`cancel-in-progress`) and artifacts are modelled. An invalid workflow file is a failed run with a note; `actionlint` lists the findings with rule names (`needs-unknown`, `script-injection`, `unpinned-action`, ...).
- Dependabot and fork PRs get no secrets.

## Check types (`github_checks`)
Any Git check type also works (`remote_log`, `file`, `tag`, `log`, ...).

| type | needs | optional |
|---|---|---|
| `pr_state` | title/number, `state` (open, draft, merged, closed) | |
| `pr_merge_method` | title/number, `method` (merge, squash, rebase) | |
| `pr_label` | title/number, `label` | `present: false` |
| `pr_review` | title/number, `user`, `state` (APPROVED, CHANGES_REQUESTED, COMMENTED) | |
| `pr_reviewer_requested` | title/number, `user` | |
| `pr_checks` | title/number, `check`, `status` | |
| `pr_mergeable` | title/number | `mergeable: false` |
| `pr_auto_merge` | title/number | `enabled: false` |
| `pr_count` | `n` | `state` |
| `issue_state` / `issue_label` / `issue_closed_by` | title/number, `state` / `label` | `pr_title` |
| `label_exists` | `name` | `color` |
| `protection` | `branch` | `requirePr approvals codeowners dismissStale strict enforceAdmins linear allowForce allowDelete`, `checks` |
| `no_protection` | `branch` | |
| `codeowners_owner` | `path`, `owner` | `branch` |
| `env_protected` | `name` | `reviewers branches secrets` |
| `secret_exists` | `name` | `env`, `present: false` |
| `workflow_valid` | `path` | `at` (worktree, a ref, `remote:main`), `strict` |
| `workflow_diag` | `path`, `rule` | `at`, `present: false` |
| `run` | `workflow` (file name or workflow name) | `branch event conclusion count` |
| `run_job` | `workflow`, `job`, `conclusion` | |
| `run_log` | `workflow`, `text` | `present: false` |
| `actions_cache` | `prefix` | `present: false` |
| `release` | `tag` | `exists: false`, `notes_contains`, `points_to` |
| `remote_file` | `path` | `branch exists contains not_contains` |

Rules of thumb: never use commit ids; give every check a Hebrew `hint_he`; the problem must be unsolved after setup and solved after `solution` (a workflow run that the setup already made counts as setup, so `run` checks that expect a rerun should check `conclusion: success` when the setup run failed). Run ids are stable: in `@repo commissions` the first `ci.yml` run is 1, the next push is 2, and so on.

## Lesson widgets
In a lesson front matter: `widget: github-pr` (open PR from Dana, asks the learner to review), `github-actions` (CI and a deploy workflow with an environment that needs approval) or `github-protect` (protected `main`, CODEOWNERS, the learner has `write`). The first fenced block in the play section becomes clickable steps. New scenarios go in `site/src/engines/github/scenarios.ts`.

## Verifying
`cd site/src/engines && npx tsc -p . --noEmit && npx vitest run github` (engine tests and `github/problems.test.ts`, which runs every `github-*` problem). The Python gate (`python -m tools.course_ci validate --enforce-coverage`) checks structure and that every check has its parameters.

## Not simulated
Real runner behaviour (timing, versions, flaky tests), `pull_request_target` token scopes beyond the secret rule, forks, rulesets (only classic branch protection), merge queue, GitHub Apps, Pages, Codespaces, code scanning. Lessons should say so.
