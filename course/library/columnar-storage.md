## מה זה

אחסון עמודתי (columnar storage) שומר ערכים של אותה עמודה יחד בקובץ, לא שורה אחרי שורה. שאילתה אנליטית קוראת רק את העמודות שהיא צריכה, והדחיסה טובה יותר.

## מתי משתמשים

בכל אחסון אנליטי. פורמטים כמו Parquet ו-ORC עמודתיים, ו-Delta בנוי על Parquet.

## דוגמה

```python
# illustrative example
# only two columns are read from disk
df = spark.read.parquet(path).select('agent_id', 'net_commission')
```

## חלופות

אחסון שורות (row-based) כמו CSV או Avro מתאים לכתיבה תכופה ולקריאת רשומה שלמה.

## עלות ומורכבות

כתיבה של שורה בודדת יקרה יותר, ולכן מעדכנים בקבוצות. עדכון נקודתי הוא נקודת החולשה.

## איפה זה בפרויקט

שכבות Bronze, Silver ו-Gold הן טבלאות Delta (שמאחסנות Parquet עמודתי), כפי שמתועד ב-ADR 0001. `utils/delta_helpers.py` כולל את כתיבת הטבלאות.
