## מה זה

טעינה מצטברת (incremental load) מעבדת רק נתונים חדשים או שהשתנו מאז הריצה האחרונה, במקום את כל הנתונים. מסמנים נקודת התקדמות (watermark) ומשתמשים בה בכל ריצה.

## מתי משתמשים

כשהנתונים גדלים והטעינה המלאה איטית או יקרה, או כשצריך להישאר סינכרוני עם המקור.

## דוגמה

```python
# illustrative example
last = target.agg(F.max('_bronze_ingested_at')).first()[0]
new = bronze.filter(F.col('_ingested_at') > last)
```

## חלופות

טעינה מלאה (full load) פשוטה ובטוחה, ו-CDC שולח רק שינויים מהמקור.

## עלות ומורכבות

צריך לטפל בנתונים שמגיעים באיחור ובמחיקות, ולשמור את הריצה אידמפוטנטית: הרצה כפולה לא משנה את התוצאה.

## איפה זה בפרויקט

`transformations/_incremental.py` מממש טעינה מצטברת ב-Silver עם סימן מים ו-MERGE לפי מפתח. ADR 0006 (`docs/adr/0006-incremental-ingestion-and-idempotency.md`) מתעד את ההחלטה, ו-`--full-refresh` מריץ מחדש הכל.
