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

`expected` and `compare` are not used. `lessons:` must name lessons that exist (`python -m tools.course_ci validate` checks it); `topics` must be glossary term ids.

## Setup directives (setup only, never in the solution)
- `@origin <cmd>`: run the command in the remote as a teammate (set `user.name` first). `@clone origin [url]`: make the local repo a clone. `@protect <remote> <branch>`: the server refuses direct pushes (GH006). `@try <cmd>`: run a command expected to stop half way (a conflicting merge) without failing the setup.
- Use `git init` then `git config user.name/user.email` first (copy `ID` from an existing problem).

## Shell
`echo`, `printf` (use it for several lines), `cat`, `ls`, `cd`, `mkdir`, `touch`, `rm`, `mv`, `cp`, `sed -i`, `grep`, `>` and `>>`, `&&` and `;`. No pipes, no editor (`git commit` needs `-m`; `rebase -i` needs `--autosquash`).

## Check types
`head_branch`, `head_detached`, `branch_exists`, `branch_missing`, `log` (ref, messages newest first, optional `first_parent`), `log_set` (any order), `contains_commit`, `not_contains_commit`, `parents` (ref, count), `file` (path; at: worktree / index / head / any ref; content, contains, not_contains, exists), `clean`, `tracked_clean`, `no_operation`, `no_conflict_markers`, `staged`, `untracked`, `tag` (name; exists, annotated, points_to a message), `stash_count`, `same_commit`, `different_commit`, `remote_log`, `remote_branch_missing`, `upstream` (branch, to), `config`, `used` / `not_used` (substring of a command the learner typed), `in_progress`, `conflicts`.

Rules of thumb: refer to messages and branches, never ids; add `used` / `not_used` only when the route is the lesson (e.g. `revert` instead of `reset`); every check gets a Hebrew `hint_he`; Hebrew letters glued to Latin need a hyphen (`ב-main`) or backticks.

## Plumbing, housekeeping and what is still not simulated
Added for module m56 (advanced Git), all on the flat state model, so ids stay deterministic:
- Objects: `cat-file -t|-p|-s|-e <rev|rev:path|rev^{tree}|hex-prefix>`, `ls-tree [-r] [--name-only]`, `hash-object [-w] <file>`, `write-tree`, `commit-tree <tree> [-p <parent>] -m <msg>`. A blob id is the real `sha1("blob N\0" + content)`, so `hello` gives `ce013625...`, the same as in real Git. Tree ids are derived from the nested entries; commit ids are the simulator's own.
- Refs: `update-ref [-d] <ref> <id> [<old>]`, `symbolic-ref [--short] HEAD`, `rev-list [--count] [--all] <rev|A..B>`.
- Housekeeping: `fsck [--no-reflogs] [--lost-found]` prints dangling commits, `gc [--prune=now]` removes commits that no ref, reflog entry or stash can reach (`ORIG_HEAD` does not count, as in real Git), `reflog expire --expire=now|--expire-unreachable=now [--all]`. There are no grace periods, because the simulator has no real clock.
- History: `log -S<text>` (pickaxe), `revert A..B` (newest first), `cherry-pick -n A B` and `revert -n` chains (later picks see the earlier ones), `tag -f`, `push -u` for a branch that is not checked out, and `push <tag>` / `push origin --delete <tag>` / `push --force <tag>` (a tag that exists on the server with another target is refused).
- Still NOT simulated (ADR 0023): submodules, worktrees, hooks (a problem can only check that `.githooks/pre-commit` exists and that `core.hooksPath` is set), packfiles and `git gc` compression, sparse checkout, partial clones, LFS, `rebase -i` (use `rebase --onto`, `cherry-pick -n`, `reset --soft`). Problems that need a commit id from command output embed the id (git-034, git-058): ids are deterministic for the same commands, so regenerate them if the setup changes.

## Verifying
`cd site/src/engines && npx vitest run git/problems`: every problem must be unsolved after setup and solved after its `solution`. Remember that real Git treats changes on adjacent lines as a conflict, and so does the simulator.

## Lesson widget
In a lesson front matter, `widget: git-sandbox` (empty folder), `git-sandbox-history`, `-branches`, `-conflict`, `-remote`, `-recover`, and the GitHub ones (`github-pr`, `github-actions`, `github-protect`, see `AUTHORING-github.md`). The first fenced code block of the play section becomes clickable steps. New scenarios go in `site/src/engines/git/scenarios.ts`.
