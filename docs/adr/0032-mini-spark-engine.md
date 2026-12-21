# 0032. Mini-Spark engine: how PySpark runs in the browser and in the content CI

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
ADR 0030 chose sqlframe over DuckDB as the execution core for "PySpark in the browser" and asked thread A1 to build it. Spark itself needs a JVM, so nothing of Spark runs in a browser: what we can offer is the PySpark **API** with Spark-like behaviour on a single in-memory engine, and an honest "this part is simulated" label. The same code must (1) run in the Pyodide worker on a phone, (2) run in the content CI on CPython 3.11 so that every problem's `solution` is checked, and (3) stay inside the free tiers and the CSP (`connect-src 'self' https://cdn.jsdelivr.net/pyodide/`, PyPI is blocked).

## Options considered
1. **Adapter file around sqlframe, one source for browser and CI.** Pro: one behaviour to document and test, problems are graded the same way everywhere. Con: we patch sqlframe internals (`display_name_mapping`, `select.__wrapped__`, `sqlglot_to_spark`), so the sqlframe version is pinned and a bump needs the probe tests re-run.
2. **Two implementations** (a pure-CPython one for CI and the browser one). Con: they drift; a problem could pass in CI and fail in the browser.
3. **Fork or vendor sqlframe.** Con: maintenance burden for a learning site.

## Decision
- **Option 1.** `site/src/engines/spark/atlas_spark.py` (about 1,700 lines) is bundled as text into `python.worker.js` (esbuild text loader, as for `result_table.py`) and read by `tools/course_ci/problems.py`, which `exec`s it as module `atlas_spark` before the prelude. `install()` registers `pyspark`, `pyspark.sql`, `.functions`, `.types`, `.window`, `.errors` and friends in `sys.modules`, so learner code is ordinary PySpark.
- **Wheel pack.** `sqlframe 4.12.0`, `sqlglot 30.40.0` and `prettytable 3.19.0` are pinned with sha256 in `site/src/engines/scripts/assets.config.json`. `prepare-assets.mjs` downloads them from PyPI **at build time**, verifies the hashes and serves them from `engines/wheels/` (same origin, no CSP change); DuckDB, pandas and numpy come from the Pyodide distribution as before. Nothing loads until a Spark problem or the `spark-sandbox` widget runs: the initial JavaScript budget is untouched (184.6 of 186 KB), and Spark costs about 3 MB of wheels plus DuckDB (8.7 MB) on first use only. `loadSpark` also runs a short warm-up query inside the long download budget so the learner's first run is fast.
- **Behaviour we add on top of sqlframe:** eager `AnalysisException` / `ParseException` with Spark 3.5 messages; Spark-formatted `show()` / `printSchema()` / `dtypes`; directory-style, hive-partitioned `read` and `write` with Spark's save modes; `udf`, `spark.udf.register`, `broadcast`; case-preserving aliases and column names; Spark's `fillna` typing rules; wide-integer type mapping (`sum(int)` is `bigint`); a **simulated** `explain()` built from the query (real operator names, `*(n)` stages, `Exchange hashpartitioning(…, 200)`, `BroadcastHashJoin` when hinted) with a banner that says it is simulated.
- **Not simulated, by design:** shuffle, skew, partition counts, performance, Spark UI, `rdd`, `pandas_udf`, `mapInPandas`, streaming, Delta Lake. They raise `[NOT_SUPPORTED_IN_SIMULATION]` with a Hebrew sentence; lessons teach them with the Databricks labs.
- **Problem format.** A Spark problem is a Python problem with `engine: spark` (schema enum extended; only `spark` is valid for `lang: python`). `python_prelude` builds the input with the injected `spark`; the learner sets `result` (a DataFrame or rows); `result_table.py` collects it and `check()` compares **rows**, never text. The validator rejects nondeterministic calls, `ordered` comparison without an explicit sort, and `sqlframe` / `sqlglot` imports.
- **Proof.** `site/src/engines/spark/problems.test.ts` runs every `engine: spark` problem on real Pyodide in Node through the same `loadSpark` the worker uses (starter must not solve it, solution must), in the engines workflow. `tools/course_ci/tests/test_atlas_spark.py` pins the adapter behaviour on CPython.

## Consequences
- Content threads C1, C2 and C6 write PySpark problems against `course/AUTHORING-pyspark.md` without further engine work. A problem that needs something outside the supported surface is a signal to extend the adapter (with a test) rather than to work around it in the problem.
- Two engines must agree: DuckDB in CI (2.x) and in Pyodide (1.5.1) differ in the order of `GROUP BY` output and in some aggregates, so ordered problems need an explicit `orderBy`, and `problems.test.ts` catches the rest.
- `explain()` output is a teaching aid, not a measurement; lessons and problems may grade the strategy name, never the exact plan text.
- Bumping sqlframe, sqlglot or Pyodide means: update the pins and hashes, re-run `test_atlas_spark.py` and `problems.test.ts`, check the three `__wrapped__` / `display_name_mapping` patches still apply.
- The site build now needs PyPI at build time (CI and Vercel have it); an offline build sets `SPARK_WHEEL_CACHE` to a folder with the three wheels, or `--skip spark`.
