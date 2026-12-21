# Authoring PySpark problems and lessons (mini-Spark, ADR 0032)

Read `course/AUTHORING.md` and `course/AUTHORING-python.md` first (Hebrew style, glossary rule, lesson anatomy, the
`py-NNN` problem format). This file adds what is specific to PySpark: PySpark code now **runs in the browser**, on
**mini-Spark**: [sqlframe](https://github.com/eakmanrq/sqlframe) (the real PySpark DataFrame API, compiled to SQL)
executing on DuckDB, plus our adapter `site/src/engines/spark/atlas_spark.py`. Same file in the browser (Pyodide) and in
the content CI (CPython). There is no cluster, no shuffle, no optimizer, no Spark UI: see section 5 for what is
simulated and what is not.

```
python -m venv .venv && . .venv/bin/activate        # Python 3.11
pip install -r requirements-course.txt -r requirements-course-python.txt   # the second file pins sqlframe, sqlglot, prettytable, duckdb
python -m tools.course_ci.fill_expected course/problems/python/py-126.yaml  # runs `solution` on mini-Spark, writes `expected`
python -m tools.course_ci validate --enforce-coverage                       # a red validate is a red PR
python -m pytest tools/course_ci/tests/test_atlas_spark.py -q               # the adapter itself
cd site/src/engines && npm ci && npm test                                    # runs EVERY spark problem on real Pyodide (see 6)
```

## 1. A problem file

Same file as any Python arena problem (`course/problems/python/py-NNN.yaml`, `lang: python`) plus one field:

| Field | Meaning |
|---|---|
| `engine: spark` | **Required.** Switches on PySpark: the page loads mini-Spark (about 3 MB of wheels plus DuckDB, lazy, only on Spark problems) and `import pyspark` becomes legal in `starter` / `python_prelude` / `solution`. |
| `python_prelude` | Setup, runs first, never shown as the learner's code (the page shows it read-only as `data.py`). A SparkSession called **`spark`** already exists. Build the input DataFrames here: `spark.createDataFrame(rows, "a string, b double")`. |
| `starter` | The learner's starting code. Always mention which names exist (`# spark ו-commissions מוגדרים כבר`) and start with something that does **not** solve the problem. |
| `python_epilogue` | Runs after the learner's code in the same namespace. Use it to read back what they wrote (see py-125) or to compute the value to grade. Optional. |
| `solution` | A complete answer. `fill_expected` runs it, the CI and `problems.test.ts` check it passes. |
| `result` | The learner's code must set a variable **`result`**. It may be a **Spark DataFrame** (collected and graded, never its text), a list of `Row`s, a list of dicts or a pandas DataFrame. The error for a missing `result` is already friendly. |
| `expected`, `compare`, `diagnostics`, `hints`, `explanation`, `lessons`, `topics`, `roles`, `interview`, `spark_note` | As in `AUTHORING-python.md`. `spark_note` is the honest "what really happens on a cluster" paragraph; fill it on every problem. |

Rules the validator enforces on `engine: spark` problems (`tools/course_ci/problems.py`):

- Grade on **result rows**, never on printed text, `explain()` output or `df.show()`.
- `compare: {mode: ordered}` only when the solution has an explicit `orderBy` / `sort` (row order after `groupBy` or a join
  is not defined, and DuckDB's differs between the CI version and the browser's).
- No nondeterminism in `starter` / `prelude` / `solution`: `rand(`, `randn(`, `current_date`, `current_timestamp`,
  `now(`, `uuid(`, `monotonically_increasing_id`, `sample(`.
- Imports: `pyspark.*`, the stdlib and the arena's bundled libraries (pandas, numpy, ...). `sqlframe` and `sqlglot` are
  rejected (the learner must see PySpark, not our plumbing; do not import `duckdb` either). `pyspark` without
  `engine: spark` is rejected.
- Hints, prompt and explanation must contain Hebrew letters; a hint that is only code fails. Quote a YAML scalar that
  contains `: ` (title, hint). Topics must be existing glossary term ids; lessons must be existing lesson ids.

Ids: `py-NNN` continuing the Python numbering. Samples are `py-121..125` (groupBy/agg, window `row_number`, `left_anti`
+ `F.broadcast`, UDF vs built-in, `partitionBy` write). Suggested ranges: **C1 py-126..155, C2 py-156..185**, C6
(pandas) py-186..210; take the next free number if another thread already used one.

Input data: keep it to 4 to 12 rows written inline in the prelude. The insurance-commissions domain (agents, policies,
payments, commissions, months like `2026-11`) is the running example of the course; reuse its column names
(`agent_id`, `policy_id`, `month`, `amount`).

## 2. Writing the checks well

- Grade the **final DataFrame** (`expected` columns and rows). For things that are not a table (a partitioned write, a
  schema, a plan) use the epilogue to turn them into a small table, like py-125 does:
  `result = spark.read.parquet(out_dir).groupBy("month").count()`.
- A plan question ("which join does Spark pick?") is graded by a value the epilogue extracts, for example
  `result = [(("BroadcastHashJoin" in plan),)]` where `plan` is captured from `df.explain()` through
  `contextlib.redirect_stdout`. Remember that the plan is **simulated** (section 5): grade only the strategy name or the
  presence of `Exchange`, never the exact text.
- Exceptions: to check that the learner's code *raises* `AnalysisException`, wrap it in the epilogue (`try / except
  AnalysisException`) and set `result` to a one-row table.
- Diagnostics (`when` forms in `AUTHORING-python.md`) work on the collected table, so a typical wrong answer
  (forgetting `orderBy`, a `left` join instead of `left_anti`, counting duplicates) can be named in Hebrew.

## 3. Lessons: the `spark-sandbox` widget

`widget: spark-sandbox` in a lesson's front matter mounts the same runnable editor as `py-play`, with PySpark: `spark`
exists, `df.show()` prints a Spark-style table to the output panel, `df.explain()` prints the (simulated) plan, errors come
back in Hebrew. The starter code is the **first Python code block of section 5 (שחק עם זה)**; make it short and make it
print something with `show()`. The engine downloads on the first run only (progress text is shown); lessons that do not use
the widget cost nothing. An `exercise: {kind: python, run: py-NNN}` points at an arena problem, as before.

Do not touch the m39 lessons from this thread; C1/C2 own them.

## 4. What works (supported surface)

Verified by `tools/course_ci/tests/test_atlas_spark.py`, 70 probe cases and the 5 sample problems.

- **Session and IO:** `spark` (a `SparkSession`; `SparkSession.builder.appName(..).getOrCreate()` also works),
  `spark.range`, `createDataFrame` (rows, tuples, dicts, `Row`, DDL string schema or `StructType`), `spark.sql`,
  `createOrReplaceTempView`, `spark.table`, `spark.conf.set/get`, `spark.read` / `df.write` for **csv, json, parquet and
  text**, `option`, `schema`, `mode` (`error`, `overwrite`, `append`, `ignore`), `partitionBy`, `saveAsTable`, `insertInto`.
  Writes create a **directory** of `part-00000-...snappy.parquet` files plus `_SUCCESS`, partition folders are
  `month=2026-11` and nulls go to `__HIVE_DEFAULT_PARTITION__`, like Spark. Files live in the browser's in-memory file
  system; use `tempfile.mkdtemp()` in the prelude and pass the path in as a variable.
- **DataFrame:** `select`, `selectExpr`, `withColumn`, `withColumnRenamed`, `drop`, `filter` / `where` (column or SQL
  string), `distinct`, `dropDuplicates`, `orderBy` / `sort` (`asc`, `desc`, `*_nulls_*`), `limit`, `union`, `unionByName`,
  `intersect`, `subtract`, `exceptAll`, `join` (inner, left, right, full, `left_semi`, `left_anti`, cross), `crossJoin`,
  `groupBy` (+ `agg`, `count`, `sum`, `avg`, `min`, `max`, `pivot`), `rollup`, `cube`, `agg`, `na.fill/drop/replace`,
  `fillna` (only fills columns of the matching type, like Spark), `describe` (no `summary`), `unpivot`,
  `transform`, `alias`, `hint`, `toPandas`, `collect`, `first`, `head`, `take`, `tail`, `count`, `columns`, `dtypes`,
  `schema`, `printSchema`, `show(n, truncate, vertical)`.
- **Functions** (`pyspark.sql.functions`): the whole sqlframe set: aggregates, `when/otherwise`, string, regexp, date and
  timestamp functions, arrays, maps, structs, `explode`, `from_json` / `to_json`, `coalesce`, `expr`, `lit`, window
  functions (`row_number`, `rank`, `dense_rank`, `lag`, `lead`, `sum().over`, frames with `rowsBetween`), plus ours:
  `F.broadcast`, `F.udf` (decorator and call forms, with or without a return type), `spark.udf.register`,
  `monotonically_increasing_id`, `spark_partition_id` (always 0), `input_file_name`, `explode_outer`, `call_udf`.
- **Types:** `pyspark.sql.types` (`StructType`, `StructField`, `StringType`, ...), `Row`, `Window`, `WindowSpec`.
- **Exceptions:** `pyspark.errors` / `pyspark.sql.utils` names (`AnalysisException`, `ParseException`,
  `IllegalArgumentException`, `PythonException`, ...) with Spark 3.5 messages such as
  `[UNRESOLVED_COLUMN.WITH_SUGGESTION] A column or function parameter with name ... cannot be resolved. Did you mean one
  of the following? [...]`, `[TABLE_OR_VIEW_NOT_FOUND]`, `[PARSE_SYNTAX_ERROR]`, `[CAST_INVALID_INPUT]`,
  `[PATH_ALREADY_EXISTS]`. **AnalysisException is raised on the line that writes the bad transformation** (eager
  analysis), as in Spark, not at `collect()`. The page translates them to Hebrew (`engines/python/errors-he.ts`).
- **Output shape:** `show()` is Spark 3.5 formatted (right-aligned, truncate 20, `only showing top 20 rows`, `null`),
  `printSchema()` prints the tree (`long`, `string`, `double`, `nullable = true`), `df.dtypes` uses Spark type names.
- **Simulated `explain()`:** `df.explain()` and `explain(True/"formatted")` print a physical plan with the real
  operator names (`Scan`, `Project`, `Filter`, `HashAggregate` partial and final, `Exchange hashpartitioning(..., 200)`,
  `Sort`, `SortMergeJoin`, `BroadcastHashJoin` when `F.broadcast`/`hint("broadcast")` is used, `Window`, `CollectLimit`)
  and numbered `*(n)` whole-stage blocks, followed by a banner saying it is simulated.
- **No-ops that return the DataFrame:** `cache`, `persist`, `unpersist`, `checkpoint`, `repartition`,
  `repartitionByRange`, `coalesce`, `sortWithinPartitions` (results are identical on one machine, performance is not
  modelled).

## 5. Not simulated (say so in the lesson, then point to the Databricks lab)

These raise `PySparkNotImplementedError` with `[NOT_SUPPORTED_IN_SIMULATION]` and a Hebrew sentence, or silently do
nothing (performance):

- Shuffle, data skew, spill, partition counts, executors, the Spark UI, AQE, `explain` accuracy, timings, cost. A lesson
  about performance explains the concept and shows the (simulated) plan; the measurement is a Databricks lab.
- `df.rdd`, `sparkContext.parallelize`, `foreach`, `foreachPartition`, `mapInPandas`, `mapInArrow`, `applyInPandas`,
  `pandas_udf`, structured streaming (`readStream`, `writeStream`), `stack(...)` inside `expr` (use `unpivot` or
  `explode(array(struct(...)))`), Delta Lake (`format("delta")`, `MERGE`, time travel; no browser wheel exists), Hive
  catalog, JDBC, `spark.read.format("xml")`.
- **Three schema differences.** `inferSchema` is ignored (columns stay `string`); a bad value in a CSV read with an explicit
  schema raises, while real Spark defaults to `PERMISSIVE` and returns `null`; `nullable=False` is not enforced, while real
  `createDataFrame` rejects a `null`. Name the difference wherever a learner could take the simulator's behaviour for Spark's.
- **Broadcast needs a hint here.** The simulated plan shows `BroadcastHashJoin` only with `F.broadcast` / `hint`; real Spark
  broadcasts a side under `spark.sql.autoBroadcastJoinThreshold` (10 MB) by itself. Say so when a lesson removes the hint.
- `df.sample()` runs but is **not reproducible**: never use it in a graded problem.

## 6. Gotchas

- **Column names are case-insensitive** (as in Spark with the default settings) but keep the case you wrote; ask for
  `df.columns` in prose, not for exact case in a check.
- **Row order:** only `orderBy` guarantees it. After `groupBy`, joins, `distinct`, `explode` and window functions without
  an explicit sort, use `compare: unordered` (the default).
- **Numbers:** the checker compares numbers with a tolerance and treats `2000` and `2000.0` as equal, so integer vs
  double type differences do not fail a problem; still keep `sum` of money as `double`, like the repo's contracts do
  (and say in `spark_note` that `decimal(18,2)` is the right type in production).
- **Nested field selects** such as `select("s.n")` name the column `s.n` (Spark names it `n`): alias it.
- **Unaliased aggregate names** follow Spark (`sum(amount)`, `count(1)`, `avg(amount)`); `countDistinct` shows as
  `count(distinct x)` in lower case. Alias in problems that grade column names.
- **DuckDB differences** (version, `array_distinct` order, rounding of float sums in the last digit): use
  `compare: {tolerance: ...}` for non-trivial float math and sort arrays before grading them.
- The session is **reset for every run** (a fresh `spark`, no temp views or UDFs left from the previous run).
- A run has a 25 second limit in the browser. Data stays tiny, so a problem that takes more than 2 seconds in
  `problems.test.ts` is doing something wrong.
- The Hebrew error translations live in `site/src/engines/python/errors-he.ts` (`AnalysisException` and friends). Add a
  rule there when a lesson relies on a new Spark error.

## 7. Where things live

| Piece | Path |
|---|---|
| Adapter (one file, browser and CI) | `site/src/engines/spark/atlas_spark.py` |
| Wheel pack pins (sha256) and build | `site/src/engines/scripts/assets.config.json` (`wheels`), `scripts/wheels.mjs` |
| Worker (lazy loading, `spark` session) | `site/src/engines/workers/python.worker.mjs`, `spark/loader.mjs` |
| Result contract (DataFrame to table) | `site/src/engines/workers/result_table.py` |
| Validator rules | `tools/course_ci/problems.py` (`_check_spark`, `check_imports`) |
| Proof on real Pyodide | `site/src/engines/spark/problems.test.ts` (every `engine: spark` problem: starter does not solve, solution does) |
| Decision | `docs/adr/0032-mini-spark-engine.md` |
