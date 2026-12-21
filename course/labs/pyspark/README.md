# מעבדה 39: PySpark על Databricks Free Edition (קריאה בלבד)

הסימולציה בדפדפן לא מדמה זמנים, `shuffle` אמיתי או `MERGE`. כאן רואים את אותם דברים על הטבלאות של הפרויקט.
המעבדה **לא כותבת שום דבר**, לא דורשת סודות ולא עולה כסף: Free Edition עם serverless בלבד.

## לפני שמתחילים

- ה-pipeline של הפרויקט רץ לפחות פעם אחת, כך שיש schemas שמסתיימים ב-`commissions_silver` וב-`commissions_gold` ב-catalog `workspace`.
- יוצרים notebook חדש ב-workspace שלכם ומעתיקים אליו את `reference/explore.py`, או מייבאים אותו (Import). כדאי לנסות קודם לכתוב את התאים לבד.

## ארבע משימות

1. **חלון:** שני חודשי התשלום האחרונים של כל סוכן. למה `row_number` ולא `rank`?
2. **בדיקת נתונים:** האם `event_id` ייחודי ב-`fact_premium_collections`? איזו בדיקה בקוד הייתה תופסת כפילות?
3. **תוכנית:** קראו את `explain(mode="formatted")`, ואז פתחו את ה-query profile של התא. ב-serverless אין Spark UI, וה-profile הוא המקום לראות זמנים ושורות.
4. **פריסת הטבלה:** `DESCRIBE DETAIL` ו-`DESCRIBE HISTORY`. כמה קבצים, אילו עמודות חלוקה, ואיזו פעולה כתבה את הגרסה האחרונה?

## מה לרשום

שלושה משפטים: מה ראיתם בתוכנית, מה ראיתם ב-profile, ומה הייתם משנים (או למה לא). הטבלאות בפרויקט זעירות, ולכן **אל תסיקו מסקנות ביצועים** מהזמנים. לומדים כאן לקרוא, לא למדוד.

## בדיקה

```bash
python -m pytest course/labs/pyspark/test_lab39.py -q
# על הקובץ שלכם (אחרי ייצוא כ-.py):
LAB39_SCRIPT=my_explore.py python -m pytest course/labs/pyspark/test_lab39.py -q
```

הבדיקה סטטית: היא מוודאת שאין פעולות כתיבה ושהמשימות מכוסות. היא לא מוכיחה שהקוד רץ על ה-workspace שלכם.
