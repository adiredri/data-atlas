"""The mini-Spark adapter (site/src/engines/spark/atlas_spark.py, ADR 0032) on CPython.

The browser runs the same file on Pyodide (site/src/engines/spark/problems.test.ts proves that for every problem).
These tests pin the Spark behaviour the lessons and problems rely on, and the places where the simulation
deliberately says "not supported"."""

import importlib.util
import os
import sys

import pytest

pytest.importorskip("sqlframe")


@pytest.fixture(scope="module")
def atlas():
    from tools.course_ci.problems import ATLAS_SPARK_PY

    spec = importlib.util.spec_from_file_location("atlas_spark", ATLAS_SPARK_PY)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["atlas_spark"] = mod
    spec.loader.exec_module(mod)
    mod.install()
    yield mod
    for name in [n for n in sys.modules if n == "pyspark" or n.startswith("pyspark.")]:
        del sys.modules[name]


@pytest.fixture()
def spark(atlas):
    return atlas.session()


@pytest.fixture()
def df(spark):
    return spark.createDataFrame(
        [(1, "a1", "N", 100.0), (2, "a2", "S", 5.0), (3, "a1", "N", 7.0), (4, "a3", None, 1.0)],
        ["id", "agent", "region", "amt"],
    )


def test_import_shim_matches_pyspark_paths(atlas):
    from pyspark.errors import AnalysisException
    from pyspark.sql import DataFrame, Row, SparkSession, Window
    from pyspark.sql import functions as F
    from pyspark.sql.types import LongType, StringType, StructField, StructType
    from pyspark.sql.utils import AnalysisException as A2

    assert AnalysisException is A2
    assert SparkSession.builder.appName("x").getOrCreate() is atlas.session.__globals__["_session"]
    assert Row(a=1).a == 1 and callable(F.col) and Window is not None
    assert StructType([StructField("a", LongType()), StructField("b", StringType())]).fieldNames() == ["a", "b"]
    assert isinstance(SparkSession.builder.getOrCreate(), SparkSession)
    assert DataFrame is not None


def test_unaliased_aggregate_names_follow_spark(df):
    from pyspark.sql import functions as F

    cols = df.groupBy("agent").agg(F.sum("amt"), F.avg("amt"), F.count("*"), F.countDistinct("region")).columns
    # known difference: Spark prints `count(DISTINCT region)`, sqlframe normalises the keyword to lower case
    assert [c.lower() for c in cols] == ["agent", "sum(amt)", "avg(amt)", "count(1)", "count(distinct region)"]
    assert df.groupBy("agent").agg(F.sum("amt").alias("Total")).columns == ["agent", "Total"]  # aliases keep their case
    assert df.groupBy("agent").count().columns == ["agent", "count"]


def test_analysis_exception_is_raised_when_the_step_is_written_not_when_it_runs(atlas, df):
    from pyspark.errors import AnalysisException
    from pyspark.sql import functions as F

    with pytest.raises(AnalysisException, match=r"UNRESOLVED_COLUMN.*`amnt`.*`amt`"):
        df.select("amnt")  # no action: Spark analyses eagerly
    with pytest.raises(AnalysisException, match="UNRESOLVED_COLUMN"):
        df.filter(F.col("nope") > 1)
    with pytest.raises(AnalysisException, match="TABLE_OR_VIEW_NOT_FOUND"):
        df.sparkSession.sql("select * from nowhere") if hasattr(df, "sparkSession") else atlas.session().sql("select * from nowhere")


def test_parse_error_is_parse_exception(spark):
    from pyspark.errors import ParseException

    with pytest.raises(ParseException, match="PARSE_SYNTAX_ERROR"):
        spark.sql("selec 1")


def test_udf_with_null_and_decorator(spark):
    from pyspark.sql import functions as F
    from pyspark.sql.types import IntegerType

    data = spark.createDataFrame([("ab",), (None,), ("abcd",)], "s string")
    length = F.udf(lambda s: None if s is None else len(s), IntegerType())
    assert [r[0] for r in data.select(length("s").alias("n")).orderBy("n").collect()] == [None, 2, 4]

    @F.udf("string")
    def shout(s):
        return s.upper() + "!"

    assert data.where("s is not null").select(shout("s").alias("x")).orderBy("x").collect()[0].x == "AB!"


def test_broadcast_changes_the_simulated_plan_not_the_result(capsys, df, spark):
    other = spark.createDataFrame([("a1", "Dana")], ["agent", "name"])
    plain = df.join(other, "agent")
    hinted = df.join(__import__("pyspark.sql.functions", fromlist=["x"]).broadcast(other), "agent")
    assert sorted(plain.collect()) == sorted(hinted.collect())
    plain.explain()
    hinted.explain()
    out = capsys.readouterr().out
    assert out.count("== Physical Plan ==") == 2
    plan_plain, plan_hinted = out.split("== Physical Plan ==")[1:]
    assert "SortMergeJoin" in plan_plain and "BroadcastHashJoin" not in plan_plain and "Exchange hashpartitioning" in plan_plain
    assert "BroadcastHashJoin" in plan_hinted and "BroadcastExchange" in plan_hinted and "SortMergeJoin" not in plan_hinted
    assert "simulated" in out


