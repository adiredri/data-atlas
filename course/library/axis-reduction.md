## מה זה

ב-`a` בצורה `(2, 3)`, `a.sum(axis=0)` מסכם את השורות ונותן `(3,)` (סכום לכל עמודה), ו-`a.sum(axis=1)` נותן `(2,)` (סכום לכל שורה). `axis=None` מצמצם הכול לערך אחד, ואפשר כמה צירים: `axis=(0, 1)`. `keepdims=True` שומר על הממד כדי שה-broadcasting הבא יעבוד: `a / a.sum(axis=1, keepdims=True)`. ל-`np.std` ברירת מחדל של אוכלוסייה (`ddof=0`), בניגוד ל-pandas.

## מתי משתמשים

בכל אגרגציה על טבלה מספרית: סך לכל עמודה, ממוצע לכל שורה, נרמול, אחוזים מהסך, ומקסימום לכל קבוצה. הוא ה-`GROUP BY` של מערכים כשהקבוצות הן צירים.

## דוגמה

```python
# illustrative example
import numpy as np

sales = np.array([[120.0, 80.0], [40.0, 60.0]])
print(sales.sum(axis=0), sales.sum(axis=1))          # [160. 140.] [200. 100.]
print(sales / sales.sum(axis=1, keepdims=True))      # each row sums to 1
```

## חלופות

`DataFrame.groupby` ו-`agg` ב-pandas, `GROUP BY` ב-SQL, ו-`np.bincount` לקיבוץ לפי קטגוריה שלמה.

## עלות ומורכבות

צמצום זול וקל, אבל הבלבול בין הצירים נפוץ. בפעולות על `float`, סדר החיבור משפיע על הסיפרה האחרונה.

## איפה זה בפרויקט

הפרויקט עצמו כמעט אינו משתמש ב-NumPy: הצינור כתוב ב-pandas וב-Spark, ו-NumPy נמצאת מתחת ל-pandas. הנושא נלמד בשיעור m36-l5 במודול m36, ומתחבר לקוד הפרויקט כפי שמוסבר שם. האגרגציות ב-Spark, כמו `groupBy(...).agg(F.sum(...))` ב-`aggregations/premium_collection_recon.py`, הן הגרסה הטבלאית של אותו רעיון.
