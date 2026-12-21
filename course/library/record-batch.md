## מה זה

Record batch הוא טבלה קטנה ורציפה: כל עמודה היא מערך אחד, לא `ChunkedArray`. טבלה היא בעצם רשימה של record batches עם אותה סכמה. קורא Parquet מחזיר batches, ורשת (או IPC) מעבירה אותם אחד אחרי השני, כך שלא צריך להחזיק את כל הנתונים בזיכרון.

## מתי משתמשים

כשמעבדים זרם או קובץ גדול בחלקים (`iter_batches`), כשמעבירים נתונים בין תהליכים, וכשרוצים לעבד כל batch ואז לזרוק אותו.

## דוגמה

```python
# illustrative example
import pyarrow as pa
import pyarrow.compute as pc

batches = [pa.RecordBatch.from_pydict({"net": [1.0, 2.0]}), pa.RecordBatch.from_pydict({"net": [3.0]})]
total = sum(pc.sum(b.column("net")).as_py() for b in batches)
table = pa.Table.from_batches(batches)
print(total, table.num_rows, table.column("net").num_chunks)
```

## חלופות

טבלה שלמה בזיכרון (`pa.Table`), `chunksize` ב-pandas, ו-generators של פייתון.

## עלות ומורכבות

גודל batch הוא איזון: קטן מדי מוסיף תקורה, גדול מדי גוזל זיכרון. עיבוד ב-batches דורש לוגיקה שאפשר לחשב בחלקים (סכום, ספירה), ולא תמיד אפשרי (חציון מדויק).

## איפה זה בפרויקט

אין שימוש בפרויקט. הנושא נלמד בשיעור m37-l5.
