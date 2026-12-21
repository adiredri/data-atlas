# 0030. Content2 foundations: skeletons, term claims, arena package policy, mini-Spark engine

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
The "content2" release (0.11.0) adds 23 modules (m36-m39, m49, m55-m72), about 175 lessons, about 310 arena problems, about 630 glossary terms and a layer of role pages. Many threads will write in parallel. Four things must be fixed first so that they do not collide: module ids and path orders, who owns which glossary term, which Python libraries a problem may import, and how a Spark-like practice engine will run in the browser. The Python arena runs Pyodide 314.0.8 (Python 3.14.2) and CI judges the same solutions on CPython 3.11. The production CSP (`site/vercel.json`) allows `connect-src` and `script-src` only for `'self'`, Supabase and `cdn.jsdelivr.net/pyodide/`, so `micropip` cannot reach PyPI in production.

## Spike: what Pyodide 314.0.8 can run
Measured in Node 22 with the extracted release, a cold process per package. The phone is several times slower, so treat these as lower bounds.

| Package | Wheels incl. deps | Load / import (s) | Notes |
|---|---|---|---|
| numpy 2.4.6 | 3.0 MB | 0.4 / 0.55 | bundled |
| pandas 3.0.2 | 7.9 MB | 1.0 / 2.7 | bundled |
| polars 1.33.1 | 18.3 MB | 1.4 / 0.9 | bundled, about 190 MB RAM |
| pyarrow 22.0.0 | 17.9 MB | 4.3 / 0.55 | bundled |
| duckdb 1.5.1 | 8.7 MB | 1.7 / 0.4 | bundled |
| sqlalchemy 2.0.48 | 2.0 MB | 0.25 / 1.0 | bundled |
| pydantic 2.12.5 | 1.8 MB | 0.2 / 0.1 | bundled |
| pytest 9.0.2 | 2.8 MB | 0.4 / 1.05 | bundled |
| scipy 1.18.0 | 17.0 MB | 2.5 / 0.7 | bundled |
| requests, httpx, pyyaml, fastapi, pyiceberg, click, rich | 0.1 to 6 MB | small | bundled |
| pandera 0.37.1 | 0.9 MB (+3 small) | smoke 3.9 | micropip only |
| typer, structlog, tenacity, pydantic-settings | 0.1 to 0.3 MB | small | micropip only |
| sqlframe 4.12.0 (+sqlglot, prettytable) | 2.2 MB | import 2.8 | micropip only |
| great-expectations 1.25.0 | 19.3 MB | import 11.9, replaces pydantic | installs, too heavy |
| deltalake | none | fails | no pure or emscripten wheel |
| pyspark, chispa | none | not runnable | needs a JVM |

Loading the nine bundled libraries together costs about 28 s plus 6 s import and about 390 MB of heap in Node, so a problem must load only what it imports.

## Options considered (mini-Spark engine)
1. **Own PySpark shim over pandas.** About the same download as sqlframe (pandas + numpy about 11 MB), but every DataFrame method (window, pivot, explode, joins, SQL) is ours to write and keep correct.
2. **sqlframe over DuckDB.** A real PySpark-API implementation that compiles to SQL; needs only duckdb (already bundled) plus pure-Python wheels, about 11 MB total. Probe of 29 typical cases: 22 pass (createDataFrame with schema, select/filter/withColumn/when, groupBy/agg, pivot, joins incl. anti, string/date functions, explode, collect_list, windows, dropDuplicates, na.fill, `spark.sql` with temp views, `show`, csv read). Failures: `write.partitionBy`, `F.udf`, `pandas_udf`, `F.broadcast`, `df.rdd`, Delta `MERGE`; errors are DuckDB exceptions, not `AnalysisException`; `explain()` prints a DuckDB plan; unaliased column names differ.
3. **Do not simulate Spark; only Databricks labs.** Cheapest, but the arena then teaches PySpark only by reading.

