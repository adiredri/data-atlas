## מה זה

מפתח ראשי (primary key) הוא עמודה או צירוף עמודות שמזהים שורה באופן ייחודי בטבלה, ואינם ריקים. הוא מה שמאפשר לעדכן, למחוק ולחבר שורה בלי ספק.

## מתי משתמשים

בכל טבלה. בעולם האנליטי, שבו מנועים כמו Delta לא מאכפים אותו, מגדירים אותו כחוזה ובודקים אותו בעצמנו.

## דוגמה

```sql
-- illustrative example
-- find violations of a declared primary key
SELECT policy_id, COUNT(*) AS n
FROM silver.dim_policy
GROUP BY policy_id
HAVING COUNT(*) > 1;
```

## חלופות

מפתח טבעי מהמקור לעומת מפתח חלופי (surrogate key) שמייצרים בעצמנו. מפתח חלופי מגן משינויים במקור, אבל דורש טבלת מיפוי.

## עלות ומורכבות

במסדי נתונים אנליטיים המפתח הראשי בדרך כלל לא נאכף. בלי בדיקה אוטומטית, כפילות נכנסת בשקט ומנפחת סכומים.

## איפה זה בפרויקט

כל חוזה נתונים מגדיר `primary_key`, למשל `contracts/policies.yaml` (`policy_id`). `transformations/_incremental.py` מבצע מיזוג לפי המפתח הזה, ו-`dq/expectations.py` מכיל בדיקת `unique`.
