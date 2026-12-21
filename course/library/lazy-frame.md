## מה זה

LazyFrame הוא DataFrame שלא רץ. כל פעולה (`filter`, `group_by`, `join`) מוסיפה צעד לתוכנית. `scan_parquet` ו-`scan_csv` יוצרים LazyFrame בלי לקרוא את הקובץ. רק `collect()` מריץ את התוכנית, ו-`explain()` מראה אותה. לפני ההרצה, המנוע מקדים סינון, קורא רק עמודות נדרשות, ומאחד ביטויים חוזרים.

## מתי משתמשים

תמיד כשקוראים קבצים (`scan_*` במקום `read_*`), בצינורות עם כמה שלבים, וכשצריך נתונים גדולים מהזיכרון (עם `collect(engine="streaming")` או `sink_parquet`). מצב eager נשאר טוב לחקירה אינטראקטיבית של כמה שורות.

## דוגמה

```python
# illustrative example
import polars as pl

lf = (
    pl.scan_parquet("silver/fact_commission_transactions/*.parquet")
    .filter(pl.col("pay_period") == "2026-03")
    .group_by("agent_id")
    .agg(pl.col("commission_amount").sum())
)
print(lf.explain())      # the plan, nothing was read yet
df = lf.collect()        # now it runs
```

## חלופות

`DataFrame` רגיל (eager), `pandas` (eager), או Spark DataFrame (עצל, אבל מבוזר).

## עלות ומורכבות

יתרון: פחות קריאה ופחות זיכרון. מחיר: שגיאות מתגלות ב-`collect` ולא בשורה שגרמה להן, וצריך להבין מה הופך ל-eager (פעולות שדורשות את הערכים, כמו `to_list`).

## איפה זה בפרויקט

הפרויקט אינו משתמש ב-Polars. העיקרון זהה לעצלנות של Spark: `transform` בקובץ `src/commissions_pipeline/aggregations/agent_leaderboard.py` בונה תוכנית, והיא רצה רק בכתיבה (`write_delta`). שימו לב שהקריאה ל-`collect()` על `max_period` באמצע `transform` מפעילה חישוב מיידי, וזה בדיוק הסוג של אקשן סמוי שהשיעור m37-l3 מלמד לזהות.
