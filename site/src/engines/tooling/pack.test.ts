// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { prepareWheels, type WheelsConfig } from '../scripts/wheels.mjs';
import { loadTooling, needsTzdata, TOOLING_MODULES, toolingImports } from './loader.mjs';

/**
 * Every lesson widget that imports a library from the tooling wheel pack (pandera, typer, structlog, tenacity,
 * pydantic-settings) runs here on real Pyodide with the same steps the browser worker takes, so a lesson cannot ship a
 * widget that fails to import in the page.
 *
 * Needs Pyodide and, unless SPARK_WHEEL_CACHE has them, network access to PyPI (same switches as spark/problems.test.ts:
 * PYODIDE_INDEX_URL, PYODIDE_PACKAGE_BASE_URL, SPARK_WHEEL_CACHE). ATLAS_TOOLING_TESTS=0 skips it.
 */

const enabled = process.env.ATLAS_TOOLING_TESTS !== '0';
const ROOT = join(__dirname, '../../../..');
const MODULES = join(ROOT, 'course/modules');
const ENGINES = join(__dirname, '..');

/** The first python block of the "שחק עם זה" section: what the lesson widget starts with (PyLessonWidget). */
function widgetCode(markdown: string): string | null {
  const section = markdown.split(/^## /m).find((s) => s.startsWith('שחק עם זה'));
  const block = section && /^```(?:python|py)\n([\s\S]*?)^```/m.exec(section);
  return block ? (block[1] ?? null) : null;
}

const lessons = readdirSync(MODULES)
  .sort()
  .flatMap((m) => readdirSync(join(MODULES, m)).filter((f) => f.endsWith('.md')).map((f) => join(MODULES, m, f)))
  .flatMap((file) => {
    const code = widgetCode(readFileSync(file, 'utf8'));
    return code && toolingImports(code).length ? [{ id: file.split('/').pop()!.replace('.md', ''), code }] : [];
  });

interface PyLike {
  loadPackage(names: string[]): Promise<unknown>;
  loadPackagesFromImports(code: string): Promise<unknown>;
  runPython(code: string): unknown;
  runPythonAsync(code: string): Promise<unknown>;
  unpackArchive(data: Uint8Array, format: string): void;
  setStdout(opts: { batched: (s: string) => void }): void;
}

describe('toolingImports', () => {
  it('finds the pack modules a snippet imports and nothing else', () => {
    expect(toolingImports('import pandera.pandas as pa\nfrom typer.testing import CliRunner\nimport pandas')).toEqual(['pandera', 'typer']);
    expect(toolingImports('    from pydantic_settings import BaseSettings\nimport structlog, tenacity')).toEqual([
      'pydantic_settings',
      'structlog',
    ]);
    expect(toolingImports('# import pandera\nx = "from typer"')).toEqual([]);
  });
});

describe('needsTzdata', () => {
  it('is true only for code that uses named time zones', () => {
    expect(needsTzdata('from zoneinfo import ZoneInfo')).toBe(true);
    expect(needsTzdata('s.dt.tz_convert("Asia/Jerusalem")')).toBe(true);
    expect(needsTzdata('pd.Timestamp("2026-11-30", tz="Asia/Jerusalem")')).toBe(true);
    expect(needsTzdata('import pandas as pd\npd.to_datetime(x, utc=True)')).toBe(false);
  });
});

describe.skipIf(!enabled)('tooling wheel pack on Pyodide', () => {
  let py: PyLike;
  const state = { unpacked: false, loaded: new Set<string>() };
  let wheelDir = '';
  const io = {
    readIndex: async () => JSON.parse(readFileSync(join(wheelDir, 'index.json'), 'utf8')),
    readWheel: async (file: string) => new Uint8Array(readFileSync(join(wheelDir, file))),
  };

  beforeAll(async () => {
    const config = JSON.parse(readFileSync(join(ENGINES, 'scripts/assets.config.json'), 'utf8')) as { tooling: WheelsConfig };
    wheelDir = mkdtempSync(join(tmpdir(), 'atlas-tooling-'));
    await prepareWheels(config.tooling, wheelDir, process.env.SPARK_WHEEL_CACHE ? { cacheDir: process.env.SPARK_WHEEL_CACHE } : {});
    const { loadPyodide } = (await import('pyodide')) as unknown as {
      loadPyodide: (o?: { indexURL?: string; packageBaseUrl?: string; packageCacheDir?: string }) => Promise<PyLike>;
    };
    const version = (JSON.parse(readFileSync(join(ENGINES, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> })
      .devDependencies.pyodide;
    py = await loadPyodide(
      process.env.PYODIDE_INDEX_URL
        ? { indexURL: process.env.PYODIDE_INDEX_URL }
        : { packageBaseUrl: process.env.PYODIDE_PACKAGE_BASE_URL ?? `https://cdn.jsdelivr.net/pyodide/v${version}/full/`, packageCacheDir: mkdtempSync(join(tmpdir(), 'atlas-pyodide-')) },
    );
  }, 240_000);

  it('has lessons that use the pack', () => {
    expect(lessons.length).toBeGreaterThanOrEqual(5);
  });

  it(
    'imports every module of the pack',
    async () => {
      await loadTooling(py, TOOLING_MODULES, io, state);
      await py.runPythonAsync('import pandera.pandas, typer, structlog, tenacity, pydantic_settings, dotenv');
    },
    120_000,
  );

  it(
    'pandera loads after a Spark exercise put the pyspark shim in the same tab, and the shim stays',
    async () => {
      const before = await py.runPythonAsync(`
import sys, types
for k in [k for k in sys.modules if k.split(".")[0] == "pandera"]: del sys.modules[k]
sys.modules["pyspark"] = types.ModuleType("pyspark")
try:
    import pandera.pandas
    before = "ok"
except ValueError as e:
    before = "raises"
for k in [k for k in sys.modules if k.split(".")[0] == "pandera"]: del sys.modules[k]
before`);
      expect(before).toBe('raises');
      await loadTooling(py, ['pandera'], io, { unpacked: true, loaded: new Set() });
      expect(await py.runPythonAsync('import pandera.pandas as pa\nok = pa.DataFrameSchema is not None and "pyspark" in sys.modules\ndel sys.modules["pyspark"]\nok')).toBe(true);
    },
    60_000,
  );

  it(
    'named time zones work once needsTzdata() loads the package (py-206)',
    async () => {
      const code = 'import pandas as pd\nstr(pd.Timestamp("2026-11-30T22:30:00Z").tz_convert("Asia/Jerusalem").date())';
      await py.loadPackagesFromImports(code);
      if (needsTzdata(code)) await py.loadPackage(['tzdata']);
      expect(await py.runPythonAsync(code)).toBe('2026-12-01');
    },
    120_000,
  );

  for (const lesson of lessons) {
    it(
      `${lesson.id}: the widget code runs`,
      async () => {
        await loadTooling(py, toolingImports(lesson.code), io, state);
        await py.loadPackagesFromImports(lesson.code);
        const out: string[] = [];
        py.setStdout({ batched: (s) => out.push(s) });
        await py.runPythonAsync(lesson.code);
        expect(out.join('\n').trim().length, `${lesson.id} prints nothing`).toBeGreaterThan(0);
      },
      120_000,
    );
  }
});
