## מה זה

delta-rs פותחת טבלת Delta (תיקייה עם קבצי Parquet ולוג טרנזקציות `_delta_log`) ומאפשרת קריאה (`DeltaTable(path)`), מסע בזמן (`version=`), כתיבה (`write_deltalake`) ופעולות כמו `merge`, `delete`, `optimize` ו-`vacuum`. הפרוטוקול זהה, ולכן Spark יכול לקרוא טבלה ש-delta-rs כתבה, ולהפך, בכפוף לתכונות שכל צד תומך בהן.

## מתי משתמשים

בכלי עזר, בדיקות, שירותים קטנים וסקריפטים שצריכים לקרוא או לכתוב טבלת Delta בלי להפעיל Spark. לא מתאים לעיבוד מבוזר גדול.

## דוגמה

```python
# illustrative example
# not runnable in the browser: there is no WebAssembly wheel for deltalake
import pyarrow as pa
from deltalake import DeltaTable, write_deltalake

write_deltalake("/tmp/payments", pa.table({"payment_id": ["P01"], "net": [1200.0]}))
write_deltalake("/tmp/payments", pa.table({"payment_id": ["P02"], "net": [650.0]}), mode="append")
print(DeltaTable("/tmp/payments").version())          # 1
print(DeltaTable("/tmp/payments", version=0).to_pyarrow_table(engine="datafusion").num_rows)  # 1
```

## חלופות

Spark עם חבילת Delta (המימוש המקורי, JVM), Databricks, ו-DuckDB עם התוסף `delta` לקריאה.

## עלות ומורכבות

אין מקבילות של אשכול, ותמיכה בתכונות חדשות של הפרוטוקול מגיעה בפיגור (בודקים את גרסאות reader ו-writer של הטבלה). ה-API השתנה בין גרסאות, ולכן מקבעים גרסה. אין גרסת דפדפן.

## איפה זה בפרויקט

הפרויקט כותב ל-Delta עם Spark, בפונקציות כמו `upsert_delta` בקובץ `src/commissions_pipeline/utils/delta_helpers.py`. הוא אינו משתמש ב-delta-rs. הנושא נלמד בשיעור m37-l7.
