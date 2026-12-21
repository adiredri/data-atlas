## מה זה

ה-Collector הוא שרת קטן שמרכז טלמטריה ממקורות שונים בפורמטים שונים, מסנן ומעשיר אותה, ושולח לכמה יעדים. הוא מוגדר בקובץ YAML עם receivers, processors, exporters ובלוק service שמרכיב אותם ל-pipelines נפרדים ל-traces, מדדים ולוגים. אפשר להריץ אותו כסוכן ליד כל אפליקציה או כשער מרכזי.

## מתי משתמשים

כשרוצים להחליף ספק בלי לשנות קוד, לדגום או להסתיר מידע רגיש במקום אחד, או לשלוח אותו מידע לכמה יעדים. לאפליקציה קטנה אפשר לשלוח ישירות בלי Collector.

## דוגמה

```text
# illustrative example
receivers: {otlp: {protocols: {grpc: {}}}}
processors: {memory_limiter: {...}, batch: {}}
exporters: {otlphttp: {endpoint: https://...}}
service: {pipelines: {traces: {receivers: [otlp], processors: [memory_limiter, batch], exporters: [otlphttp]}}}
```

## חלופות

לשלוח מה-SDK ישירות ליעד, להשתמש בסוכן של ספק (Datadog Agent, סוכן של Azure Monitor), או בשער מנוהל של ענן.

## עלות ומורכבות

רכיב נוסף להריץ, לנטר ולשדרג. כשמבצעים דגימת tail צריך להבטיח שכל ה-spans של trace מגיעים לאותו מופע.

## איפה זה בפרויקט

אין Collector בפרויקט, כי אין בו שירותים שמייצרים traces. הוא יהפוך רלוונטי אם יתווסף שירות API על גבי שכבת ה-Gold.
