# Writing terminal problems and lesson widgets

The mini-terminal (`site/src/engines/terminal`, ADR 0035) is a small shell that runs on a simulated Linux filesystem in the browser. It has no dependencies, loads as a lazy chunk and never touches the real machine, the network or the clock. It is built for the m58 module (command line, Linux and networks). It is **a teaching model, not Linux**: every lesson that uses it says so, and so should every new problem prompt that leans on a detail.

## A problem file
`course/problems/git/term-NNN.yaml`, `lang: git` (the Git arena shows them; a separate `shell` language is a possible follow-up), id `term-NNN`. In the arena the problem number is 200 + NNN. Two fields replace the Git ones (use one pair, never both):

```yaml
terminal_setup:       # the starting state
  cwd: commissions
  env: { MODE: dev }
  files:
    commissions/data/agents.csv: |
      agent_id,name
      A001,Dana
    commissions/scripts/run.sh: { content: "echo hi\n", mode: "644" }
  dirs: [commissions/out]
  links: { commissions/current: data }
terminal_checks:      # all must pass; graded on the final state, not on the exact commands
- type: file
  path: commissions/out/errors.txt
  contains: ERROR
  hint_he: ...
solution: |           # run line by line by the test
  grep ERROR logs/pipeline.log > out/errors.txt
```

`prompt`, `hints`, `explanation`, `interviewer_checks`, `topics`, `lessons` (required, ids of m58 lessons), `verified` and `status` work like every other problem. Paths are relative to the learner's home (`/home/learner`) unless absolute. `files` values are a string or `{content, mode}`.

## Grading
The check is made on the filesystem and on what the commands printed, never on the commands themselves. The exceptions are `used` and `not_used`, for a problem about a specific tool (use them sparingly, and say so in the prompt).

| type | needs | optional |
|---|---|---|
| `file` | `path` | `exists: false`, `content` (exact, trailing whitespace ignored), `contains`, `not_contains`, `matches` (regex), `lines` (count), `mode` (octal string) |
| `dir` | `path` | `exists: false`, `mode` |
| `link` | `path`, `target` | |
| `mode` | `path`, `mode` (octal string, for example `"755"`) | |
| `cwd` | `path` | |
| `env` | `name`, `value` (the variable must be exported) | |
| `output` | one of `equals`, `lines` (list), `contains`, `matches` | `scope: last` (only the last command) |
| `status` | `value` (exit code of the last command) | |
| `used` / `not_used` | `command` or `commands` (list) | |

Every check needs a Hebrew `hint_he` (it must contain a Hebrew letter, even when the hint is only a command). The problem must be unsolved after setup and solved after `solution`: `site/src/engines/terminal/problems.test.ts` runs every `term-*` problem and enforces both.

## What the simulator has
Commands (`help` prints the list): `. : [ awk basename bash cat cd chmod cp curl cut dig dirname echo env exit export false find grep head help ipcalc ln ls mkdir mv printenv printf pwd readlink realpath rm sed sh sort source ssh ssh-keygen stat tail tee test touch tr true uniq unset wc which whoami xargs`.

- Shell: pipes, `> >> <`, `2>`, `2>&1`, `&&`, `||`, `;`, quoting, `$VAR`, `${VAR}`, `${VAR:-default}`, `$?`, `$(...)`, `$((...))` with integers, `NAME=value cmd`, globs (`* ? [..]`, `..` segments), `for x in ...; do ...; done`, `if ... then ... fi`, scripts run with `bash script.sh` or `./script.sh` (needs mode +x, like the real thing), arguments `$1 $@ $#`.
- Permissions: octal and symbolic `chmod`, `ls -l`, `stat`; the learner is a normal user, so reading a file without the read bit fails.
- `awk` subset: `-F`, `$N`, `NR NF`, `BEGIN/END`, patterns, `+= ++`, associative arrays, `for (k in a)` (in insertion order), `printf` with `%d %s %f %x %c %%`, `if/else`, `length toupper tolower substr int`. `sed` subset: `s///` with flags `g p i`, `-n`, `-i`, `-i.bak`, `p d` with line or `/regex/` addresses.
- Network: `curl` talks to a fake API at `api.commissions.local` (status codes, `-s -i -I -X -H -d -o -w`; `--json` and `--retry` are real curl flags that the simulator does not have), `dig` and `ipcalc` answer from fixed tables, `ssh` and `ssh-keygen` model keys and `known_hosts` only.

## What is not simulated (say so in the lesson or prompt)
`jq`, `scp`, `ps`, `kill`, `top`, `sudo`, `crontab`, `systemctl`, `ping`, `nslookup`, `set`, `git`, `python`, `vim`, `nano`. A call to one of them prints a "not simulated" message so the learner learns the real syntax from the lesson text. There are no real processes, signals, network, clock or functions/`trap`/`while`/`case`. The sort order is by bytes, `ls` and `wc` are close approximations, and a redirect on a whole `for ... done` block or `done | cmd` is not supported (put the redirect on the command inside the loop).

## Authoring rules
- Start a problem from `base()` in `site/src/engines/terminal/scenarios.ts` shape: the `commissions` project folder with `data/`, `logs/`, `out/` and `scripts/` so the learner meets the same files in every lesson.
- Write multi-line files with a YAML block scalar in the problem file; never run `write.py` over term files.
- One idea per problem; the prompt names the file the learner must produce.
- A stderr line and a stdout line from one script can interleave differently than in real bash. Avoid scripts that print both to the screen when the output is graded.
- Real facts (flags, versions, defaults) that the docs sites could not confirm from the cloud are marked "check the docs" in the lesson. Keep that habit.

## Lesson widgets
In a lesson front matter: `widget: term-files`, `term-processes`, `term-pipes`, `term-text`, `term-scripts`, `term-scheduling`, `term-ssh`, `term-http`, `term-net`, `term-windows` or the free `term-sandbox`. The first fenced `bash` block in the play section becomes clickable steps; `site/src/engines/terminal/lessons.test.ts` runs them in the matching scenario (steps that start with `crontab`, `systemctl`, `ps`, `kill` or `jq` must print the "not simulated" message). New scenarios go in `site/src/engines/terminal/scenarios.ts`.

## Verifying
`cd site && npx vitest run src/engines/terminal` (engine, `problems.test.ts`, `lessons.test.ts`). The Python gate (`python -m tools.course_ci validate --enforce-coverage`) checks the structure, the check types and parameters, and that every problem lists lessons of m58.
