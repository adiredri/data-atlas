## מה זה

Structured Streaming הוא ממשק הזרם של Spark: מתייחסים לזרם נתונים כאל טבלה שגדלה כל הזמן, וכותבים שאילתות DataFrame רגילות. Spark מריץ אותן בצורה מצטברת.

## מתי משתמשים

כשכבר עובדים ב-Spark וצריך זרם, או רוצים 'אצווה שמתנהגת כזרם' עם נקודת בדיקה (checkpoint) שמונעת קליטה כפולה.

## דוגמה

```python
# illustrative example
(spark.readStream.format('cloudFiles').option('cloudFiles.format','json').load(src)
   .writeStream.option('checkpointLocation', ckpt)
   .trigger(availableNow=True).toTable('bronze.payment_events'))
```

## חלופות

Apache Flink לעיבוד מצבי עם איחור נמוך, או Kafka Streams בתוך אפליקציה.

## עלות ומורכבות

ה-checkpoint חייב להישמר ולהתנהל: מחיקה שלו גורמת לקליטה מחדש. כל שינוי בשאילתה בעייתי עם checkpoint ישן.

## איפה זה בפרויקט

`src/commissions_pipeline/ingestion/stream_ingest.py` משתמש ב-Structured Streaming עם `cloudFiles` (Auto Loader) כדי לקלוט כל קובץ בדיוק פעם אחת, בלי רשימת קבצים בידנית.
