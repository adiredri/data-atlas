## מה זה

ACID הן ארבע תכונות של עסקה אמינה: אטומיות (הכל או כלום), עקביות (החוקים נשמרים), בידוד (עסקאות מקבילות לא מפריעות) ועמידות (מה שנשמר לא נעלם).

## מתי משתמשים

בכל מערכת שבה טעות אחת היא כסף: תשלומים, פוליסות. פורמט כמו Delta מביא ACID לאגם.

## דוגמה

```sql
-- illustrative example
MERGE INTO silver.dim_policy t USING updates s ON t.policy_id = s.policy_id
WHEN MATCHED THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *;
```

## חלופות

מערכות NoSQL לעתים מוותרות על חלק (BASE) לטובת קנה מידה וזמינות.

## עלות ומורכבות

בידוד מחמיר עולה בביצועים וגורם לעימותים בכתיבה. צריך לבחור רמה מתאימה.

## איפה זה בפרויקט

ADR 0001 בוחר ב-Delta Lake בגלל ACID על קבצים, ו-`utils/delta_helpers.py` מבצע MERGE אטומי (`upsert_delta`, `scd2_merge`). לכן ריצה שנופלת באמצע לא משאירה טבלה חצי כתובה.
