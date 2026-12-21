## מה זה

סכמת Arrow היא `pa.schema([...])` של `pa.field(שם, טיפוס, nullable=...)`. הטיפוסים עשירים: `int64`, `float64`, `string`, `large_string`, `decimal128(p, s)`, `date32`, `timestamp`, `dictionary`, `list_` ו-`struct`. הסכמה נשמרת בקובץ Parquet וחוזרת בקריאה, וזה מה שהופך אותה לחוזה בין כותב לקורא.

## מתי משתמשים

כשכותבים Parquet שכלים אחרים יקראו, כשמגדירים כסף כ-decimal, וכשרוצים לבדוק שנתונים נכנסים בטיפוס הנכון (`table.cast(schema)`) ולא מנחשים אותו.

## דוגמה

```python
# illustrative example
import pyarrow as pa

schema = pa.schema([
    pa.field("payment_id", pa.string(), nullable=False),
    pa.field("net_payment_amount", pa.decimal128(12, 2)),
    pa.field("payment_date", pa.date32()),
])
print(schema)
```

## חלופות

סכמת Spark (`StructType`), סכמת pandas (`dtypes`), וקובץ חוזה כמו YAML של data contract.

## עלות ומורכבות

המרה בין סכמות יכולה להפיל או לשבש (טקסט שאינו מספר, גלישת טווח), ולכן `cast` בטוח מעלה שגיאה. אי-התאמה בין סכמת Arrow לסכמת Spark היא מקור שכיח לבאגים.

## איפה זה בפרויקט

הפרויקט מגדיר חוזים ב-YAML, למשל `src/commissions_pipeline/contracts/payments.yaml`, שבו עמודות הכסף מוגדרות `double`. בשיעור m37-l4 רואים איך חוזה כזה מתורגם לסכמת Arrow, ולמה כסף עדיף כ-decimal.
