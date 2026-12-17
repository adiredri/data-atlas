## מה זה

רמת הפירוט (grain) של טבלה היא ההגדרה המדויקת של מה שורה אחת מייצגת: 'סוכן אחד בחודש תשלום אחד' או 'עסקת עמלה אחת'. היא ההחלטה הראשונה במודל, כי כל שאר העמודות חייבות להתאים לה.

## מתי משתמשים

בתחילת כל תכנון טבלה, ושוב בכל דיון על ספירה כפולה. רוב טעויות הסכום נובעות מערבוב שני grains באותו join.

## דוגמה

```sql
-- illustrative example
-- grain: one row per agent per pay period
SELECT agent_id, pay_period, SUM(net_commission)
FROM gold.agent_commission_summary
GROUP BY agent_id, pay_period
HAVING COUNT(*) > 1; -- must return no rows
```

## חלופות

אין תחליף, אבל אפשר לבדוק אותו אוטומטית עם בדיקת ייחודיות על צירוף העמודות שמגדיר את ה-grain.

## עלות ומורכבות

grain עדין נותן גמישות וגודל. grain גס חוסך מקום ומשחרר שאילתות, אבל אי אפשר לרדת ממנו לפרטים. כדאי לשמור את העדין ולצבור בשכבה נפרדת.

## איפה זה בפרויקט

`src/commissions_pipeline/aggregations/agent_commission_summary.py` מגדיר במפורש שורה אחת לסוכן לתקופת תשלום. ה-grain של כל טבלה ב-Silver נקבע על ידי `primary_key` בקובץ החוזה, למשל `contracts/policies.yaml`.
