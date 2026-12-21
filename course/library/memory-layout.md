## מה זה

ב-NumPy ברירת המחדל היא סדר C: האיבר הבא באותה שורה צמוד בזיכרון. מערך `F_CONTIGUOUS` שומר עמודה אחרי עמודה. `a.flags["C_CONTIGUOUS"]` ו-`a.flags["F_CONTIGUOUS"]` בודקים. טרנספוזיציה הופכת מערך C-רציף ל-F-רציף בלי העתקה, ו-`np.ascontiguousarray` או `np.asfortranarray` מעתיקים לפריסה המבוקשת.

## מתי משתמשים

כשמאיצים חישוב שעובר על ציר אחד, כשמעבירים מערך לספרייה שדורשת פריסה מסוימת (קוד C, BLAS, GPU), וכשמבינים למה `reshape` החזיר עותק.

## דוגמה

```python
# illustrative example
import numpy as np

a = np.arange(6).reshape(2, 3)
print(a.flags["C_CONTIGUOUS"], a.T.flags["C_CONTIGUOUS"])  # True False
print(np.asfortranarray(a).strides)                        # (8, 16)
```

## חלופות

אחסון עמודתי כמו Parquet ו-Arrow, שבו כל עמודה רציפה בזיכרון ומתאים לאגרגציות.

## עלות ומורכבות

מעבר לאורך ציר לא רציף מפספס את המטמון ומאט פי כמה. המרה לפריסה אחרת מעתיקה את כל הנתונים.

## איפה זה בפרויקט

הפרויקט עצמו כמעט אינו משתמש ב-NumPy: הצינור כתוב ב-pandas וב-Spark, ו-NumPy נמצאת מתחת ל-pandas. הנושא נלמד בשיעור m36-l1 במודול m36, ומתחבר לקוד הפרויקט כפי שמוסבר שם. הרעיון של אחסון עמודתי קשור לבחירה בפורמטים Parquet ו-Delta בפרויקט.
