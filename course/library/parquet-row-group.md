## מה זה

קובץ Parquet מחולק ל-row groups. בתוך כל אחת, כל עמודה נשמרת ברצף (column chunk) עם סטטיסטיקות כמו מינימום, מקסימום וספירת null. קורא שיודע את התנאי (`net >= 5000`) יכול לדלג על row group שהמקסימום שלו קטן יותר, בלי לקרוא אותה. גודל ה-row group הוא פשרה בין זיכרון בקריאה, יעילות הדחיסה ומידת הדילוג.

## מתי משתמשים

בתכנון כתיבה של קבצי Parquet שיקראו הרבה פעמים: מיון לפי העמודה שמסננים עליה משפר את הדילוג. וגם בקריאה בחלקים (`read_row_group`).

## דוגמה

```python
# illustrative example
import pyarrow.parquet as pq

f = pq.ParquetFile("payments.parquet")
print(f.metadata.num_row_groups)
col = f.metadata.row_group(0).column(0)
print(col.statistics.min, col.statistics.max)
```

## חלופות

חלוקה לקבצים או לתיקיות (partitioning), ו-Z-order או liquid clustering ב-Delta.

## עלות ומורכבות

row groups קטנים מדי מגדילים את המטא-דאטה ומקטינים את יעילות הדחיסה. גדולים מדי מקשים על דילוג ועל קריאה מקבילית.

## איפה זה בפרויקט

הקבצים של טבלאות Delta בפרויקט הם Parquet עם row groups. בשיעור m37-l5 רואים אותם בפועל.
