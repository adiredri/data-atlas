## מה זה

Gold היא השכבה העסקית: טבלאות מצטברות ומוכנות לצריכה, כמו סיכום עמלות לסוכן לתקופה או חשיפה להחזרי עמלה. היא נקראת מדוחות, דשבורדים ומודלים.

## מתי משתמשים

כשצרכן צריך תשובה לשאלה עסקית ולא נתוני גלם. כל טבלה כאן עונה על שאלה ברורה.

## דוגמה

```sql
-- illustrative example
SELECT agent_id, pay_period, net_commission
FROM gold.agent_commission_summary
WHERE pay_period = '2026-11';
```

## חלופות

הגשה ישירה מ-Silver כשהשאלה פשוטה. שכבת Gold שנבנית לפי דרישות משתנות מגדילה עלויות תחזוקה.

## עלות ומורכבות

שינוי הגדרה (למשל איך מחשבים רווח) משנה מספרים בדוחות קיימים. כדאי לתעד ולגרסן.

## איפה זה בפרויקט

`src/commissions_pipeline/aggregations/` הוא Gold: `agent_commission_summary.py`, `chargeback_exposure.py`, `payment_run_summary.py` ועוד. `jobs/gold_job.py` מריץ אותן, ו-`sql/dashboard/` מציג אותן.
