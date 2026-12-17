## מה זה

CTE (Common Table Expression, ביטוי טבלה משותף) הוא תת-שאילתה עם שם שמוגדרת בתחילת השאילתה עם WITH. היא הופכת שאילתה ארוכה לרצף שלבים קריא.

## מתי משתמשים

כשצריך לפרק שאילתה לשלבים, או להשתמש באותה תוצאה ביניים כמה פעמים.

## דוגמה

```sql
-- illustrative example
WITH monthly AS (
  SELECT agent_id, pay_period, SUM(net_commission) AS net
  FROM gold.agent_commission_summary
  GROUP BY agent_id, pay_period
)
SELECT * FROM monthly WHERE net < 0;
```

## חלופות

תת-שאילתה (subquery) בתוך FROM, או טבלה זמנית (temp view). בחלק ממנועי SQL CTE לא נשמר ומחושב מחדש בכל שימוש.

## עלות ומורכבות

CTE לא מבטיח ביצועים טובים יותר. הוא כלי לקריאות, ולכן חשוב לבדוק את תוכנית הביצוע בשאילתות גדולות.

## איפה זה בפרויקט

`sql/monitoring/cost_per_run.sql` פותח ב-`WITH usage AS (...)`: שלב ביניים עם שם שמחשב את הצריכה, והשאילתה הראשית עובדת עליו.
