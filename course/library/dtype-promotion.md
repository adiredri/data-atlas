## מה זה

כשמחברים `int8` עם `int64`, או `float32` עם `float64`, NumPy בוחרת טיפוס שמחזיק את שניהם (`np.result_type`). מ-NumPy 2 (NEP 50): מספר פייתון (`3`, `3.0`) חלש, ולכן `int8 + 1` נשאר `int8` ו-`float32 + 3.0` נשאר `float32`. סקלר של NumPy או מערך אפס-ממדי משמרים את הטיפוס, ולכן `float32 + np.float64(3)` הוא `float64`. מספר פייתון שאינו נכנס בטיפוס (`int8 + 1000`) זורק `OverflowError`.

## מתי משתמשים

כשמבינים תוצאה מפתיעה בפעולה על טיפוסים מעורבים, כשמשדרגים קוד מ-NumPy 1 ל-2, וכשבוחרים אם לשמור מערך ב-`float32` תוך כדי חישוב עם קבועים.

## דוגמה

```python
# illustrative example
import numpy as np

f32 = np.array([1.0, 2.0], dtype=np.float32)
print((f32 + 3.0).dtype)             # float32 (Python float is weak)
print((f32 + np.float64(3)).dtype)   # float64 (NumPy scalar keeps its type)
print(np.result_type(np.int64, np.uint64))  # float64
```

## חלופות

המרה מפורשת עם `astype` לפני הפעולה, או קבלת החלטה על טיפוס ב-`dtype=` של הפונקציה. Spark ו-pandas מגדירים כללי קידום משלהם.

## עלות ומורכבות

כללי הקידום נוחים עד שמבזבזים דיוק: `float32` עם סקלר `float64` מקבל `float64`, ושלמים משולבים עם עשרוניים הופכים ל-`float64`. בשדרוג מ-1 ל-2 חלק מהתוצאות משתנות.

## איפה זה בפרויקט

הפרויקט עצמו כמעט אינו משתמש ב-NumPy: הצינור כתוב ב-pandas וב-Spark, ו-NumPy נמצאת מתחת ל-pandas. הנושא נלמד בשיעור m36-l3 במודול m36, ומתחבר לקוד הפרויקט כפי שמוסבר שם.
