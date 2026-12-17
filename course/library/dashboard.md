## מה זה

דשבורד (dashboard) הוא מסך שמרכז כמה מדדים וגרפים במקום אחד כדי לקבל תמונה מהירה של מצב. הוא מציג, ולא מנתח לעומק.

## מתי משתמשים

לניטור שוטף ולהחלטות יומיות. כל דשבורד צריך מטרה, קהל ומדד מרכזי.

## דוגמה

```sql
-- illustrative example
SELECT pay_period, SUM(net_commission) AS net
FROM commissions_serving.gold_agent_commission_summary
GROUP BY pay_period ORDER BY pay_period;
```

## חלופות

דוח סטטי (PDF) או הגשה לפי דרישה. דשבורד מתאים כשמסתכלים עליו שוב ושוב.

## עלות ומורכבות

דשבורד עמוס לא נקרא. כל מספר צריך הגדרה מתועדת ורענון ידוע.

## איפה זה בפרויקט

`sql/dashboard/01_payroll_overview.sql` עד `05_daily_operations.sql` הן השאילתות מאחורי הדשבורד של הפרויקט. ההוראות להקמת הדשבורד ב-Databricks נמצאות ב-`docs/setup_databricks_free_edition.md` (שלב 7).
