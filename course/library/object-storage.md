## מה זה

אחסון אובייקטים (object storage) מחזיק קבצים כאובייקטים עם מפתח בענן, בלי היררכיה אמיתית של תיקיות. הוא זול, כמעט אינסופי ועמיד. דוגמאות: S3, Azure Blob, ADLS, GCS.

## מתי משתמשים

בסיס לכל אגם נתונים ולכל Lakehouse בענן.

## דוגמה

```python
# illustrative example
path = 'abfss://bronze@account.dfs.core.windows.net/payments/'
df = spark.read.format('delta').load(path)
```

## חלופות

דיסק מקומי או מערכת קבצים רשתית. הם מהירים יותר לקבצים קטנים, אבל פחות סקלביליים.

## עלות ומורכבות

קבצים קטנים ורבים פוגעים בביצועים, ושינוי שם של קובץ הוא בפועל העתקה. כדאי לתכנן גודל קבצים.

## איפה זה בפרויקט

בפרויקט הנתונים נשמרים ב-volumes וב-Delta ב-Unity Catalog. התצורה המקבילה ב-Azure מוגדרת ב-`infra/terraform/main.tf` (חשבון ADLS Gen2 שמשמש את שכבות המדליון).
