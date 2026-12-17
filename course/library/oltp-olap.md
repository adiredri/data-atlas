## מה זה

OLTP (Online Transaction Processing) הן מערכות של עסקאות קצרות ותכופות: להכניס פוליסה, לעדכן כתובת. OLAP (Online Analytical Processing) הן מערכות לשאילתות ארוכות על הרבה נתונים: סכום לפי חודש וסוכן.

## מתי משתמשים

כדי להחליט איפה מריצים עומס. לא מריצים דוחות כבדים על מערכת ה-OLTP שמשרתת לקוחות.

## דוגמה

```sql
-- illustrative example
-- OLTP: touches one row
UPDATE policies SET status = 'Cancelled' WHERE policy_id = 'P1';
-- OLAP: scans millions
SELECT status, COUNT(*) FROM policies GROUP BY status;
```

## חלופות

HTAP היא מערכת שמנסה לשרת את שני העולמות יחד. בפועל רוב הארגונים מפרידים עם תהליך ETL.

## עלות ומורכבות

הפרדה מחייבת העתקת נתונים וגורמת לאיחור. השאלה היא כמה טרי צריך להיות הדוח.

## איפה זה בפרויקט

מערכת ניהול הפוליסות (PAS) היא OLTP, והפרויקט מקבל ממנה קבצי CSV יומיים. כל הפרויקט הוא OLAP: Silver ו-Gold נבנות לשאילתות אנליטיות.