@pytest.mark.parametrize("how", ["full", "outer", "right"])
def test_using_join_key_survives_the_next_step(atlas, spark, how):
    from pyspark.sql import functions as F

    a = spark.createDataFrame([("a", 1), ("b", 2)], "id string, n int")
    b = spark.createDataFrame([("c", 9), ("a", 5)], "id string, m int")
    joined = a.join(b, "id", how)
    assert "c" in [r.id for r in joined.select("id", "m").collect()]
    assert [tuple(r) for r in joined.filter(F.col("id") == "c").collect()] == [("c", None, 9)]
    assert None not in [r.id for r in joined.withColumn("x", F.lit(1)).orderBy("id").collect()]


def test_explode_outer_over_an_expression(atlas, spark):
    from pyspark.sql import functions as F

    tags = spark.createDataFrame([(1, "a,b"), (2, None)], "id int, tags string")
    rows = tags.select("id", F.explode_outer(F.split("tags", ",")).alias("t")).collect()
    assert [(r.id, r.t) for r in rows] == [(1, "a"), (1, "b"), (2, None)]


def test_fillna_after_lowercase_pivot_does_not_duplicate_columns(atlas, spark):
    from pyspark.sql import functions as F

    sales = spark.createDataFrame([(1, "new", 10), (2, "renewal", 5)], "id int, kind string, amt int")
    wide = sales.groupBy("id").pivot("kind", ["new", "renewal"]).agg(F.sum("amt")).fillna(0)
    assert wide.columns == ["id", "new", "renewal"]
    assert sorted(tuple(r) for r in wide.collect()) == [(1, 10, 0), (2, 0, 5)]


def test_pivot_columns_keep_their_spelling(atlas, spark):
    from pyspark.sql import functions as F

    sales = spark.createDataFrame([(1, "New Business", 10), (1, "Renewal", 20), (2, "Renewal", 5)], "id int, kind string, amt int")
    wide = sales.groupBy("id").pivot("kind", ["New Business", "Renewal"]).agg(F.sum("amt")).fillna(0)
    renamed = wide.withColumnRenamed("New Business", "nb").withColumnRenamed("Renewal", "rn")
    assert renamed.columns == ["id", "nb", "rn"]
    assert [tuple(r) for r in renamed.orderBy("id").collect()] == [(1, 10, 20), (2, 0, 5)]


def test_column_names_are_matched_without_case(atlas, spark):
    from pyspark.sql import functions as F

    frame = spark.createDataFrame([(1, 7)], ["id", "Total"])
    assert frame.withColumn("total", F.lit(5)).columns == ["id", "total"]
    assert frame.withColumnRenamed("TOTAL", "t").columns == ["id", "t"]
    assert frame.withColumnRenamed("missing", "x").columns == ["id", "Total"]


def test_explain_shapes(capsys, df):
    from pyspark.sql import functions as F

    df.groupBy("agent").agg(F.sum("amt").alias("s")).orderBy("s").explain()
    text = capsys.readouterr().out
    for part in ("HashAggregate", "partial_sum", "Exchange hashpartitioning", "Sort [", "Scan ExistingRDD"):
        assert part in text
    assert text.index("Sort") < text.index("HashAggregate") < text.index("Scan")


def test_show_is_spark_formatted(capsys, df):
    df.show(2)
    assert capsys.readouterr().out == (
        "+---+-----+------+-----+\n"
        "| id|agent|region|  amt|\n"
        "+---+-----+------+-----+\n"
        "|  1|   a1|     N|100.0|\n"
        "|  2|   a2|     S|  5.0|\n"
        "+---+-----+------+-----+\n"
        "only showing top 2 rows\n"
    )
    df.where("id = 4").show(truncate=False)
    assert "|4  |a3   |null  |1.0|" in capsys.readouterr().out


def test_print_schema_and_dtypes(capsys, df):
    df.printSchema()
    assert capsys.readouterr().out == (
        "root\n |-- id: long (nullable = true)\n |-- agent: string (nullable = true)\n"
        " |-- region: string (nullable = true)\n |-- amt: double (nullable = true)\n"
    )
    assert df.dtypes == [("id", "bigint"), ("agent", "string"), ("region", "string"), ("amt", "double")]


