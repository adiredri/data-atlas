## מה זה

PII (Personally Identifiable Information) הוא מידע שמזהה אדם: שם, ת.ז., טלפון, אימייל, כתובת. בביטוח גם נתוני בריאות ותביעות. חוקי פרטיות מחייבים להגן עליו.

## מתי משתמשים

בכל עיבוד של נתוני לקוחות. מגדירים אילו עמודות הן PII כבר בשלב החוזה, ולא כשמגלים בעיה.

## דוגמה

```yaml
# illustrative example
columns:
  - {name: customer_id, type: string, pii: customer_id}
  - {name: email, type: string, pii: email}
```

## חלופות

אנונימיזציה (אי אפשר לשחזר) או פסבדונימיזציה (אפשר לשחזר עם מפתח נפרד). רק הראשונה יוצאת מתחולת חוק הפרטיות.

## עלות ומורכבות

PII מתפשט: עמודה נגזרת, לוג או עותק לסביבת בדיקה עלולים לחשוף אותו. כדאי לעקוב אחרי עקיבות (lineage).

## איפה זה בפרויקט

`customer_id` ב-`contracts/policies.yaml` מסומן `pii: customer_id`, ו-`governance/policies.py` מייצר מכך מיסוך. ב-`transformations/dim_agent_crm.py` מחיקה של סוכן מאפסת אימייל וטלפון בכל הגרסאות.
