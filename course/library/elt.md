## מה זה

ELT (Extract, Load, Transform) טוענת נתונים גולמיים ליעד קודם, ורק אז משנה אותם בתוכו. היעד, מחסן או Lakehouse, מבצע את החישוב.

## מתי משתמשים

בענן, כשיש כוח חישוב זול ורוצים לשמור את הגולמי לשחזור.

## דוגמה

```sql
-- illustrative example
INSERT INTO silver.fact_payments
SELECT CAST(amount AS DOUBLE), CAST(paid_at AS TIMESTAMP), policy_id
FROM bronze.payments;
```

## חלופות

ETL כשצריך לשנות או להסתיר נתונים לפני הכניסה ליעד.

## עלות ומורכבות

נתונים רגישים נכנסים ליעד לפני ניקוי, ולכן ההרשאות ב-Bronze קפדניות. הכוח הגדול הוא היכולת לשחזר.

## איפה זה בפרויקט

זה סגנון הפרויקט כולו: `ingestion/` טוען, ו-`transformations/` ו-`aggregations/` משנים בתוך Databricks. ההחלטה מתועדת ב-ADR 0001.
