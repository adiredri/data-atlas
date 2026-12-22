import type { GitCheck } from '@/engines/git/check';
import type { CloudCheck } from '@/engines/cloud/grade';
import type { TerminalSetup } from '@/engines/terminal/types';
import type { CloudKind, CloudSetup } from '@/engines/cloud/types';
import type { Cell, CheckSpec, CompareOptions, DatasetSpec, Diagnostic, DiagnosticWhen, SqlEngineKind } from '@/engines';

/**
 * What the build writes into `content/problems-N.json` (course/schema/problem.schema.json) and what the
 * arena works with. `normalizeProblem` is the only place that knows the raw shape, so a schema change
 * touches one function.
 */

export type Difficulty = 'easy' | 'medium' | 'hard';

interface RawTable {
  name?: string;
  columns: Array<{ name: string; type: string }>;
  rows: Cell[][];
}

export interface RawProblem {
  id: string;
  lang: 'sql' | 'python' | 'git' | 'cloud' | 'design';
  title_he: string;
  difficulty: Difficulty;
  topics: string[];
  interview: boolean;
  roles?: string[];
  prompt: string;
  /** sql: sqlite | duckdb. python: `spark` runs the problem on mini-Spark (ADR 0032). */
  engine?: SqlEngineKind | 'spark';
  dataset?: string;
  inline_dataset?: { tables: RawTable[] | Record<string, RawTable>; title_he?: string; setup_sql?: string[] };
  /** older shape: tables inside `setup` */
  setup?: { tables?: RawTable[]; dataset?: string };
  starter?: string;
  /** python: code run before / after the learner's code, in the same namespace (never shown) */
  python_prelude?: string;
  python_epilogue?: string;
  /** git: setup script (one command per line, `@origin` acts as a teammate) and the checks on the final repository */
  git_setup?: string;
  git_checks?: GitCheck[];
  /** cloud: the simulator (iam, cidr, cost, iac, k8s, ci), its starting files and the checks on the final analysis */
  cloud_kind?: CloudKind;
  cloud_setup?: CloudSetup;
  cloud_checks?: CloudCheck[];
  /** github: same idea on top of the git engine; `github_setup` may use `@repo commissions` and `@actor <user>` */
  github_setup?: string;
  github_checks?: GitCheck[];
  /** terminal: the starting filesystem of the mini-terminal and the checks on the files and output it ends with */
  terminal_setup?: TerminalSetup;
  terminal_checks?: GitCheck[];
  hints: string[];
  solution: string;
  expected?: { columns: string[]; rows: Cell[][]; compare?: string; tolerance?: number };
  compare?: { mode?: string; tolerance?: number; ignore_column_names?: boolean; ignore_column_order?: boolean };
  diagnostics?: Array<{ when: Record<string, unknown>; message_he: string }>;
  explanation: string;
  interviewer_checks?: string;
  spark_note?: string;
  lessons?: string[];
}

export type ArenaLang = 'sql' | 'python' | 'git' | 'cloud';

/** What a problem list shows (see `loadArenaList`). */
export type ArenaSummary = Pick<ArenaProblem, 'id' | 'lang' | 'number' | 'title' | 'difficulty' | 'topics' | 'interview' | 'lessons'>;

export interface ArenaProblem {
  id: string;
  lang: ArenaLang;
  number: number;
  title: string;
  difficulty: Difficulty;
  topics: string[];
  interview: boolean;
  prompt: string;
  /** SQL engine of a SQL problem; `spark` marks a python problem on mini-Spark (PySpark API over DuckDB, ADR 0032): the runner loads it and injects `spark` */
  engine: SqlEngineKind | 'spark';
  /** a shared dataset to fetch, or null when the problem carries its own tables */
  datasetName: string | null;
  inlineDataset: DatasetSpec | null;
  starter: string;
  /** python problems only */
  pythonPrelude: string;
  pythonEpilogue: string;
  /** git problems only */
  gitSetup: string;
  gitChecks: GitCheck[];
  /** true for `github-NNN` problems: graded with `gradeGithub`, shown with the GitHub panels */
  github: boolean;
  /** the problem as the build wrote it (a cloud problem reads its `cloud_*` fields from here, so the shared code stays small) */
  raw: RawProblem;
  hints: string[];
  solution: string;
  explanation: string;
  interviewerChecks: string | null;
  sparkNote: string | null;
  lessons: string[];
  check: CheckSpec;
}

const TYPE_MAP: Record<string, DatasetSpec['tables'][string]['columns'][number]['type']> = {
  INTEGER: 'INTEGER',
  BIGINT: 'INTEGER',
  DOUBLE: 'REAL',
  REAL: 'REAL',
  'DECIMAL(12,2)': 'REAL',
  VARCHAR: 'TEXT',
  TEXT: 'TEXT',
  DATE: 'DATE',
  TIMESTAMP: 'TIMESTAMP',
  BOOLEAN: 'BOOLEAN',
};

export function toDatasetSpec(name: string, raw: NonNullable<RawProblem['inline_dataset']>): DatasetSpec {
  const list: RawTable[] = Array.isArray(raw.tables) ? raw.tables : Object.entries(raw.tables).map(([n, t]) => ({ ...t, name: n }));
  const tables: DatasetSpec['tables'] = {};
  for (const t of list) {
    if (!t.name) throw new Error(`${name}: a table without a name`);
    tables[t.name] = {
      columns: t.columns.map((c) => ({ name: c.name, type: TYPE_MAP[c.type.toUpperCase()] ?? 'TEXT' })),
      rows: t.rows,
    };
  }
  return { name, tables, ...(raw.setup_sql ? { setup_sql: raw.setup_sql } : {}), ...(raw.title_he ? { title_he: raw.title_he } : {}) };
}

