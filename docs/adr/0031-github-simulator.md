# 0031. GitHub simulator on top of the Git engine

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
Modules m55 and m56 teach GitHub as a platform (pull requests, review, branch protection, CODEOWNERS, Actions, releases, Dependabot). The Git simulator (ADR 0023) already has a remote and a tiny `gh pr` command. Real GitHub cannot be used in the browser (free tier, no accounts, no network), and running real workflow code is neither possible nor wanted.

## Options considered
1. **Separate GitHub engine with its own state.** Clean boundary, but PRs, branches, pushes and merges would be implemented twice and could disagree.
2. **Layer on the Git engine (chosen).** The hub (`Repo.hub`, on the remote repository) holds issues, rules, environments, secrets, runs and releases; PRs stay in `Repo.prs`. After every command a sync step starts workflows for pushes, tags and pull requests, dismisses stale reviews, requests CODEOWNERS reviewers and performs auto-merge. Real `gh` subcommands are implemented where they exist; settings that `gh` has no command for are `gh sim ...`.
3. **Run workflows for real in the browser (act-style or a container).** Not possible in the browser and a security risk; rejected.

## Decision
- State and rules live in `site/src/engines/github` (no runtime dependencies, so a small YAML-subset parser and expression evaluator of our own). A workflow run is decided by documented rules (test and lint markers in files, secrets, checkout, matrix, needs, environments, cache), never by executing code.
- Problems use `lang: git` with the pair `github_setup` / `github_checks` (ids `github-NNN`, stored in `course/problems/git/`, shown as number 100 + NNN). The arena, schemas and CI keep their language keys; the grader is chosen by the problem's fields.
- Widgets `github-pr`, `github-actions`, `github-protect` reuse the terminal and graph of the Git widgets and add read-only panels drawn from the engine state.
- Setup directives `@actor` and `@repo` extend the Git ones. Grading is on final state and never on ids.

## Consequences
- GitHub lessons and problems cost nothing to run and need no account. Learners meet protection messages (GH006), review gates, required checks and failing workflows safely.
- The simulation is a teaching model: outcomes follow documented rules and are not a faithful runner. `AUTHORING-github.md` lists what is simulated and what is not; lessons must not claim more.
- The hub shape is part of the saved session format only through setup replay (sessions are rebuilt from commands), so the model can change without migrating learner data.
- Revisit when rulesets, merge queue or fork workflows are needed, and when real GitHub behaviour changes (for example retired action versions).
