## מה זה

KPI (Key Performance Indicator, מדד ביצוע מרכזי) הוא מספר שמראה אם משהו חשוב מתקדם כמו שרוצים: שיעור החזרי עמלה, זמן טיפול בתביעה, שימור פוליסות.

## מתי משתמשים

כשצריך למדוד מטרה. KPI טוב מוגדר היטב: נוסחה, מקור, תדירות ובעלים.

## דוגמה

```sql
-- illustrative example
SELECT agent_id,
       total_chargeback_amount / new_business_commission AS chargeback_rate
FROM gold.chargeback_exposure;
```

## חלופות

מדדי מעקב (metrics) רחבים יותר, ו-OKR שמגדירים מטרה ותוצאות מפתח. KPI הוא הדרך למדוד אותן.

## עלות ומורכבות

מדד שמוגדר גרוע מזיק: אנשים ממקסמים אותו על חשבון המטרה. תמיד שואלים 'איך אפשר לרמות את המדד'.

## איפה זה בפרויקט

`chargeback_rate` ב-`aggregations/chargeback_exposure.py` הוא KPI: החזרי עמלה חלקי עמלות מכירה חדשה, וסף `is_high_risk` הוא 0.25, כפי שמתועד ב-`docs/data_dictionary.md`.
