## מה זה

Silver היא השכבה המנוקה: הנתונים מוסבים לטיפוסים נכונים, כפילויות מוסרות, שורות בעייתיות עוברות הסגר, ובדיקות איכות מורצות. כאן נקבע מה נחשב אמיתי.

## מתי משתמשים

כשצריך מקור אחד אמין לכל הצרכנים. בדרך כלל כל טבלה כאן מייצגת ישות עסקית אחת (סוכן, פוליסה, תשלום).

## דוגמה

```python
# illustrative example
silver = (conform(bronze, contract)
          .dropDuplicates(['policy_id']))
run_checks(silver, [not_null('policy_id'), unique('policy_id')])
```

## חלופות

אפשר לשלב Silver ו-Gold כשהמערכת קטנה, אבל מאבדים את המקום הנקי שמשרת מספר צרכנים.

## עלות ומורכבות

זו השכבה שבה רוב עבודת ההנדסה והאיכות נעשית. כללי הניקוי חייבים להיות מתועדים כדי שהמספרים יסבירו את עצמם.

## איפה זה בפרויקט

`src/commissions_pipeline/transformations/` מכיל את כל טבלאות Silver (`dim_agent.py`, `fact_payments.py` ועוד). `_incremental.py` מרכז את המכניקה המשותפת: סימן מים (watermark), התאמה לחוזה, dedup ו-MERGE.
