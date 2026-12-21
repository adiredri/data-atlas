## מה זה

`duckdb.sql(...)` או `con.table("payments")` מחזירים `DuckDBPyRelation`. הוא מתנהג כמו LazyFrame: `rel.filter("status = 'Paid'").aggregate("agent_id, sum(gross) AS gross").order("agent_id")` בונה שאילתה, ו-`fetchall()` או `df()` מריצים אותה. הוא נקרא גם הדרך לבנות שאילתות מתוך קוד בלי להדביק מחרוזות.

## מתי משתמשים

כשרוצים לבנות שאילתה בשלבים בפייתון, לשמור אותה במשתנה, ולהשתמש בה כמה פעמים.

## דוגמה

```python
# illustrative example
import duckdb

con = duckdb.connect()
con.execute("CREATE TABLE p AS SELECT * FROM (VALUES ('A01', 10.0), ('A02', 5.0)) t(agent_id, net)")
rel = con.table("p").filter("net > 6").aggregate("agent_id, sum(net) AS net")
print(rel.fetchall(), rel.columns)
```

## חלופות

שאילתת SQL כמחרוזת (`duckdb.sql("...")`), ו-LazyFrame של Polars.

## עלות ומורכבות

ה-API של relation קטן יותר מ-SQL, ולא כל שאילתה נוחה בו. כל relation מחזיק קישור לחיבור שיצר אותו.

## איפה זה בפרויקט

אין שימוש בפרויקט. הנושא נלמד בשיעור m37-l6.
