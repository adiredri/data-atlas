## מה זה

ADBC הוא API לקוד (C, פייתון, ועוד) לחיבור למסד נתונים, בדומה ל-ODBC ו-JDBC, אבל שהנתונים בו עוברים כ-Arrow. בפייתון משתמשים ב-`adbc_driver_manager` עם דרייבר של המסד, ובממשק `dbapi` המוכר (`connect`, `cursor`, `execute`) עם הרחבות כמו `fetch_arrow_table()` ו-`adbc_ingest`. כשהמסד עצמו עמודתי, אין צורך להפוך עמודות לשורות ואז חזרה.

## מתי משתמשים

כשמעבירים כמויות גדולות בין מסד אנליטי לבין DataFrame או Arrow, ובמקום ODBC או JDBC כשהדרייבר קיים.

## דוגמה

```python
# illustrative example
# needs adbc_driver_sqlite, which is not available in the browser
import pyarrow as pa
from adbc_driver_sqlite import dbapi

with dbapi.connect() as conn, conn.cursor() as cur:
    cur.execute("CREATE TABLE p (agent TEXT, net REAL)")
    cur.adbc_ingest("p", pa.table({"agent": ["A01", "A02"], "net": [1.5, 2.5]}), mode="append")
    cur.execute("SELECT agent, net FROM p WHERE net > ?", parameters=(2.0,))
    print(cur.fetch_arrow_table())
```

## חלופות

ODBC ו-JDBC (תקנים ותיקים, מבוססי שורות), ספריות ייעודיות של מסד (`psycopg`, `snowflake-connector`), ו-Arrow Flight SQL.

## עלות ומורכבות

פחות דרייברים מ-ODBC ו-JDBC, והבשלות משתנה בין מסדים. ההתקנה דורשת דרייבר נפרד לכל מסד.

## איפה זה בפרויקט

אין שימוש בפרויקט. הנושא נלמד בשיעור m37-l6.
