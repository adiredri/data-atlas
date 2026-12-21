## מה זה

PyArrow היא הממשק של פייתון ל-Arrow. היא נותנת `pa.table`, `pa.array`, `pa.schema` וטיפוסים מדויקים (decimal, timestamp עם אזור זמן, רשימות, structs), הפונקציות `pyarrow.compute`, וקורא וכותב של Parquet בשם `pyarrow.parquet`. היא גם הלשון המשותפת: pandas, Polars ו-DuckDB מייבאים ומייצאים אליה.

## מתי משתמשים

כשצריך סכמה מדויקת (למשל `decimal128(12, 2)` לכסף), להעביר נתונים בין כלים בלי העתקה, לקרוא Parquet בחלקים, או לכתוב קובץ עם סכמה מפורשת.

## דוגמה

```python
# illustrative example
import pyarrow as pa
import decimal

t = pa.table({
    "agent_id": ["A01", "A02"],
    "net": pa.array([decimal.Decimal("1200.50"), decimal.Decimal("99.99")], type=pa.decimal128(12, 2)),
})
print(t.schema)
```

## חלופות

pandas (טיפוסים חלשים יותר), Polars (מנוע שלם, שמשתמש ב-Arrow מבפנים), NumPy (מערכים נומריים בלבד).

## עלות ומורכבות

לא מנוע שאילתות שלם: הצבירה והסינון מוגבלים. גודל ההתקנה סביב 18 מגה בדפדפן. הגרסאות מתעדכנות מהר, ויש לוודא שהכלים שמחליפים נתונים תואמים.

## איפה זה בפרויקט

הפרויקט אינו משתמש ישירות ב-PyArrow. הסכמות שלו מוגדרות כחוזי נתונים ב-`src/commissions_pipeline/contracts/payments.yaml`, ובשיעור m37-l4 רואים איך חוזה כזה הופך לסכמת Arrow.
