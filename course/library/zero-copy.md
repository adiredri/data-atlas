## מה זה

Zero-copy פירושו שכלי B משתמש במאגר הזיכרון של כלי A. Arrow נועדה לזה: Polars, DuckDB ו-pandas מייבאים ומייצאים טבלאות Arrow בלי להעתיק עמודות מספריות. זה אפשרי רק כשהפריסה זהה: `int64` בלי null עובר, בוליאני (ביטים) או טקסט (היסטים) צריכים המרה.

## מתי משתמשים

בהעברה של נתונים בין ספריות באותו תהליך, וכשהזיכרון הוא החסם. חשוב לדעת מתי זה נשבר, כי זה מסביר זמן ריצה פתאומי של העתקה גדולה.

## דוגמה

```python
# illustrative example
import pyarrow as pa

ok = pa.array([1, 2, 3], type=pa.int64())
print(ok.to_numpy(zero_copy_only=True))            # works, shares memory
with_null = pa.array([1, None, 3], type=pa.int64())
try:
    with_null.to_numpy(zero_copy_only=True)
except pa.ArrowInvalid as e:
    print("needs a copy:", e)
```

## חלופות

סידור (serialization) לפורמט ביניים כמו CSV או JSON (העתקה והמרה), והעתקה מפורשת (`copy`).

## עלות ומורכבות

יתרון: מהירות וחיסכון בזיכרון. סיכון: מי שמשנה את המאגר המשותף משנה לאחרים, ולכן רוב הממשקים מחזירים תצוגה לקריאה בלבד.

## איפה זה בפרויקט

אין שימוש בפרויקט. הנושא נלמד בשיעור m37-l5.
