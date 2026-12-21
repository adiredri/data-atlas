// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { check } from '../check/checker';
import type { CompareOptions, ResultSet } from '../types';
import { prepareWheels, type WheelsConfig } from '../scripts/wheels.mjs';
import { loadSpark, SPARK_SESSION_SNIPPET } from './loader.mjs';

/**
 * Every PySpark arena problem (`engine: spark` in course/problems/python) runs here on the real thing: Pyodide, the pinned
 * wheel pack, atlas_spark.py and workers/result_table.py, the same steps the browser worker takes. For each problem:
 *   - its starter code must NOT solve it (an error or a wrong table), and
 *   - its `solution` must pass `check()` against `expected`.
 * (tools/course_ci runs the same files on CPython; this is the proof for the browser engine.)
 *
 * Needs Pyodide and, unless SPARK_WHEEL_CACHE has them, network access to PyPI. Offline: set PYODIDE_INDEX_URL to an
 * unpacked Pyodide release (or PYODIDE_PACKAGE_BASE_URL to a mirror of its files) and SPARK_WHEEL_CACHE to a folder with the
 * three pinned wheels.
 * It runs from `npm test` inside site/src/engines (and in engines.yml); the site's own jsdom run excludes this folder.
 * ATLAS_SPARK_TESTS=0 skips it.
 */

const enabled = process.env.ATLAS_SPARK_TESTS !== '0';

const ROOT = join(__dirname, '../../../..');
const PROBLEMS = join(ROOT, 'course/problems/python');
const ENGINES = join(__dirname, '..');

interface RawSparkProblem {
  id: string;
  engine?: string;
  python_prelude?: string;
  python_epilogue?: string;
  starter?: string;
  solution: string;
  expected: ResultSet;
  compare?: CompareOptions;
}

const problems = existsSync(PROBLEMS)
  ? readdirSync(PROBLEMS)
      .filter((f) => f.endsWith('.yaml'))
      .sort()
      .map((f) => parse(readFileSync(join(PROBLEMS, f), 'utf8')) as RawSparkProblem)
      .filter((p) => p.engine === 'spark')
  : [];

interface PyProxyLike {
  get(name: string): unknown;
  set(name: string, value: unknown): void;
  has(name: string): boolean;
  destroy(): void;
}
type PyFn = (...args: unknown[]) => unknown;
interface PyLike {
  globals: { get(name: string): PyFn };
  runPython(code: string, opts?: unknown): unknown;
  runPythonAsync(code: string, opts?: { globals?: PyProxyLike }): Promise<unknown>;
}

let py: PyLike;

async function runCode(p: RawSparkProblem, code: string): Promise<{ table: ResultSet | null; error: string | null }> {
  const globals = py.globals.get('dict')() as PyProxyLike;
  globals.set('__name__', '__main__');
  try {
    await py.runPythonAsync(SPARK_SESSION_SNIPPET, { globals });
    if (p.python_prelude) await py.runPythonAsync(p.python_prelude, { globals });
    await py.runPythonAsync(code, { globals });
    if (p.python_epilogue) await py.runPythonAsync(p.python_epilogue, { globals });
    if (!globals.has('result')) return { table: null, error: "NameError: name 'result' is not defined" };
    const holder = globals.get('result') as { destroy?: () => void } | null;
    const json = py.globals.get('atlas_result_table')(holder, JSON.stringify(p.expected.columns));
    if (holder && typeof holder === 'object' && typeof holder.destroy === 'function') holder.destroy();
    return { table: JSON.parse(String(json)) as ResultSet, error: null };
  } catch (e) {
    return { table: null, error: e instanceof Error ? e.message : String(e) };
  } finally {
    globals.destroy();
  }
}

describe.skipIf(!enabled)('PySpark arena problems on Pyodide (mini-Spark)', () => {
  beforeAll(async () => {
    const config = JSON.parse(readFileSync(join(ENGINES, 'scripts/assets.config.json'), 'utf8')) as { wheels: WheelsConfig };
    const wheelDir = mkdtempSync(join(tmpdir(), 'atlas-wheels-'));
    await prepareWheels(config.wheels, wheelDir, process.env.SPARK_WHEEL_CACHE ? { cacheDir: process.env.SPARK_WHEEL_CACHE } : {});
    // The npm package only exports an ES module; load it lazily so the skipped run never touches it.
    const { loadPyodide } = (await import('pyodide')) as unknown as { loadPyodide: (o?: { indexURL?: string; packageBaseUrl?: string; packageCacheDir?: string }) => Promise<PyLike> };
    // Core files from the npm package; Pyodide's own wheels (duckdb, pandas, numpy) from the pinned CDN, cached in a temp folder.
    const version = (JSON.parse(readFileSync(join(ENGINES, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> }).devDependencies.pyodide;
    py = await loadPyodide(
      process.env.PYODIDE_INDEX_URL
        ? { indexURL: process.env.PYODIDE_INDEX_URL }
        : { packageBaseUrl: process.env.PYODIDE_PACKAGE_BASE_URL ?? `https://cdn.jsdelivr.net/pyodide/v${version}/full/`, packageCacheDir: mkdtempSync(join(tmpdir(), 'atlas-pyodide-')) },
    );
    await loadSpark(py, {
      readIndex: async () => JSON.parse(readFileSync(join(wheelDir, 'index.json'), 'utf8')),
      readWheel: async (file) => new Uint8Array(readFileSync(join(wheelDir, file))),
      source: readFileSync(join(__dirname, 'atlas_spark.py'), 'utf8'),
    });
    py.runPython(readFileSync(join(ENGINES, 'workers/result_table.py'), 'utf8'));
  }, 240_000);

  afterAll(() => {
    // Pyodide keeps the process alive only through timers it does not own; nothing to close.
  });

  it('has the sample problems', () => {
    expect(problems.length).toBeGreaterThanOrEqual(5);
  });

  for (const p of problems) {
    it(
      `${p.id}: unsolved by its starter, solved by its solution`,
      async () => {
        const spec = { expected: p.expected, ...(p.compare ? { compare: p.compare } : {}) };

        const start = await runCode(p, p.starter ?? '');
        if (start.error === null) {
          expect(check(spec, start.table).ok, `${p.id} is already solved by its starter code`).toBe(false);
        }

        const solved = await runCode(p, p.solution);
        expect(solved.error, `${p.id}: the solution raised`).toBeNull();
        const outcome = check(spec, solved.table);
        expect(outcome.ok, `${p.id}: ${outcome.kind} ${outcome.message_he}`).toBe(true);
      },
      60_000,
    );
  }
});
