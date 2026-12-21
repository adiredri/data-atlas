## מה זה

המנוע ה-streaming של Polars מפרק את השאילתה לצינור שמעביר קבוצות שורות (batches) בין שלבים, ולא טוען את כל העמודה לזיכרון. הוא מופעל ב-`lf.collect(engine="streaming")` או כשכותבים ישירות לקובץ עם `lf.sink_parquet(...)`. פעולות שעדיין אין להן מימוש streaming חוזרות בשקט למנוע הרגיל.

## מתי משתמשים

כשהנתונים גדולים מהזיכרון הפנוי והעיבוד הוא סינון, צבירה, join או כתיבה לקובץ. לא מתאים כשצריך את כל התוצאה בזיכרון כדי להמשיך לחשוב עליה.

## דוגמה

```python
# illustrative example
import polars as pl

lf = pl.scan_csv("raw/payments_*.csv").filter(pl.col("payment_status") == "Paid")
lf.sink_parquet("gold/paid_payments.parquet")           # never holds all rows in memory
top = lf.group_by("agent_id").agg(pl.len()).collect(engine="streaming")
```

## חלופות

DuckDB (גולש לדיסק לפי `memory_limit`), Dask או Spark (חלוקה בין מכונות), ועיבוד ידני בחתיכות עם `pandas.read_csv(chunksize=...)`.

## עלות ומורכבות

לא כל פעולה מקבלת streaming, והמנוע החדש עדיין מתפתח: בודקים ב-`explain()` מה רץ בו. בדפדפן אין מקביליות, ולכן אין בו יתרון ביצועים.

## איפה זה בפרויקט

אין שימוש בפרויקט. הנושא נלמד בשיעור m37-l3, והוא מקביל לעיבוד בחלקים שמבצע Spark כברירת מחדל.
