## מה זה

ממשל נתונים (data governance) הוא הכללים, התפקידים והכלים שקובעים מי אחראי לנתונים, מי רשאי לראות אותם, ואיך מוודאים איכות, עקיבות ועמידה בחוק.

## מתי משתמשים

כשהנתונים משרתים כמה צוותים, כוללים מידע רגיש, או כפופים לרגולציה כמו תיקון 13 לחוק הגנת הפרטיות.

## דוגמה

```sql
-- illustrative example
COMMENT ON TABLE gold.chargeback_exposure IS 'Owner: finance. Freshness SLA: 24h.';
ALTER TABLE gold.chargeback_exposure SET TAGS ('pii' = 'none');
```

## חלופות

ממשל מרכזי (מטה אחד שמחליט) לעומת ממשל מבוזר ב-data mesh. כלי קטלוג כמו Unity Catalog מסייעים לשניהם.

## עלות ומורכבות

ממשל שנתפס כחסם מוביל לעקיפות. כדאי להפוך כללים לקוד שרץ אוטומטית ולא למסמכים.

## איפה זה בפרויקט

`src/commissions_pipeline/governance/policies.py` מייצר את כללי Unity Catalog מתוך החוזים: תגיות, בעלים, שכבת הגשה מוגנת והרשאות. ADR 0010 (`docs/adr/0010-governance-serving-views.md`) מסביר למה בחרו views.
