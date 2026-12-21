## מה זה

תפקידי ההרשאה במאגר ב-GitHub הם סולם של חמש רמות: Read, Triage, Write, Maintain ו-Admin. כל רמה כוללת את היכולות של הקודמת ומוסיפה עוד. נותנים תפקיד לאדם, ועדיף לצוות. מעל זה, ברמת הארגון, יש owners ו"הרשאת בסיס" שכל חבר מקבל על כל המאגרים.

## מתי משתמשים

בכל מאגר שיש בו יותר מאדם אחד. ההחלטה היומיומית היא "מה התפקיד הנמוך שמספיק למשימה": מי שמסדר issues צריך Triage, מי שדוחף קוד צריך Write, ורק מי שמשנה הגדרות צריך Admin או Maintain. הרשאת בסיס של Read או None בארגון משאירה את ההרשאות כהחלטה ולא כברירת מחדל.

## דוגמה

```
# illustrative example: who gets what in a data organisation
platform team      -> Maintain on pipelines
analytics team     -> Write on the dbt models repo, Read on the rest
project managers   -> Triage on every repo
external reviewer  -> Read, as an outside collaborator, on one repo
```

## חלופות

תפקידים מותאמים אישית (בתוכניות מסוימות), הרשאות ברמת הענף דרך rulesets ו-CODEOWNERS, ובמערכות אחרות: Groups ב-GitLab או Azure DevOps security groups.

## עלות ומורכבות

התפקידים עצמם חינמיים. המורכבות היא בתחזוקה: הרשאות לאנשים במקום לצוותים מצטברות, ואחרי שנה אף אחד לא יודע מי יכול מה. כלל מועיל: צוותים בלבד, בדיקה תקופתית, ולפחות שני owners.

## איפה זה בפרויקט

הפרויקט יושב על חשבון אישי, ולכן יש בו בעלים אחד ו-`CODEOWNERS` עם שורה אחת: `* @adiredri`. שיעור m55-l1 מסביר מה היה משתנה בארגון.
