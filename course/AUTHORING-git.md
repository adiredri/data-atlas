# Writing Git problems and lesson widgets

The Git arena (`/arena?l=git`) and the lesson widget run the simulator in `site/src/engines/git`. A problem file is `course/problems/git/git-NNN.yaml`; Hebrew, same fields as other problems, plus two:

```yaml
lang: git
git_setup: |        # commands run before the learner starts
  git init
  ...
git_checks:         # all must pass (grading is on the final repository state)
- type: log
  ref: HEAD
  messages: [Add README]       # newest first
  hint_he: ...                 # shown only if this check fails
solution: |         # executed by the engine test, never shown before the learner gives up
  git add README.md
```

`expected` and `compare` are not used. Do not fill `lessons:` until the lesson exists on `main`; `topics` must be glossary term ids.

## Setup directives (setup only, never in the solution)
- `@origin <cmd>`: run the command in the remote as a teammate (set `user.name` first). `@clone origin [url]`: make the local repo a clone. `@protect <remote> <branch>`: the server refuses direct pushes (GH006). `@try <cmd>`: run a command expected to stop half way (a conflicting merge) without failing the setup.
- Use `git init` then `git config user.name/user.email` first (copy `ID` from an existing problem).

## Shell
`echo`, `printf` (use it for several lines), `cat`, `ls`, `cd`, `mkdir`, `touch`, `rm`, `mv`, `cp`, `sed -i`, `grep`, `>` and `>>`, `&&` and `;`. No pipes, no editor (`git commit` needs `-m`; `rebase -i` needs `--autosquash`).

## Check types
`head_branch`, `head_detached`, `branch_exists`, `branch_missing`, `log` (ref, messages newest first, optional `first_parent`), `log_set` (any order), `contains_commit`, `not_contains_commit`, `parents` (ref, count), `file` (path; at: worktree / index / head / any ref; content, contains, not_contains, exists), `clean`, `tracked_clean`, `no_operation`, `no_conflict_markers`, `staged`, `untracked`, `tag` (name; exists, annotated, points_to a message), `stash_count`, `same_commit`, `different_commit`, `remote_log`, `remote_branch_missing`, `upstream` (branch, to), `config`, `used` / `not_used` (substring of a command the learner typed), `in_progress`, `conflicts`.

Rules of thumb: refer to messages and branches, never ids; add `used` / `not_used` only when the route is the lesson (e.g. `revert` instead of `reset`); every check gets a Hebrew `hint_he`; Hebrew letters glued to Latin need a hyphen (`ב-main`) or backticks.

## Verifying
`cd site/src/engines && npx vitest run git/problems`: every problem must be unsolved after setup and solved after its `solution`. Remember that real Git treats changes on adjacent lines as a conflict, and so does the simulator.

## Lesson widget
In a lesson front matter, `widget: git-sandbox` (empty folder), `git-sandbox-history`, `-branches`, `-conflict`, `-remote`, `-recover`. The first fenced code block of the play section becomes clickable steps. New scenarios go in `site/src/engines/git/scenarios.ts`.

## Follow-up
The m50 lessons add richer glossary terms (`commit`, `staging-area`, `rebase`, ...). After they merge, update `topics` and add `lessons:` links.
