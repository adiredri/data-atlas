## מה זה

הערכה עצלה (lazy evaluation) פירושה ש-Spark לא מבצע טרנספורמציה כשכותבים אותה. הוא בונה תוכנית, ומריץ אותה רק כשמגיעה פעולה (action) כמו `count` או `write`.

## מתי משתמשים

זה התנהגות ברירת המחדל של Spark. היא מאפשרת למנוע לאחד שלבים ולדלג על חישוב מיותר.

## דוגמה

```python
# illustrative example
df2 = df.filter('net_commission > 0').select('agent_id')  # nothing runs yet
df2.write.saveAsTable('t')                                  # now it runs
```

## חלופות

הערכה נלהבת (eager) כמו pandas: כל פעולה רצה מיד. קלה לדיבוג, פחות יעילה על נתונים גדולים.

## עלות ומורכבות

שגיאות מופיעות רק בפעולה האחרונה, ולכן קשה לדעת איזה שלב נכשל. בנוסף, אותה תוצאה יכולה להיות מחושבת כמה פעמים אם לא שומרים אותה.

## איפה זה בפרויקט

כל הטרנספורמציות בפרויקט ב-`src/commissions_pipeline/transformations/` בונות DataFrame ומחזירות אותו, והכתיבה נעשית בנפרד ב-`utils/delta_helpers.py` (`write_delta`).
