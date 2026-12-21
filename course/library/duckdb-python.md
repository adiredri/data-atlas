## מה זה

`duckdb.sql("...")` מריץ שאילתה על מסד בזיכרון ומחזיר relation. אפשר להזכיר בשאילתה שם של משתנה פייתון (DataFrame של pandas או Polars, או טבלת Arrow), ו-DuckDB קוראת אותו ישירות (replacement scan). `con = duckdb.connect(path)` נותן מסד שנשמר לקובץ, ו-`con.execute(sql, params)` מקבל פרמטרים. התוצאה אפשר לקבל כ-`fetchall()`, `df()`, `pl()` או `to_arrow_table()`.

## מתי משתמשים

כשנוח לכתוב SQL על נתונים שכבר בזיכרון או על קבצי Parquet ו-CSV, לצד DataFrame. מתאים לבדיקות, לניתוח אד-הוק ולצינורות קטנים.

## דוגמה

```python
# illustrative example
import duckdb
import pandas as pd

df = pd.DataFrame({"agent_id": ["A01", "A02", "A01"], "net": [10.0, 5.0, 2.5]})
print(duckdb.sql("SELECT agent_id, sum(net) AS net FROM df GROUP BY agent_id ORDER BY agent_id").fetchall())
```

## חלופות

SQLite (מסד שורות, OLTP), `pandas.read_sql`, Spark SQL (אשכול).

## עלות ומורכבות

המסד רץ בתוך התהליך, ולכן שגיאה גדולה יכולה להפיל אותו. אין שרת ולכן אין ריבוי כותבים. הגרסה בדפדפן (Pyodide) נתונה לגרסה ולא לכל התוספים.

## איפה זה בפרויקט

אין שימוש בפרויקט, אבל הקורס משתמש ב-DuckDB גם בזירת ה-SQL. הנושא נלמד בשיעור m37-l6.
