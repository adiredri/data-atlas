# 0023. A Git simulator written for the browser, graded on repository state

- **Status:** Accepted
- **Date:** 2026-12-15

## Context
The Git module (m50) teaches commits, branches, merge conflicts, rebase, reset, stash, reflog and working with a remote. Reading about these is not enough, and a learner on a phone cannot install Git. Practice must run in the browser, cost nothing, and be gradable: a problem should say "the repository must end up like this", not "type exactly this command".

## Options considered
1. **isomorphic-git** (a real Git in JavaScript). Faithful, but it implements only plumbing and porcelain basics: no `rebase`, `stash`, `cherry-pick`, `revert` or `bisect`, and its messages are not Git's. Adds a runtime dependency and a filesystem shim. Rejected.
2. **Real Git compiled to WebAssembly.** Faithful, but tens of megabytes on a free hosting tier and a slow first load on phones. Rejected.
3. **A simulator of our own** (chosen). Small (no runtime dependencies), deterministic, and designed around what is taught.
4. **A visual-only toy** (buttons instead of commands). Does not train the commands people type at work. Rejected.

## Decision
- The engine lives in `site/src/engines/git`. A repository is plain JSON (commits with their full tree, branches, tags, HEAD, index, working tree, reflog, stash, config); a session may hold remote repositories. A tree is a flat `path -> content` map, which is enough for the concepts taught and keeps merges simple (three-way line merge with git-style conflict markers).
- Commit ids are real SHA-1 over deterministic content with a simulated clock, so the same commands always give the same ids and lessons can quote them.
- Messages follow real Git closely where the lesson depends on them (rejected push, divergent pull, conflict hints, detached HEAD).
- There is no editor: commands that need one (`commit` without `-m`, interactive rebase) say so, and `rebase -i --autosquash` plus `commit --fixup` cover the common case.
- **Grading is on state, not on text.** A problem has `git_setup` (commands run before the learner starts; `@origin <cmd>` acts as a teammate in the remote, `@clone origin`, `@protect`, `@try`) and `git_checks` (declarative checks on branches, commit messages, files, remote state and commands used). Checks name commit messages, never ids, so a rebased or amended commit still counts.
- The learner's typed commands are the saved draft and are replayed on load; the repository is never stored.
- Every problem's `solution` is executed by `site/src/engines/git/problems.test.ts`: it must fail the checks at the start and pass them after the solution. The Python course CI only validates structure.

## Consequences
- Rare Git features are missing (submodules, worktrees, hooks, packfiles, binary files, `.gitattributes`). Lessons that mention them must say they are not simulated.
- A learner can get a different (valid) route than the solution; this is intended, and the checks must not assume a route unless the lesson is about it (`used` / `not_used`).
- New commands need a handler in `cmd.ts` or `remote.ts` and tests; behaviour that real Git handles but the simulator does not must fail loudly, not silently.
- Problems do not feed the SQL/Python challenge and social backend (it knows only those two languages); the arena records progress locally.
