## מה זה

דה-נורמליזציה (denormalization) היא שכפול מכוון של נתונים בין טבלאות כדי לחסוך join בקריאה. מחליפים עקביות ונפח אחסון במהירות שאילתה.

## מתי משתמשים

בשכבות הגשה (serving) ובמודלי BI, שבהם קוראים הרבה ושואלים לעיתים קרובות את אותה שאלה.

## דוגמה

```sql
-- illustrative example
-- one wide table instead of fact + 3 dimensions
CREATE TABLE serving.commission_wide AS
SELECT f.*, a.agent_name, a.tier, p.product_name
FROM fact_commission f
JOIN dim_agent a USING (agent_id)
JOIN dim_product p USING (product_id);
```

## חלופות

נורמליזציה מלאה (3NF) בצד התפעולי, ומודל כוכב באמצע. מודלים סמנטיים (semantic layer) גם מסתירים את ה-join מהמשתמש בלי לשכפל.

## עלות ומורכבות

שינוי בערך המקורי מחייב לעדכן כל עותק. אם לא מתכננים את זה, מקבלים מספרים סותרים בין דוחות.

## איפה זה בפרויקט

שכבת Gold ב-`aggregations/` מחברת טבלאות כדי שהצרכן יקרא טבלה אחת: `payment_run_summary.py` מצרף לכל סוכן את שם הסוכנות והאזור שלה, ו-`agent_master_data.py` מאחד נתוני סוכן משתי מערכות לרשומה אחת. המקור נשאר ב-Silver.
