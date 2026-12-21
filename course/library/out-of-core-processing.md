## מה זה

בעיבוד רגיל כל הנתונים בזיכרון. בעיבוד מחוץ לזיכרון (out-of-core) המנוע קורא חלק, מעבד אותו ומוסיף לתוצאה. כשצבירה או מיון דורשים יותר זיכרון ממה שיש, תוצאות ביניים נכתבות לדיסק (spill) ונקראות חזרה. DuckDB עושה זאת כברירת מחדל, ו-Polars עם המנוע ה-streaming. Spark עושה זאת מזמן.

## מתי משתמשים

כשהנתונים גדולים מהזיכרון אבל נכנסים לדיסק של מכונה אחת. זה נותן נתיב ביניים לפני אשכול.

## דוגמה

```python
# illustrative example
import duckdb

con = duckdb.connect()
con.execute("SET memory_limit='2GB'")
con.execute("SET temp_directory='/tmp/duck_spill'")
con.sql("SELECT agent_id, count(*) FROM read_parquet('big/*.parquet') GROUP BY agent_id").show()
```

## חלופות

הגדלת הזיכרון של המכונה, דגימה, או מעבר לאשכול. גם `chunksize` ב-pandas, שהוא עיבוד בחלקים אבל ידני.

## עלות ומורכבות

הגלישה לדיסק איטית מזיכרון, וצורכת מקום זמני בדיסק. התקרה היא הדיסק והזמן. כשזמן התגובה חשוב, מגדילים זיכרון או חותכים נתונים.

## איפה זה בפרויקט

בצינור עצמו Spark גולש לדיסק לבד כשמיון או shuffle לא נכנסים לזיכרון. הסשן המקומי ב-`get_spark` בקובץ `src/commissions_pipeline/utils/spark_session.py` מוגדר עם `local[*]` ו-`spark.driver.memory` של 2g. הנושא נלמד בשיעור m37-l3.
