## מה זה

הפרדת אחסון וחישוב (storage-compute separation) היא ארכיטקטורה שבה הנתונים יושבים באחסון זול ומשותף, והחישוב הוא אשכולות שאפשר להפעיל, להגדיל ולכבות בנפרד.

## מתי משתמשים

כשרוצים לשלם על חישוב רק בזמן שימוש, ולתת למספר צוותים לעבוד על אותם נתונים במקביל.

## דוגמה

```python
# illustrative example
# compute is a throwaway cluster; the data stays in the lake
spark = SparkSession.builder.getOrCreate()
df = spark.read.table('gold.agent_commission_summary')
```

## חלופות

מערכות מאוחדות (חישוב ואחסון על אותם שרתים) מהירות יותר על קריאה מקומית, אך קשות להגדלה.

## עלות ומורכבות

קריאה מהרשת איטית יותר מדיסק מקומי, ולכן משתמשים במטמון. העלות העיקרית היא חישוב שרץ בלי צורך.

## איפה זה בפרויקט

Databricks serverless מריץ את המשימות של הפרויקט, והנתונים נשארים בטבלאות Delta. ADR 0004 (`docs/adr/0004-databricks-free-edition-as-first-cloud-target.md`) מסביר את בחירת הסביבה.
