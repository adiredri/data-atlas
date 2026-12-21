# Databricks notebook source
# Read-only tour of the project tables. Every cell reads; nothing is written.

# COMMAND ----------
from pyspark.sql import Window
from pyspark.sql import functions as F

CATALOG = "workspace"


def schema_of(layer: str) -> str:
    """Find the project schema of a layer. The dev target prefixes it with dev_<user>_."""
    names = [r.databaseName for r in spark.sql(f"SHOW SCHEMAS IN {CATALOG}").collect()]
    found = sorted(n for n in names if n.endswith(f"commissions_{layer}"))
    if not found:
        raise ValueError(f"no commissions_{layer} schema in catalog {CATALOG}")
    return f"{CATALOG}.{found[0]}"


silver = schema_of("silver")
gold = schema_of("gold")

# COMMAND ----------
# Task 1: window functions. The latest two pay periods of every agent.
summary = spark.table(f"{gold}.agent_commission_summary")
w = Window.partitionBy("agent_id").orderBy(F.col("pay_period").desc())
summary.withColumn("rn", F.row_number().over(w)).filter("rn <= 2").limit(20).show()

# COMMAND ----------
# Task 2: a data test. Is event_id unique in the collections fact?
collections = spark.table(f"{silver}.fact_premium_collections")
duplicates = collections.groupBy("event_id").count().filter("count > 1").count()
print("duplicate event_id rows:", duplicates)

# COMMAND ----------
# Task 3: read a plan, then open the query profile of the action below it.
joined = summary.join(F.broadcast(summary.select("agent_id").distinct()), "agent_id")
joined.explain(mode="formatted")
joined.groupBy("pay_period").count().show()

# COMMAND ----------
# Task 4: how is the table laid out? Read the history and the detail of the Delta table.
spark.sql(f"DESCRIBE DETAIL {gold}.agent_commission_summary").select(
    "partitionColumns", "numFiles", "sizeInBytes"
).show(truncate=False)
spark.sql(f"DESCRIBE HISTORY {gold}.agent_commission_summary").select(
    "version", "operation", "operationParameters"
).limit(5).show(truncate=False)
