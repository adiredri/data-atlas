## מה זה

Bronze היא השכבה הראשונה בארכיטקטורת המדליון (medallion): הנתונים נשמרים כמעט כמו שהגיעו מהמקור, עם עמודות מעקב (מתי נקלטו ומאיזה קובץ). לא מנקים בה ולא מתקנים.

## מתי משתמשים

כשצריך לשמור היסטוריה גולמית שאפשר לחזור אליה, ולבנות ממנה מחדש כשמגלים באג בטרנספורמציה.

## דוגמה

```python
# illustrative example
raw = spark.read.option('header', True).csv(landing_path)
bronze = (raw.withColumn('_ingested_at', F.current_timestamp())
             .withColumn('_source_file', F.input_file_name()))
```

## חלופות

לדלג על Bronze ולכתוב ישר ל-Silver חוסך אחסון, אבל מאבד את היכולת לשחזר ולבדוק מה הגיע בפועל.

## עלות ומורכבות

אחסון נוסף בעלות נמוכה. התפקיד הקשה הוא לשמור על כללי קליטה פשוטים, ולא להתחיל לתקן נתונים בשכבה הזו.

## איפה זה בפרויקט

`src/commissions_pipeline/ingestion/bronze_ingest.py` ו-`stream_ingest.py` כותבים ל-Bronze, ו-`commissions_bronze` ב-`pyproject.toml` הוא נקודת הכניסה של המשימה. ADR 0001 מסביר את בחירת המדליון, ו-ADR 0007 (`docs/adr/0007-string-bronze-and-data-contracts.md`) מסביר למה Bronze שומר טקסט.
