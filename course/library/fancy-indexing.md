## מה זה

אינדקס מתוחכם הוא כל אינדקס שאינו חיתוך רגיל: רשימה של שלמים (`a[[3, 0, 3]]`, בסדר שרוצים ועם חזרות) או מערך בוליאני באותה צורה (`a[a > 100]`). התוצאה היא עותק. השמה דרך אותו אינדקס (`a[mask] = 0`) כותבת לתוך המקור. `np.where`, `np.select` ו-`np.take` בנויים על אותו רעיון.

## מתי משתמשים

לסינון שורות לפי תנאי, לסידור מחדש לפי תוצאת `argsort`, לחיפוש בטבלת קטגוריות (`rates[tier_code]`), ולהחלפת ערכים לפי תנאי בלי לולאה.

## דוגמה

```python
# illustrative example
import numpy as np

premium = np.array([1200.0, 80.0, 5400.0, 300.0])
tier = np.array([0, 2, 1, 2])
rates = np.array([0.05, 0.08, 0.10])
print(premium[premium > 100])     # [1200. 5400. 300.]
print(premium * rates[tier])      # lookup table by code
```

## חלופות

`np.take`, `np.compress`, `np.where` ו-`np.select`, חיתוך רגיל כשהמבנה סדיר, ו-`DataFrame.loc` ב-pandas עם שמות.

## עלות ומורכבות

יוצר עותק, ולכן בנפחים גדולים זה עולה בזיכרון. אינדקס כפול בהשמה (`a[[0, 0]] += 1`) לא מצטבר. כשצריך צבירה משתמשים ב-`np.add.at` או ב-`np.bincount`.

## איפה זה בפרויקט

הפרויקט עצמו כמעט אינו משתמש ב-NumPy: הצינור כתוב ב-pandas וב-Spark, ו-NumPy נמצאת מתחת ל-pandas. הנושא נלמד בשיעור m36-l4 במודול m36, ומתחבר לקוד הפרויקט כפי שמוסבר שם. אותה לוגיקה כתובה ב-Spark כ-`F.when(...)` ב-`aggregations/premium_collection_recon.py` (הפונקציה `build`), וב-NumPy היא `np.select`.