/** The legacy `when: {row_count, column_count, cell}` form and the engine's `{type}` form both end up as a DiagnosticWhen. */
export function toDiagnosticWhen(when: Record<string, unknown>, firstColumn: string): DiagnosticWhen {
  if (typeof when.type === 'string') return when as unknown as DiagnosticWhen;
  const parts: DiagnosticWhen[] = [];
  if (typeof when.row_count === 'number') parts.push({ type: 'row_count', eq: when.row_count });
  if (typeof when.column_count === 'number') parts.push({ type: 'column_count', eq: when.column_count });
  const cell = when.cell as { key: Cell; column: string; equals: Cell } | undefined;
  if (cell) parts.push({ type: 'cell', key_col: firstColumn, key: cell.key, col: cell.column, equals: cell.equals });
  if (when.order_only === true) parts.push({ type: 'order_only' });
  if (when.duplicate_rows === true) parts.push({ type: 'duplicate_rows' });
  if (when.has_nulls !== undefined && when.has_nulls !== false) parts.push(typeof when.has_nulls === 'string' ? { type: 'has_nulls', col: when.has_nulls } : { type: 'has_nulls' });
  return parts.length === 1 ? (parts[0] as DiagnosticWhen) : { type: 'all', of: parts };
}

function compareOptions(raw: RawProblem): CompareOptions {
  const expectedMode = raw.expected?.compare;
  const c = raw.compare ?? {};
  const mode = (c.mode ?? expectedMode ?? 'unordered') as CompareOptions['mode'];
  const tolerance = c.tolerance ?? raw.expected?.tolerance;
  return {
    mode,
    ...(tolerance !== undefined ? { tolerance } : {}),
    ...(c.ignore_column_names ? { ignore_column_names: true } : {}),
    ...(c.ignore_column_order ? { ignore_column_order: true } : {}),
  };
}

/**
 * Several series share one language, and each counts from 001. A series gets its own hundreds (`github-003` is 103, `np-005` is 305),
 * so every exercise of a language has one number and the main series (`git-`, `py-`) comes first, in lists and in "start from exercise 1".
 */
const SERIES_START: Record<string, number> = { github: 100, term: 200, np: 300, lib: 400, infra: 500, alg: 600 };

export function problemNumber(id: string): number {
  const m = /^(.*)-(\d+)$/.exec(id);
  return m ? Number(m[2]) + (SERIES_START[m[1] ?? ''] ?? 0) : 0;
}

export function normalizeProblem(raw: RawProblem): ArenaProblem {
  if (!(raw.lang in LANG_LABEL)) throw new Error(`${raw.id}: unsupported lang`);
  if (raw.lang !== 'git' && raw.lang !== 'cloud' && !raw.expected) throw new Error(`${raw.id}: missing expected result`);
  const github = raw.lang === 'git' && !!raw.github_checks;
  const rawChecks = github ? raw.github_checks : raw.git_checks ?? raw.terminal_checks;
  if (raw.lang === 'git' && (!rawChecks || rawChecks.length === 0)) throw new Error(`${raw.id}: a git problem needs git_checks (or github_checks)`);
  const datasetName = raw.dataset ?? raw.setup?.dataset ?? null;
  const inlineRaw = raw.inline_dataset ?? (raw.setup?.tables ? { tables: raw.setup.tables } : null);
  const expected = raw.expected ?? { columns: [], rows: [] };
  const first = expected.columns[0] ?? '';
  const diagnostics: Diagnostic[] = (raw.diagnostics ?? []).map((d) => ({ when: toDiagnosticWhen(d.when, first), message_he: d.message_he }));
  return {
    id: raw.id,
    lang: raw.lang as ArenaLang,
    number: problemNumber(raw.id),
    title: raw.title_he,
    difficulty: raw.difficulty,
    topics: raw.topics,
    interview: raw.interview,
    prompt: raw.prompt,
    engine: raw.engine ?? 'sqlite',
    datasetName,
    inlineDataset: inlineRaw ? toDatasetSpec(raw.id, inlineRaw) : null,
    starter: raw.starter ?? '',
    pythonPrelude: raw.python_prelude ?? '',
    pythonEpilogue: raw.python_epilogue ?? '',
    gitSetup: (github ? raw.github_setup : raw.git_setup) ?? '',
    gitChecks: rawChecks ?? [],
    github,
    raw,
    hints: raw.hints,
    solution: raw.solution.trim(),
    explanation: raw.explanation,
    interviewerChecks: raw.interviewer_checks ?? null,
    sparkNote: raw.spark_note ?? null,
    lessons: raw.lessons ?? [],
    check: {
      expected: { columns: expected.columns, rows: expected.rows },
      compare: compareOptions(raw),
      diagnostics,
    },
  };
}

export const LANG_LABEL = { sql: 'SQL', python: 'Python', git: 'Git', cloud: 'Cloud' } as const satisfies Record<ArenaLang, string>;

/** Minutes allowed in interview mode. */
export const INTERVIEW_MINUTES: Record<Difficulty, number> = { easy: 10, medium: 20, hard: 30 };

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'קל', medium: 'בינוני', hard: 'קשה' };
