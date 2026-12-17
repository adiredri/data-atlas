## מה זה

תוכנית שאילתה (query plan) היא רצף השלבים שהמנוע מתכנן להריץ: סריקה, סינון, join, צבירה. אפשר לראות אותה עם `EXPLAIN`.

## מתי משתמשים

כשהשאילתה איטית ורוצים להבין למה: האם יש סריקה מלאה, shuffle גדול או join שמסדר לא נכון.

## דוגמה

```sql
-- illustrative example
EXPLAIN FORMATTED
SELECT agent_id, SUM(net_commission)
FROM gold.agent_commission_summary
GROUP BY agent_id;
```

## חלופות

פרופיילר או ממשק Spark UI מראים את אותו מידע אחרי הריצה, עם זמנים אמיתיים.

## עלות ומורכבות

אופטימיזציה לפי תוכנית בלי למדוד בפועל מובילה לתיקון הלא נכון. תמיד מוודאים עם מדידה.

## איפה זה בפרויקט

בפרויקט אין שאילתות כבדות, אבל `sql/monitoring/cost_per_run.sql` ו-`sql/dashboard/` מריצים SQL על Databricks, ואפשר לבדוק את התוכנית שלהם ב-Query Profile.
