## מה זה

GROUP BY מקבץ שורות לפי ערך של עמודה אחת או יותר, ומחשב פונקציית צבירה (סכום, ספירה, ממוצע) לכל קבוצה. התוצאה היא שורה אחת לכל קבוצה.

## מתי משתמשים

בכל דוח שמסכם: לפי סוכן, חודש או מוצר.

## דוגמה

```sql
-- illustrative example
SELECT pay_period, COUNT(DISTINCT agent_id) AS agents, SUM(net_commission) AS total
FROM gold.agent_commission_summary
GROUP BY pay_period
ORDER BY pay_period;
```

## חלופות

פונקציית חלון (window) כשרוצים לשמור את השורות המקוריות לצד הצבירה.

## עלות ומורכבות

בקבוצה עם מפתח מעוות (key skew), צומת אחד מקבל את רוב העבודה. כדאי לבדוק את התפלגות המפתחות לפני צבירה גדולה.

## איפה זה בפרויקט

Gold כולו נבנה בצבירות: `aggregations/agent_commission_summary.py` מקבץ לפי סוכן ותקופה, ו-`monitoring/health.py` מקבץ את יומן האיכות לפי שם טבלה.
