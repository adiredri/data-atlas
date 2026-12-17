## מה זה

מידול נתונים (data modeling) הוא תכנון המבנה של הנתונים: אילו טבלאות, באיזה רמת פירוט, ואיך הן קשורות. מודל טוב הופך שאלות עסקיות לשאילתות פשוטות.

## מתי משתמשים

לפני בניית שכבת Gold, ובכל פעם שמגיעה דרישה שהמודל הקיים לא עונה עליה. מתחילים משאלות העסק ולא מהטבלאות במקור.

## דוגמה

```sql
-- illustrative example
-- the model answers this in one join
SELECT region, pay_period, SUM(net_commission)
FROM fact_commission f JOIN dim_agency g USING (agency_id)
GROUP BY region, pay_period;
```

## חלופות

מודל כוכב (Kimball), Data Vault, וטבלה רחבה אחת (OBT). כל אחד מתאים לצורך אחר: שאילתות מהירות, אינטגרציה גמישה או פשטות.

## עלות ומורכבות

שינוי מודל אחרי שהוא בשימוש יקר: דוחות, הרשאות וצרכנים כבר תלויים בו. לכן כדאי לתעד את ההחלטה ב-ADR.

## איפה זה בפרויקט

`docs/erd.md` מציג את דיאגרמת הישויות, ו-`docs/data_dictionary.md` מתאר כל טבלה ועמודה. המודל הוא מדגם כוכב: עובדות כמו `fact_commission_transactions` וממדים כמו `dim_agent`.
