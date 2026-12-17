## מה זה

פונקציית חלון (window function) מחשבת ערך לכל שורה בהסתמך על קבוצת שורות קשורות, בלי לקפל אותן לשורה אחת כמו GROUP BY. למשל דירוג, סכום מצטבר או הערך הקודם.

## מתי משתמשים

לדירוג, להסרת כפילויות (בחירת השורה האחרונה לכל מפתח), לסכום מצטבר ולהשוואה לתקופה קודמת.

## דוגמה

```sql
-- illustrative example
SELECT agent_id, pay_period, net_commission,
       SUM(net_commission) OVER (PARTITION BY agent_id ORDER BY pay_period) AS running_total
FROM gold.agent_commission_summary;
```

## חלופות

Self-join לשורה הקודמת, או שאילתה מקוננת. שתיהן עובדות אבל ארוכות ופחות יעילות.

## עלות ומורכבות

חלון גדול על נתונים לא מחולקים מחייב ערבוב נתונים (shuffle) מכל הצמתים. מומלץ תמיד להגדיר PARTITION BY מתאים.

## איפה זה בפרויקט

`transformations/_incremental.py` משתמש ב-`Window.partitionBy(*primary_key).orderBy(...)` כדי להשאיר שורה אחת לכל מפתח. `fact_premium_collections.py` ו-`dim_agent_crm.py` משתמשים ב-`row_number()` להסרת כפילויות.
