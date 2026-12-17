## מה זה

בינה עסקית (business intelligence, BI) היא איסוף נתונים וניתוחם כדי לתמוך בהחלטות: דוחות, דשבורדים וניתוח עצמי. היא הממשק בין הנתונים לבין אנשי העסק.

## מתי משתמשים

כשמנהלים ואנליסטים צריכים תשובות מהנתונים בלי לכתוב קוד.

## דוגמה

```sql
-- illustrative example
SELECT pay_period, SUM(net_commission)
FROM commissions_serving.gold_agent_commission_summary
GROUP BY pay_period;
```

## חלופות

ניתוח ב-notebook לצורך מחקר, ו-ML כשצריך חיזוי. BI מתמקד בתיאור מה קרה.

## עלות ומורכבות

BI טוב דורש הגדרות מוסכמות של מדדים. בלעדיהן, כל צוות מציג מספר אחר.

## איפה זה בפרויקט

`sql/dashboard/` מכיל חמש שאילתות לדשבורד Databricks AI/BI (תשלום, התאמות, סיכון, בריאות צינור, תפעול יומי), והן קוראות מהסכמה `commissions_serving`.
