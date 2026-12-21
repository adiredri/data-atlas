# 0035. Mini-terminal: a simulated shell on a JSON file system

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
Module m58 teaches the command line, Linux and networks to people who work on Windows or in notebooks. They must type commands, read real-looking output and make mistakes without risk. A real shell is not available in the browser (no network, no accounts, free tier only), and running a real Linux (WebAssembly VM) would add megabytes to a bundle whose initial JavaScript budget is almost spent (about 0.7 KB left of 186 KB).

## Options considered
1. **A real Linux in the browser (v86, WebVM).** Faithful, but tens of megabytes, slow start, and impossible to grade by final state in a stable way. Rejected.
2. **Run real commands on a server.** Needs infrastructure, costs money and is a security risk. Rejected by the zero-cost rule.
3. **A small shell interpreter over a JSON file system (chosen).** About twenty commands, pipes, redirects, quoting, globs, variables, `$(...)`, `for` and `if`, plus a few network tools with canned answers. State is plain JSON, so a session is rebuilt by replaying the saved commands, and a problem is graded on the final state.

## Decision
- The engine lives in `site/src/engines/terminal` with no runtime dependencies and is loaded lazily (React.lazy), so it adds nothing to the initial bundle.
- State: `Session` holds the nodes (files with mode, directories, symlinks), the working directory, the user, the environment and the command log. Commands are pure functions over that state. Time, process ids and the network are fixed or canned so results are deterministic.
- Problems use `lang: git` with the pair `terminal_setup` / `terminal_checks` (ids `term-NNN`, stored in `course/problems/git/`, shown as number 200 + NNN), the same pattern as ADR 0031. Grading looks at final files, modes, links, working directory, environment, command output and exit status, and at which commands were used, never at the exact text typed.
- What is not simulated is said so by the terminal itself (`ps`, `kill`, `crontab`, `systemctl`, `jq`, `sudo`, real `ssh` and `ping` print an explanation), and `AUTHORING-terminal.md` lists every command, its supported flags and every check type.

## Consequences
- The module costs nothing to run and needs no account. A learner can break permissions, lose a file or run a script without the exec bit, and learn from the message.
- It is a teaching model, not Linux: `sort` follows C-locale byte order, `ls -l` and `wc` output are approximations, `awk` and `sed` are subsets, and there are no real processes, signals or network. Lessons must say so and point to a real terminal (WSL, a VM or a container) for the real thing.
- Terminal problems appear in the Git arena for now; a separate `shell` language can be split out later without changing the problem format.
- Revisit when a command that lessons need is missing, or if the bundle budget allows a larger engine.
