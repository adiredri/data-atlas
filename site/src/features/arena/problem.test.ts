import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeProblem, problemNumber, toDiagnosticWhen, toDatasetSpec } from './problem';
import { RAW_17 } from './fixtures';

describe('normalizeProblem', () => {
  it('maps the raw shape to what the arena works with', () => {
    const p = normalizeProblem(RAW_17);
    expect(p.number).toBe(17);
    expect(p.engine).toBe('sqlite');
    expect(p.datasetName).toBe('payments');
    expect(p.solution).toBe('SELECT agent_id, 1 AS net_paid FROM payments;');
    expect(p.check.compare?.mode).toBe('ordered');
    expect(p.check.expected.columns).toEqual(['agent_id', 'net_paid']);
  });

  it('defaults the engine to sqlite and the comparison to unordered', () => {
    const rest: Partial<typeof RAW_17> = { ...RAW_17 };
    delete rest.engine;
    delete rest.compare;
    const p = normalizeProblem(rest as typeof RAW_17);
    expect(p.engine).toBe('sqlite');
    expect(p.check.compare?.mode).toBe('unordered');
  });

  it('reads the older shape: compare inside expected, tables inside setup', () => {
    const rest: Partial<typeof RAW_17> = { ...RAW_17 };
    delete rest.compare;
    delete rest.dataset;
    const p = normalizeProblem({
      ...(rest as typeof RAW_17),
      expected: { columns: ['a'], rows: [[1]], compare: 'tolerance', tolerance: 0.5 },
      setup: { tables: [{ name: 't', columns: [{ name: 'a', type: 'DECIMAL(12,2)' }], rows: [[1]] }] },
    });
    expect(p.check.compare).toMatchObject({ mode: 'tolerance', tolerance: 0.5 });
    expect(p.datasetName).toBeNull();
    expect(p.inlineDataset?.tables.t?.columns[0]?.type).toBe('REAL');
  });

  it('keeps the raw simulator fields of a cloud problem for the lazy workbench', () => {
    const base = { ...RAW_17, lang: 'cloud' as const, id: 'cloud-001' };
    delete (base as Partial<typeof RAW_17>).expected;
    const raw = { ...base, cloud_kind: 'iam' as const, cloud_setup: { files: [{ name: 'policy.json', content: '{}' }] }, cloud_checks: [{ type: 'no_finding' as const }] };
    const p = normalizeProblem(raw);
    expect(p.lang).toBe('cloud');
    expect(p.raw.cloud_kind).toBe('iam');
    expect(p.raw.cloud_setup?.files[0]?.name).toBe('policy.json');
    expect(p.raw.cloud_checks).toHaveLength(1);
  });

  it('refuses design problems', () => {
    expect(() => normalizeProblem({ ...RAW_17, lang: 'design' })).toThrow(/unsupported lang/);
  });

  it('reads a git problem without an expected result', () => {
    const rest: Partial<typeof RAW_17> = { ...RAW_17 };
    delete rest.expected;
    const p = normalizeProblem({ ...(rest as typeof RAW_17), lang: 'git', id: 'git-001', git_setup: 'git init', git_checks: [{ type: 'clean' }] });
    expect(p).toMatchObject({ lang: 'git', number: 1, gitSetup: 'git init' });
    expect(p.gitChecks).toHaveLength(1);
    expect(() => normalizeProblem({ ...(rest as typeof RAW_17), lang: 'git', git_checks: [] })).toThrow(/git_checks/);
  });

  it('reads a terminal problem: its setup and checks, grader flag and number 200+N', () => {
    const rest: Partial<typeof RAW_17> = { ...RAW_17 };
    delete rest.engine;
    delete rest.expected;
    const p = normalizeProblem({
      ...(rest as typeof RAW_17),
      lang: 'git',
      id: 'term-005',
      terminal_setup: { cwd: 'commissions', files: { 'commissions/a.txt': 'x\n' } },
      terminal_checks: [{ type: 'env', name: 'MODE', value: 'prod' }],
    });
    expect(p).toMatchObject({ lang: 'git', github: false, number: 205 });
    expect(p.raw.terminal_setup).toEqual({ cwd: 'commissions', files: { 'commissions/a.txt': 'x\n' } });
    expect(p.gitChecks).toEqual([{ type: 'env', name: 'MODE', value: 'prod' }]);
  });

  it('reads a github problem: its own fields, grader flag and a number after the git series', () => {
    const rest: Partial<typeof RAW_17> = { ...RAW_17 };
    delete rest.expected;
    const p = normalizeProblem({ ...(rest as typeof RAW_17), lang: 'git', id: 'github-003', github_setup: '@repo commissions', github_checks: [{ type: 'protection', branch: 'main' }] });
    expect(p).toMatchObject({ lang: 'git', github: true, number: 103, gitSetup: '@repo commissions' });
    expect(p.gitChecks).toHaveLength(1);
    expect(normalizeProblem({ ...(rest as typeof RAW_17), lang: 'git', id: 'git-003', git_setup: 'git init', git_checks: [{ type: 'clean' }] }).github).toBe(false);
  });

  it('keeps the python prelude and epilogue', () => {
    const p = normalizeProblem({ ...RAW_17, lang: 'python', python_prelude: 'X = 1', python_epilogue: 'result = X' });
    expect(p).toMatchObject({ lang: 'python', pythonPrelude: 'X = 1', pythonEpilogue: 'result = X' });
  });

  it('marks PySpark problems (engine: spark) and keeps the SQL engine default', () => {
    const p = normalizeProblem({ ...RAW_17, lang: 'python', engine: 'spark', id: 'py-121' });
    expect(p).toMatchObject({ lang: 'python', engine: 'spark' });
    expect(normalizeProblem({ ...RAW_17, lang: 'python', id: 'py-001' }).engine).toBe('sqlite');
    expect(normalizeProblem(RAW_17).engine).toBe('sqlite');
  });

  it('requires an expected result', () => {
    const rest: Partial<typeof RAW_17> = { ...RAW_17 };
    delete rest.expected;
    expect(() => normalizeProblem(rest as typeof RAW_17)).toThrow(/expected/);
  });

  it('turns the legacy cell and count diagnostics into the checker conditions', () => {
    const p = normalizeProblem(RAW_17);
    expect(p.check.diagnostics?.[0]?.when).toEqual({ type: 'cell', key_col: 'agent_id', key: 'AGT001', col: 'net_paid', equals: 2400 });
    expect(p.check.diagnostics?.[1]?.when).toEqual({ type: 'column_count', eq: 1 });
  });
});

