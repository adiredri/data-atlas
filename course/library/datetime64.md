## מה זה

`np.datetime64("2026-12-14")` הוא ערך תאריך, ו-`dtype="datetime64[D]"` מגדיר מערך של ימים. יחידות: `Y`, `M`, `D`, `h`, `m`, `s`, `ms`, `ns`. המרה ליחידה גסה יותר קוטעת (`astype("datetime64[M]")` נותן תחילת חודש). פונקציות ימי עבודה: `np.busday_count`, `np.is_busday`, `np.busday_offset`, עם `weekmask` ו-`holidays`. אין תמיכה באזורי זמן.

## מתי משתמשים

בחישובי תאריכים וקטוריים: ספירת ימים, קיבוץ לפי חודש, as-of join עם `searchsorted`, וחישוב ימי עבודה. כשיש אזורי זמן או לוח שנה מורכב עוברים ל-`datetime` או ל-pandas.

## דוגמה

```python
# illustrative example
import numpy as np

d = np.array(["2026-12-14", "2026-12-31"], dtype="datetime64[D]")
print((d[1] - d[0]).astype(int))        # 17 days
print(d.astype("datetime64[M]"))        # ['2026-12' '2026-12']
print(np.busday_count("2026-12-01", "2026-12-15", weekmask="1111001"))  # Sun-Thu
```

## חלופות

`datetime.datetime` של פייתון (מודע לאזורי זמן אבל איטי), `Timestamp` של pandas, וטיפוסי תאריך של Arrow ו-Spark.

## עלות ומורכבות

המהירות גבוהה והזיכרון קטן, אבל חסרים אזורי זמן, חגים מובנים ויחידות לא אחידות. חיבור מספר חשוף (`d + 1`) בלי יחידה הוא deprecated.

## איפה זה בפרויקט

הפרויקט עצמו כמעט אינו משתמש ב-NumPy: הצינור כתוב ב-pandas וב-Spark, ו-NumPy נמצאת מתחת ל-pandas. הנושא נלמד בשיעור m36-l7 במודול m36, ומתחבר לקוד הפרויקט כפי שמוסבר שם. הצמדת שער לפי תאריך נעשית ב-Spark ב-`as_of_rates` (בקובץ `transformations/fx_rates_daily.py`), ובמערכים היא `searchsorted` על `datetime64`.
