## מה זה

ביטוי הוא ערך שמתאר חישוב: `pl.col("gross") + pl.col("deduction")`. הוא נבנה מפונקציות (`pl.col`, `pl.lit`, `pl.when`) ומשרשור פעולות. ההקשר שמקבל אותו (`select`, `with_columns`, `filter`, `group_by().agg()`) מריץ אותו על ה-DataFrame. מכיוון שהביטוי אינו קשור לנתונים מסוימים, אפשר להשתמש בו שוב על כל טבלה שיש בה את העמודות.

## מתי משתמשים

תמיד ב-Polars: כל חישוב, סינון ותנאי הם ביטויים. ביטוי מתאים במיוחד לחישוב על קבוצות (`over`), לתנאים (`when/then`), לבחירת כמה עמודות לפי טיפוס (`pl.col(pl.Float64)`) ולפונקציות שמחזירות ביטוי ומשתמשים בהן שוב.

## דוגמה

```python
# illustrative example
import polars as pl

def net(gross="gross_commission", deduction="chargeback_deductions"):
    return (pl.col(gross).fill_null(0.0) + pl.col(deduction)).alias("net")

df = pl.DataFrame({"gross_commission": [100.0, None], "chargeback_deductions": [-10.0, -5.0]})
print(df.select(net()))
print(df.group_by(pl.lit("all")).agg(net().sum()))
```

## חלופות

`apply` או `map_elements` עם פונקציית פייתון (איטי: שורה אחר שורה, בלי אופטימיזציה), ו-`pandas.eval` או `assign` ב-pandas.

## עלות ומורכבות

ביטוי רגיל רץ במנוע בלי לחזור לפייתון בכל שורה. ביטוי שמשתמש ב-`map_elements` חוזר לפייתון, ומאבד את היתרון. העלות העיקרית היא לימוד: צריך לחשוב על ביטויים ולא על שורות.

## איפה זה בפרויקט

הפרויקט כתוב ב-pandas וב-Spark, ואינו משתמש ב-Polars. הלוגיקה של הסיכום החודשי ב-`transform` בקובץ `src/commissions_pipeline/aggregations/agent_commission_summary.py` היא מה שנכתבת בשיעור m37-l2 כביטויים.