def test_write_partition_by_then_read_back(tmp_path, df, spark):
    out = str(tmp_path / "silver")
    df.write.mode("overwrite").partitionBy("region").parquet(out)
    entries = sorted(os.listdir(out))
    assert entries == ["_SUCCESS", "region=N", "region=S", "region=__HIVE_DEFAULT_PARTITION__"]
    files = os.listdir(os.path.join(out, "region=N"))
    assert len(files) == 1 and files[0].startswith("part-00000-") and files[0].endswith(".snappy.parquet")
    back = spark.read.parquet(out)
    assert sorted(back.columns) == ["agent", "amt", "id", "region"]  # partition column comes back from the folder name
    assert back.filter("region is null").count() == 1
    assert back.groupBy("region").count().count() == 3


def test_write_modes(tmp_path, df):
    from pyspark.errors import AnalysisException

    out = str(tmp_path / "o")
    df.write.csv(out, header=True)
    with pytest.raises(AnalysisException, match="PATH_ALREADY_EXISTS"):
        df.write.csv(out, header=True)
    df.write.mode("ignore").csv(out, header=True)
    df.write.mode("append").option("header", True).csv(out)
    assert len([f for f in os.listdir(out) if f.endswith(".csv")]) == 2
    df.write.mode("overwrite").option("header", True).csv(out)
    assert len([f for f in os.listdir(out) if f.endswith(".csv")]) == 1


def test_csv_defaults_like_spark(tmp_path, spark):
    path = tmp_path / "a.csv"
    path.write_text("id,amt\n1,2.5\n2,3\n", encoding="utf-8")
    raw = spark.read.csv(str(path), header=True)
    assert [f.dataType.simpleString() for f in raw.schema.fields] == ["string", "string"]  # no inferSchema: all strings
    typed = spark.read.csv(str(path), header=True, inferSchema=True)
    assert [f.dataType.simpleString() for f in typed.schema.fields] == ["bigint", "double"]
    schema = spark.read.schema("id int, amt double").csv(str(path), header=True)
    assert schema.collect()[1].amt == 3.0


def test_unsupported_features_say_so(df):
    from pyspark.errors import PySparkNotImplementedError
    from pyspark.sql import functions as F

    for call in (lambda: df.rdd, lambda: F.pandas_udf(lambda s: s), lambda: df.mapInPandas(lambda it: it, "id long")):
        with pytest.raises(PySparkNotImplementedError, match="NOT_SUPPORTED_IN_SIMULATION"):
            call()


def test_misc_api_surface(df, spark):
    from pyspark.sql import functions as F

    assert df.selectExpr("id * 2 as d").orderBy("d").first().d == 2
    assert [r.id for r in df.take(2)] == [r.id for r in df.limit(2).collect()]
    assert df.tail(1)[0].id == df.orderBy("id").collect()[-1].id
    assert df.subtract(df.where("id = 1")).count() == 3
    assert df.intersect(df.where("id = 1")).count() == 1
    assert df.repartition(8).coalesce(1).cache().count() == 4
    assert df.describe("amt").collect()[0].asDict()["amt"] == "4"
    rolled = df.rollup("agent").agg(F.sum("amt").alias("s")).orderBy("agent")
    assert rolled.count() == 4 and rolled.collect()[0].agent is None
    ex = spark.createDataFrame([(1, ["x", "y"]), (2, [])], "id int, xs array<string>")
    assert ex.select("id", F.explode_outer("xs")).count() == 3
    assert df.groupBy("agent").pivot("region").sum("amt").count() == 3


def test_reset_gives_a_clean_session(atlas):
    s1 = atlas.session()
    s1.createDataFrame([(1,)], ["a"]).createOrReplaceTempView("t")
    assert s1.sql("select * from t").count() == 1
    s2 = atlas.session()
    assert s2 is not s1
    with pytest.raises(Exception, match="TABLE_OR_VIEW_NOT_FOUND"):
        s2.sql("select * from t")


def test_fillna_only_touches_matching_types(spark):
    d = spark.createDataFrame([("a", None, 1.5), (None, 3, None)], "s string, i int, d double")
    assert [tuple(r) for r in d.fillna(0).orderBy("i").collect()] == [("a", 0, 1.5), (None, 3, 0.0)]
    assert [tuple(r) for r in d.na.fill("x").orderBy("i").collect()] == [("a", None, 1.5), ("x", 3, None)]
    assert d.na.fill({"s": "q", "d": 9.5}).filter("s = 'q'").collect()[0]["d"] == 9.5


def test_sum_of_ints_is_bigint_not_hugeint(df, spark):
    from pyspark.sql import functions as F

    out = df.groupBy("agent").agg(F.sum("id").alias("Total"))
    assert out.columns == ["agent", "Total"]  # alias keeps its case
    assert dict(out.dtypes)["Total"] == "bigint"
    assert sorted(r["Total"] for r in out.collect()) == [2, 4, 4]


