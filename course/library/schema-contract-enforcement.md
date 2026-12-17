## מה זה

אכיפת חוזה סכימה (schema contract enforcement) היא בדיקה שנתונים נכנסים תואמים לחוזה מוסכם: שמות עמודות, טיפוסים, מפתחות, ערכים אפשריים. חוזה שלא נאכף הוא רק תיעוד.

## מתי משתמשים

בגבול בין מערכות ובין צוותים, כשצד אחד תלוי בנתונים של צד אחר.

## דוגמה

```yaml
# illustrative example
name: policies
primary_key: [policy_id]
columns:
  - {name: annual_premium, type: double, required: true}
```

## חלופות

בדיקות ידניות בקוד, או כלי חוזים כמו dbt contracts ו-Great Expectations.

## עלות ומורכבות

קשיחות יתר מאטה שינויים. צריך תהליך ברור לעדכון חוזה בין צוותים.

## איפה זה בפרויקט

החוזים הם קבצי YAML ב-`src/commissions_pipeline/contracts/` (אחד לכל מקור), ו-`contracts/contract.py` טוען אותם ומתאים (`conform`) נתונים אליהם. הם גם מגדירים `pii` ו-`freshness_sla_hours`.
