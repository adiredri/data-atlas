import type { SqlEngineKind } from '@/engines';

/**
 * Lesson widgets of the SQL academy. A lesson's front matter says `widget: sql-payments`; the lesson renderer looks the id
 * up here and mounts <SqlPlayground dataset=... starter=... />. The starter query comes from the lesson itself
 * (its "שחק עם זה" section), so one dataset can serve many lessons.
 */
export interface SqlWidget {
  dataset: string;
  engine: SqlEngineKind;
}

export const SQL_WIDGETS: Record<string, SqlWidget> = {
  'sql-agents': { dataset: 'agents', engine: 'sqlite' },
  'sql-policies': { dataset: 'policies', engine: 'sqlite' },
  'sql-commissions': { dataset: 'commissions', engine: 'sqlite' },
  'sql-payments': { dataset: 'payments', engine: 'sqlite' },
  'sql-agent-history': { dataset: 'agent_history', engine: 'sqlite' },
  'sql-events': { dataset: 'events', engine: 'sqlite' },
  'sql-fx': { dataset: 'fx', engine: 'sqlite' },
  'sql-recon': { dataset: 'recon', engine: 'sqlite' },
  'sql-agent-history-duckdb': { dataset: 'agent_history', engine: 'duckdb' },
  'sql-recon-duckdb': { dataset: 'recon', engine: 'duckdb' },
  'sql-events-duckdb': { dataset: 'events', engine: 'duckdb' },
  'sql-commissions-duckdb': { dataset: 'commissions', engine: 'duckdb' },
  'sql-fx-duckdb': { dataset: 'fx', engine: 'duckdb' },
  'sql-agents-duckdb': { dataset: 'agents', engine: 'duckdb' },
};

export function sqlWidget(id: string | undefined | null): SqlWidget | null {
  return (id && SQL_WIDGETS[id]) || null;
}

/**
 * Lesson widgets of the Python academy. `py-play` is a plain runnable editor, `py-pandas` is the same with pandas
 * loaded up front, `spark-sandbox` runs PySpark (a `spark` session exists). The starter code comes from the lesson's "play" section.
 */
export interface PyWidget {
  pandas: boolean;
  /** `spark-sandbox`: PySpark on mini-Spark (ADR 0032); loads on the first run and gives the code a `spark` session */
  spark?: boolean;
}

export const PY_WIDGETS: Record<string, PyWidget> = {
  'py-play': { pandas: false },
  'py-pandas': { pandas: true },
  'spark-sandbox': { pandas: false, spark: true },
};

export function pyWidget(id: string | undefined | null): PyWidget | null {
  return (id && PY_WIDGETS[id]) || null;
}

/**
 * Lesson widgets of the Git module (m50): `git-sandbox` is an empty folder, the others start from a prepared repository
 * (see engines/git/scenarios.ts). The starter commands come from the first code block of the lesson's "play" section.
 */
/** Lesson widgets of the cloud simulator (`cloud-iam`, `cloud-cidr`, ...; the list is `SCENARIOS` in engines/cloud/scenarios.ts). */
export function isCloudWidget(id: string | undefined | null): boolean {
  return Boolean(id && /^cloud-[a-z0-9-]+$/.test(id));
}

export function isGitWidget(id: string | undefined | null): boolean {
  return Boolean(id && /^git-sandbox(-|$)/.test(id));
}

/**
 * Lesson widgets of the GitHub module (m55): `github-pr`, `github-actions` and `github-protect`. Each starts a Git
 * terminal on a repository with a simulated GitHub behind it (see engines/github/scenarios.ts).
 */
export function isGithubWidget(id: string | undefined | null): boolean {
  return Boolean(id && /^github-(pr|actions|protect)$/.test(id));
}

/**
 * Lesson widgets of the command-line module (m58): `term-sandbox` and the other `term-<scenario>` ids. Each one starts the
 * mini-terminal on a simulated project folder (see engines/terminal/scenarios.ts).
 */
export function isTerminalWidget(id: string | undefined | null): boolean {
  return Boolean(id && /^term-[a-z]+$/.test(id));
}
