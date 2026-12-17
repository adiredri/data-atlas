## מה זה

RBAC (Role-Based Access Control, בקרת גישה מבוססת תפקידים) מעניק הרשאות לתפקידים ולא לאנשים. אדם מקבל תפקיד, והתפקיד מגדיר מה מותר.

## מתי משתמשים

כשיש הרבה משתמשים וצורך לנהל הרשאות בצורה עקבית ובת ביקורת.

## דוגמה

```sql
-- illustrative example
GRANT SELECT ON SCHEMA commissions_serving TO `analysts`;
GRANT SELECT ON SCHEMA silver TO `data_engineers`;
```

## חלופות

ABAC מחליט לפי תכונות (מחלקה, סיווג נתון), וגם גישה ברמת שורה. RBAC פשוט יותר, אבל מתפוצץ במספר תפקידים.

## עלות ומורכבות

התפקידים מצטברים עם הזמן. כדאי לבדוק מדי פעם מי יכול מה ולהסיר מה שלא בשימוש.

## איפה זה בפרויקט

הפרויקט מפריד תפקידים: אנליסטים מקבלים רק את סכמת ההגשה `commissions_serving`, וטבלאות Bronze, Silver ו-Gold נשארות למהנדסים (`governance/policies.py`). באתר הזה, Supabase מוסיף RLS בקבצי `backend/supabase/migrations/`.
