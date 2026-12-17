## מה זה

anti-join מחזיר שורות מהטבלה השמאלית שאין להן התאמה בימנית. הוא התשובה לשאלה 'מה חסר?'.

## מתי משתמשים

לגילוי יתומים, לבדיקת התאמה בין מערכות ('פוליסות שאין להן תשלום') ולטעינה של רשומות חדשות בלבד.

## דוגמה

```sql
-- illustrative example
SELECT p.policy_id
FROM silver.dim_policy p
LEFT ANTI JOIN silver.fact_payments f USING (policy_id);
```

## חלופות

LEFT JOIN עם `WHERE b.key IS NULL`, או `NOT EXISTS`. הם נותנים אותה תוצאה. הימנעו מ-`NOT IN` כשיש NULL בעמודה, כי הוא מחזיר תוצאה ריקה.

## עלות ומורכבות

עם `NOT IN` ו-NULL מקבלים תוצאה ריקה שגויה. `LEFT ANTI JOIN` ב-Spark בטוח ויעיל יותר.

## איפה זה בפרויקט

`aggregations/premium_collection_recon.py` משלב full outer join ו-left join ואז מסמן סטטוסים: אירוע שאין לו פוליסה מוכרת הוא `ORPHAN_EVENT`, ופוליסה שחויבה בלי גבייה היא `NOT_BILLED`. זו אותה לוגיקה של anti-join, בתוך לוגיקת התאמה.
