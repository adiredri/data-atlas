## מה זה

עיבוד זרם (stream processing) מעבד אירועים באופן רציף, כשהם מגיעים, בחלון זמן קצר, במקום לאסוף אותם לקבוצה.

## מתי משתמשים

כשצריך תגובה מיידית: גילוי הונאה, התראה, מדד חי.

## דוגמה

```python
# illustrative example
stream = (spark.readStream.format('cloudFiles')
          .option('cloudFiles.format', 'json').load(path))
```

## חלופות

אצווה קטנה (micro-batch) או `availableNow`, שמקבלים את סגנון הזרם בעלות של אצווה.

## עלות ומורכבות

קשה לתפעל: מצב (state), איחורים, כפילויות ושחזור. כדאי לשאול אם באמת צריך מיידיות.

## איפה זה בפרויקט

`ingestion/stream_ingest.py` קולט אירועי תשלום ו-CDC עם Auto Loader ו-`trigger(availableNow=True)`. כלומר סגנון זרם, ובפועל מריצים כאצווה מתוזמנת, ההחלטה שמתועדת ב-ADR 0012.