describe('toDiagnosticWhen', () => {
  it('keeps a condition that already has a type', () => {
    expect(toDiagnosticWhen({ type: 'order_only' }, 'x')).toEqual({ type: 'order_only' });
  });
  it('combines several legacy keys with all-of', () => {
    expect(toDiagnosticWhen({ row_count: 3, column_count: 2 }, 'x')).toEqual({
      type: 'all',
      of: [
        { type: 'row_count', eq: 3 },
        { type: 'column_count', eq: 2 },
      ],
    });
  });
  it('understands the flag forms', () => {
    expect(toDiagnosticWhen({ duplicate_rows: true }, 'x')).toEqual({ type: 'duplicate_rows' });
    expect(toDiagnosticWhen({ has_nulls: 'net' }, 'x')).toEqual({ type: 'has_nulls', col: 'net' });
  });
});

describe('toDatasetSpec', () => {
  it('accepts tables as a list or as a record', () => {
    const cols = [{ name: 'a', type: 'VARCHAR' }];
    const a = toDatasetSpec('x', { tables: [{ name: 't', columns: cols, rows: [['q']] }] });
    const b = toDatasetSpec('x', { tables: { t: { columns: cols, rows: [['q']] } } });
    expect(a.tables).toEqual(b.tables);
    expect(a.tables.t?.columns[0]?.type).toBe('TEXT');
  });
});

describe('problemNumber', () => {
  it('reads the number from the id', () => {
    expect(problemNumber('sql-042')).toBe(42);
    expect(problemNumber('weird')).toBe(0);
  });

  it('puts github problems after git and terminal problems after both', () => {
    expect(problemNumber('github-003')).toBe(103);
    expect(problemNumber('term-012')).toBe(212);
  });

  it('gives every arena problem of a language its own number, with the main series first', () => {
    const root = join(__dirname, '../../../../course/problems');
    for (const [dir, main] of [['python', 'py'], ['git', 'git'], ['sql', 'sql']] as const) {
      const ids = readdirSync(join(root, dir)).filter((f) => f.endsWith('.yaml')).map((f) => f.replace('.yaml', ''));
      const numbers = ids.map(problemNumber);
      expect(new Set(numbers).size, `${dir}: two problems share a number (add the new series to SERIES_START)`).toBe(ids.length);
      expect(ids[numbers.indexOf(Math.min(...numbers))]).toBe(`${main}-001`);
    }
  });
});
