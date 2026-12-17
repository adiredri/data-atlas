## מה זה

עמלה (commission) היא תשלום לסוכן או למתווך על מכירת פוליסה, בדרך כלל אחוז מהפרמיה. יש עמלת מכירה חדשה, עמלת חידוש ועמלת על (override) למנהל.

## מתי משתמשים

בחישוב שכר לסוכנים ובמעקב אחרי עלות הרכישה של לקוח.

## דוגמה

```sql
-- illustrative example
SELECT agent_id, SUM(commission_amount) AS gross
FROM silver.fact_commission_transactions
GROUP BY agent_id;
```

## חלופות

שכר קבוע, בונוס לפי יעד, או מודל מעורב. בחירה בין אלה היא החלטה עסקית שמשפיעה על ההתנהגות.

## עלות ומורכבות

עמלה מייצרת תמריץ שלפעמים מזיק: מכירה של פוליסות שמתבטלות. לכן יש החזר עמלה (chargeback) כשמבטלים מוקדם.

## איפה זה בפרויקט

זו הליבה של הפרויקט. `contracts/commission_transactions.yaml` מגדיר עסקאות (New Business, Renewal, Override), `transformations/fact_commission_transactions.py` בונה אותן, ו-`aggregations/agent_commission_summary.py` מחשב עמלה נטו לסוכן לתקופה.