def test_missing_table_is_an_analysis_exception(spark):
    from pyspark.errors import AnalysisException

    with pytest.raises(AnalysisException, match="TABLE_OR_VIEW_NOT_FOUND"):
        spark.table("no_such_table")
    with pytest.raises(AnalysisException, match="TABLE_OR_VIEW_NOT_FOUND"):
        spark.sql("select * from no_such_table")


# ---- results that differed from PySpark 3.5.0 (each expected value was read off the real engine) ----


def test_subtract_removes_every_copy_of_a_row(atlas, spark):
    a = spark.createDataFrame([(1,), (1,), (2,), (2,)], "x int")
    b = spark.createDataFrame([(1,)], "x int")
    assert [r.x for r in a.subtract(b).collect()] == [2]


def test_cast_to_an_integer_truncates(atlas, spark):
    from pyspark.sql import functions as F

    df = spark.createDataFrame([(2.7, "12"), (-2.7, "7"), (None, None)], "d double, s string")
    rows = df.select(F.col("d").cast("int").alias("i"), F.col("d").cast("long").alias("l"), F.col("s").cast("int").alias("s")).collect()
    assert [tuple(r) for r in rows] == [(2, 2, 12), (-2, -2, 7), (None, None, None)]


def test_collect_list_and_set_skip_nulls(atlas, spark):
    from pyspark.sql import Window
    from pyspark.sql import functions as F

    df = spark.createDataFrame([("k", None), ("k", 1), ("k", 3), ("k", 3), ("e", None)], "k string, x int")
    rows = df.groupBy("k").agg(F.sort_array(F.collect_list("x")).alias("l"), F.sort_array(F.collect_set("x")).alias("s"), F.size(F.collect_list("x")).alias("n")).orderBy("k").collect()
    assert [tuple(r) for r in rows] == [("e", [], [], 0), ("k", [1, 3, 3], [1, 3], 3)]
    over = df.filter("k = 'k'").withColumn("l", F.size(F.collect_list("x").over(Window.partitionBy("k")))).collect()
    assert {r.l for r in over} == {3}


def test_window_order_puts_nulls_first(atlas, spark):
    from pyspark.sql import Window
    from pyspark.sql import functions as F

    df = spark.createDataFrame([(None,), (1,), (3,)], "x int")
    asc, desc = Window.orderBy("x"), Window.orderBy(F.col("x").desc())
    rows = df.select("x", F.row_number().over(asc).alias("a"), F.rank().over(desc).alias("d")).collect()
    assert {r.x: (r.a, r.d) for r in rows} == {None: (1, 3), 1: (2, 2), 3: (3, 1)}


def test_last_ignorenulls_over_a_window_fills_forward(atlas, spark):
    from pyspark.sql import Window
    from pyspark.sql import functions as F

    df = spark.createDataFrame([(1, 5), (2, None), (3, 7), (4, None)], "i int, x int")
    w = Window.orderBy("i").rowsBetween(Window.unboundedPreceding, Window.currentRow)
    rows = df.withColumn("f", F.last("x", ignorenulls=True).over(w)).withColumn("g", F.first("x", True).over(w)).orderBy("i").collect()
    assert [(r.f, r.g) for r in rows] == [(5, 5), (5, 5), (7, 5), (7, 5)]
    assert df.agg(F.last("x", ignorenulls=True).alias("v")).collect()[0].v == 7


def test_division_by_zero_is_null(atlas, spark):
    from pyspark.sql import functions as F

    df = spark.createDataFrame([(1.0, 0.0), (6.0, 3.0)], "a double, b double")
    assert [r.q for r in df.select((F.col("a") / F.col("b")).alias("q")).collect()] == [None, 2.0]


def test_trunc_accepts_the_spark_formats(atlas, spark):
    import datetime

    from pyspark.sql import functions as F

    df = spark.createDataFrame([("2026-05-17",)], "d string").withColumn("d", F.to_date("d"))
    row = df.select(F.trunc("d", "MM").alias("m"), F.trunc("d", "year").alias("y"), F.trunc("d", "Q").alias("q")).collect()[0]
    assert tuple(row) == (datetime.date(2026, 5, 1), datetime.date(2026, 1, 1), datetime.date(2026, 4, 1))


def test_explode_names_its_column_col(atlas, spark):
    from pyspark.sql import functions as F

    df = spark.createDataFrame([(1, [2, 3])], "i int, a array<int>")
    assert df.select("i", F.explode("a")).columns == ["i", "col"]
    assert df.select(F.explode("a").alias("v")).columns == ["v"]


def test_save_as_table_error_mode_refuses_to_replace(atlas, spark):
    from pyspark.sql.utils import AnalysisException

    df = spark.createDataFrame([(1,)], "x int")
    df.write.mode("overwrite").saveAsTable("e2e_t")
    with pytest.raises(AnalysisException):
        df.write.saveAsTable("e2e_t", mode="error")