## Decision
- **Mini-Spark: option 2.** sqlframe on DuckDB as the execution core, wrapped by a thin adapter written by thread A1 that adds `udf` (DuckDB `create_function`), a no-op `broadcast` hint, `write.partitionBy/mode` (hive-style directories via `COPY ... PARTITION_BY`), Spark-style exception mapping with Hebrew messages, a Spark-looking `explain` generated from the SQL AST (labelled as simulated) and alias naming fixes. Lessons must say what is not simulated (shuffle, performance, Spark UI, `pandas_udf`, `rdd`, Delta `MERGE`); those stay in the real Databricks Free labs.
- **Package policy.** `tools/course_ci/problems.py` rejects any problem whose prelude, solution or epilogue imports outside the standard library plus the bundled list (`ARENA_BUNDLED`). Micropip-only packages (`ARENA_WHEELPACK`) are rejected until a self-hosted wheel pack exists; `ARENA_NEVER` names packages that cannot run (pyspark, deltalake, great_expectations, chispa) with the reason. The CSP is not changed. A wheel pack means pinned wheels downloaded from PyPI at build time by `site/src/engines/scripts/prepare-assets.mjs` into `engines/wheels/`, and `prepare()` in `python.worker.mjs` calling `micropip.install` on same-origin URLs; thread A1 (sqlframe) or D6 (pandera) builds it and then moves the names to `ARENA_BUNDLED` and adds the pins to `requirements-course-python.txt`. `requirements-course-python.txt` now pins polars, pyarrow, sqlalchemy and pydantic at the Pyodide versions, and scipy 1.17.1 (Pyodide has 1.18.0, which needs Python 3.12, while CI runs 3.11). Note: it pins `pandas==3.1.2` while Pyodide ships 3.0.2; left as is, to be aligned by the engine thread.
- **Skeletons (S0 pattern, as in ADR 0022).** All 23 modules and every lesson exist as `status: draft` placeholders with valid anatomy and a generic quiz, `terms: []` and `adr: ['0030']`. Later threads overwrite one lesson file and its quiz and never touch `module.yaml`. A final check must grep for leftover `status: draft` in these modules. Extension placeholders: m13-l5, m16-l7, m19-l7..l9. Final path orders: m36 116, m37 117, m38 118, m39 119, m49 127, m55 131, m56 132, m58 133, m59 134, m60 135, m61 136, m62 137, m63 138, m64 139, m65 140 (hidden academy and practice range 100-140 stays out of the main map as before), and career or main-map modules m57 28, m66 29, m67 30, m68 31, m69 32, m70 33, m71 34, m72 35. m54 is intentionally unused. `roles.yaml` gained 14 skills with weights for all 8 roles; the new role tracks and role pages are thread R0's work.
- **Term claims.** `course/content2/claims/<thread>.yaml` lists the term ids each thread may create (716 in total: 360 management terms in G1, G2, G3 at 130, 120 and 110, and 356 for lesson threads; the spec had estimated about 270 for lesson threads). A new check (`tools/course_ci/claims.py`, schema `course/schema/claims.schema.json`) enforces: a file per thread, an id claimed once across threads, a known domain, and no collision of id, English or Hebrew name with an existing term or alias. A clash is resolved as an alias on the existing term, never a duplicate. Nine glossary domains were added: finance, strategy, operations, corporate-governance, kpis, go-to-market, funding, leadership, executive-roles.

## Consequences
- Threads can start in parallel on fixed ids, orders and term claims; the claims check turns a collision into a CI failure on that thread's PR, not on a later merge.
- Gotcha for engine and academy threads: the academy pages select modules by regex (`PYTHON_MODULE = /^m3[0-5]$/`, `TOPIC_MODULES` in `TopicPath.tsx`, `GIT_MODULE = /^m50$/`), and `order.ts` hides orders 100-119 from the path map. m36-m39 and m55/m56 will not show on the Python and Git academy pages until those regexes are widened. This ADR deliberately changes no site code.
- Phone load time: polars, pyarrow and scipy are 17 to 18 MB each. Problems that import them must be few and flagged in the prompt.
- The `great-expectations` and `deltalake` lessons are read-only code; their lessons must say so.
- Revisit when Pyodide is upgraded (re-run the spike; the lock versions are in `requirements-course-python.txt`) or when sqlframe drops DuckDB support.
