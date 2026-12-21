// The tooling wheel pack (ADR 0030): pandera, typer, structlog, tenacity and pydantic-settings are not in Pyodide, and the
// CSP blocks PyPI, so the build serves them from our own origin (engines/wheels-tooling/). Shared by
// workers/python.worker.mjs (browser) and tooling/pack.test.ts (Node), so the tests take the same steps as the page.
// Nothing here loads until a learner's code imports one of the modules.

export const TOOLING_MODULES = ['pandera', 'typer', 'structlog', 'tenacity', 'pydantic_settings', 'dotenv'];

/** Which of the pack's modules does the code import? (top-level `import x` / `from x...`, at any indentation) */
export function toolingImports(code) {
  const found = new Set();
  for (const m of String(code ?? '').matchAll(/^[ \t]*(?:from|import)[ \t]+([A-Za-z_]\w*)/gm)) {
    if (TOOLING_MODULES.includes(m[1])) found.add(m[1]);
  }
  return [...found];
}

/**
 * Does the code use named time zones? Python's zoneinfo (and pandas on top of it) reads them from the `tzdata` package,
 * which nothing imports by name, so loadPackagesFromImports() never loads it and `tz_convert("Asia/Jerusalem")` fails with
 * ZoneInfoNotFoundError. The worker loads the package when this is true.
 */
export function needsTzdata(code) {
  return /\b(?:zoneinfo|ZoneInfo|tz_convert|tz_localize)\b|\btz\s*=/.test(String(code ?? ''));
}

/**
 * @param {any} py Pyodide instance
 * @param {string[]} modules  result of toolingImports()
 * @param {{
 *   readIndex: () => Promise<{ wheels: string[], needs?: Record<string, string[]> }>,
 *   readWheel: (file: string) => Promise<Uint8Array>,
 *   progress?: (p: { phase: string, label?: string }) => void,
 * }} io
 * @param {{ unpacked: boolean, loaded: Set<string> }} state  kept by the caller for the life of the Pyodide instance
 */
export async function loadTooling(py, modules, io, state) {
  const pending = modules.filter((m) => !state.loaded.has(m));
  if (!pending.length) return;
  const progress = io.progress ?? (() => {});
  const index = await io.readIndex();
  const needs = [...new Set(pending.flatMap((m) => index.needs?.[m] ?? []))];
  if (needs.length) {
    progress({ phase: 'packages', label: needs.join(', ') });
    await py.loadPackage(needs);
  }
  if (!state.unpacked) {
    for (const file of index.wheels) {
      progress({ phase: 'download', label: file });
      const bytes = await io.readWheel(file);
      // unpackArchive wants a plain Uint8Array (a Node Buffer is rejected)
      py.unpackArchive(new Uint8Array(bytes), 'wheel');
    }
    py.runPython('import importlib; importlib.invalidate_caches()');
    state.unpacked = true;
  }
  if (pending.includes('pandera')) py.runPython(IMPORT_PANDERA);
  for (const m of pending) state.loaded.add(m);
}

/**
 * While it is imported, pandera asks importlib for pyspark's version. After a Spark exercise in the same tab `pyspark` is our
 * shim (spark/atlas_spark.py), which is not an installed package, so that question raises. The first import therefore runs here
 * with the shim out of sight; afterwards the learner's own import finds pandera already loaded.
 */
const IMPORT_PANDERA = `
def __import_pandera():
    import sys
    hidden = {k: sys.modules.pop(k) for k in list(sys.modules) if k.split(".")[0] == "pyspark"}
    try:
        import pandera.pandas
    finally:
        sys.modules.update(hidden)
__import_pandera()
del __import_pandera
`;
