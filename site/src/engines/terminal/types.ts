/**
 * The mini-terminal: a small Unix-like shell over a virtual filesystem that lives in memory (ADR 0035).
 * Everything here is plain JSON so a whole session can be saved, replayed and graded.
 */

/** A file (`f`), a directory (`d`) or a symbolic link (`l`). `m` is the permission mode as a number, `0o644`. */
export type FsNode = { t: 'f'; c: string; m: number } | { t: 'd'; m: number } | { t: 'l'; to: string };

/** What a lesson or an arena problem declares: the starting filesystem (paths are absolute or relative to `cwd`). */
export interface TerminalSetup {
  cwd?: string;
  user?: string;
  env?: Record<string, string>;
  dirs?: string[];
  /** a string is the file content (mode 644); an object sets the mode (`'755'`, octal digits) and the content */
  files?: Record<string, string | { content?: string; mode?: string | number }>;
  links?: Record<string, string>;
}

export interface LogEntry {
  cmd: string;
  /** what the learner sees (stdout and stderr in the order they were produced) */
  out: string;
  /** stdout only: what the grader looks at */
  stdout: string;
  status: number;
}

export interface Session {
  nodes: Record<string, FsNode>;
  cwd: string;
  user: string;
  env: Record<string, string>;
  /** names a child process sees; a plain `NAME=value` stays in the shell */
  exported: string[];
  /** exit status of the last command (`$?`) */
  status: number;
  log: LogEntry[];
  /** names of the commands that ran in the lines so far (builtins and tools), for `used` checks */
  used: string[];
  /** guards against a runaway loop in a script */
  steps: number;
}

export interface RunResult {
  out: string;
  stdout: string;
  ok: boolean;
  status: number;
}

export class TermError extends Error {}
