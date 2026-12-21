// Starts mini-Spark inside a Pyodide instance (ADR 0031). Shared by workers/python.worker.mjs (browser) and
// spark/problems.test.ts (Node), so the tests exercise the same steps as the page.
//
// Steps: load Pyodide's own packages (duckdb, pandas, numpy and a few pure-Python helpers), unpack the pinned wheel
// pack (sqlframe, sqlglot, prettytable; served from engines/wheels/ because the CSP blocks PyPI), then run
// atlas_spark.py as the module `atlas_spark` and register the `pyspark` shim.

/**
 * @param {any} py Pyodide instance
 * @param {{
 *   readIndex: () => Promise<{ pyodidePackages: string[], wheels: string[] }>,
 *   readWheel: (file: string) => Promise<Uint8Array>,
 *   source: string,
 *   progress?: (p: { phase: string, label?: string }) => void,
 * }} io
 */
export async function loadSpark(py, io) {
  const progress = io.progress ?? (() => {});
  const index = await io.readIndex();
  progress({ phase: 'packages', label: 'Spark: duckdb, pandas' });
  await py.loadPackage(index.pyodidePackages);
  for (const file of index.wheels) {
    progress({ phase: 'download', label: file });
    const bytes = await io.readWheel(file);
    // unpackArchive wants a plain Uint8Array (a Node Buffer is rejected)
    py.unpackArchive(new Uint8Array(bytes), 'wheel');
  }
  progress({ phase: 'init', label: 'mini-Spark' });
  py.globals.set('__atlas_spark_src', io.source);
  try {
    py.runPython(`
import sys, types
__m = types.ModuleType("atlas_spark")
__m.__file__ = "atlas_spark.py"
sys.modules["atlas_spark"] = __m
exec(compile(__atlas_spark_src, "atlas_spark.py", "exec"), __m.__dict__)
__m.install()
# Warm-up: the first query pays for sqlglot's parser and DuckDB's planner. Pay it here, inside the long download
# budget, so the learner's first run stays well under the run time limit even on a slow phone.
import contextlib, io
from pyspark.sql import functions as __F, Window as __W
with contextlib.redirect_stdout(io.StringIO()):
    __df = __m.session().createDataFrame([(1, "a", 1.5), (2, "b", 2.5)], "k int, v string, x double")
    __df.groupBy("v").agg(__F.sum("x").alias("t")).filter(__F.col("t") > 0).orderBy(__F.col("t").desc()).show()
    __df.withColumn("r", __F.row_number().over(__W.partitionBy("v").orderBy("k"))).join(__df, "k").collect()
__m.reset()
del __m, __df, __F, __W, contextlib, io
`);
  } finally {
    py.globals.delete('__atlas_spark_src');
  }
}

/** Code the learner's namespace gets before the prelude: a fresh session called `spark`. */
export const SPARK_SESSION_SNIPPET = `
import atlas_spark as __atlas_spark_mod
spark = __atlas_spark_mod.session()
`;
