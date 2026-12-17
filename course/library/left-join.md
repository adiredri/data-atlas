## מה זה

LEFT JOIN מחזיר את כל שורות הטבלה השמאלית, ואם אין התאמה בימנית, העמודות שלה יהיו NULL. הוא הדרך לשמור שורות גם כשחסר להן מידע בצד השני.

## מתי משתמשים

כשהטבלה השמאלית היא מה שמעניין (למשל כל הפוליסות), והימנית משלימה נתונים אם קיימים. גם לגילוי שורות יתומות.

## דוגמה

```sql
-- illustrative example
SELECT p.policy_id, a.agent_name
FROM silver.dim_policy p
LEFT JOIN silver.dim_agent a
  ON p.agent_id = a.agent_id AND a.is_current;
```

## חלופות

INNER JOIN מוריד שורות בלי התאמה, ו-FULL JOIN שומר את שני הצדדים. הבחירה הלא נכונה היא סיבה נפוצה לסכומים שגויים.

## עלות ומורכבות

תנאי סינון על הטבלה הימנית ב-WHERE הופך את ה-LEFT JOIN ל-INNER בלי שמרגישים. תנאי כזה שייך ל-ON.

## איפה זה בפרויקט

כמעט כל מצבור ב-`aggregations/` מחבר עובדות לממדים עם `how="left"`, למשל `agent_commission_summary.py` ו-`payment_run_summary.py`, כדי שפוליסה או סוכן חסרים לא יעלמו מהדוח.
