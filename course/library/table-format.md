## מה זה

פורמט טבלה (table format) הוא שכבת מטא-נתונים מעל קבצי Parquet שמוסיפה לקובץ התנהגות של טבלה: עסקאות ACID, גרסאות, שינוי סכימה ומחיקה ועדכון. Delta Lake, Apache Iceberg ו-Apache Hudi הם הפורמטים העיקריים.

## מתי משתמשים

כשבונים Lakehouse: רוצים את המחיר של אגם עם התכונות של מסד נתונים.

## דוגמה

```python
# illustrative example
df.write.format('delta').mode('append').saveAsTable('silver.fact_payments')
spark.read.option('versionAsOf', 5).table('silver.fact_payments')
```

## חלופות

Parquet גולמי הוא פשוט אך אין בו ACID. כל פורמט טבלה שונה בתמיכה בכלים, ו-UniForm מנסה לגשר ביניהם.

## עלות ומורכבות

הבחירה נעילה אותך לאקוסיסטמה מסוימת. כדאי לבדוק איזה מנוע צריך לקרוא את הטבלאות.

## איפה זה בפרויקט

הפרויקט משתמש ב-Delta Lake בכל השכבות. `utils/delta_helpers.py` מכיל `upsert_delta` ו-`scd2_merge` שמבוססים על MERGE, ומסמך ההחלטה הוא ADR 0001.
