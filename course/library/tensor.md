## מה זה

tensor הוא הכללה של סקלר (0 ממדים), וקטור (1) ומטריצה (2) למספר ממדים כלשהו. ב-PyTorch `torch.Tensor` דומה ל-`ndarray` אבל גם מחזיק את המכשיר שעליו הוא נמצא ו-`requires_grad` לאימון רשתות. `torch.from_numpy(a)` חולק זיכרון עם מערך NumPy, ו-`torch.tensor(a)` מעתיק. `t.numpy()` על tensor של CPU חולק זיכרון חזרה.

## מתי משתמשים

באימון והרצה של מודלים: קלט (אצווה של תמונות או טקסט), משקולות, ו-embeddings. בהנדסת נתונים נתקלים בו בהכנת פיצ'רים ל-ML ובפיפליין שמזין מודל.

## דוגמה

```python
# illustrative example (PyTorch does not run in the course browser)
import numpy as np
import torch

a = np.arange(3, dtype=np.float32)
t = torch.from_numpy(a)   # shares memory
a[0] = 9
print(t)                  # tensor([9., 1., 2.])
```

## חלופות

`ndarray` של NumPy (בלי GPU וגזירה), ו-`jax.Array` או `tf.Tensor` ב-JAX ו-TensorFlow, שמשמשים אותו רעיון.

## עלות ומורכבות

הגשר ל-NumPy זול אבל רק ב-CPU, ועם טיפוסים תואמים. העברה ל-GPU מעתיקה בזיכרון. הטיפוס `float32` מול `float64` מקור נפוץ לפערי דיוק.

## איפה זה בפרויקט

הפרויקט עצמו כמעט אינו משתמש ב-NumPy: הצינור כתוב ב-pandas וב-Spark, ו-NumPy נמצאת מתחת ל-pandas. הנושא נלמד בשיעור m36-l8 במודול m36, ומתחבר לקוד הפרויקט כפי שמוסבר שם. הנושא הוא הקשר ל-ML בלבד, והפרויקט אינו מאמן מודלים.
