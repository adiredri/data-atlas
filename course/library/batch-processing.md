## מה זה

עיבוד אצווה (batch processing) מעבד קבוצת נתונים גדולה בבת אחת, בזמן מתוזמן: כל לילה, כל שעה. הוא פשוט יחסית ויציב.

## מתי משתמשים

כשהדוחות לא צריכים להיות בזמן אמת, ורוצים עלות נמוכה ושחזור קל.

## דוגמה

```python
# illustrative example
# runs once a day, picks up everything new
bronze = read_new_bronze(spark, bronze_dir, 'payments', target, full_refresh)
```

## חלופות

עיבוד זרם (streaming) מעדכן באופן רציף כשכל אירוע מגיע. הוא מורכב יותר ויקר יותר לתפעול.

## עלות ומורכבות

עומס עולה בבת אחת בזמן הריצה, ואם משהו נכשל אפשר להריץ שוב. האיחור הטבעי הוא פרק הזמן בין ריצות.

## איפה זה בפרויקט

הצינור של הפרויקט הוא אצווה יומית: `source_systems_daily` ב-19:30 ו-`commissions_pipeline` ב-20:00, כפי שמוגדר ב-`resources/commissions_job.yml`. ADR 0013 מסביר את התזמון.
