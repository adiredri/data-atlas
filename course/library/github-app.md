## מה זה

אפליקציה שמותקנת על ארגון או על מאגרים מסוימים, עם זהות והרשאות משלה. היא מנפיקה אסימוני התקנה קצרי מועד שמשמשים לקריאות ל-API ולפעולות Git. היא פועלת כבוט ולא כאדם, ולכן העזיבה של עובד אינה שוברת אותה.

## מתי משתמשים

לאוטומציה שפועלת בשם הארגון: בוט שמוסיף פריטים ללוח Projects, שמפרסם תגובות, או workflow שפותח pull requests ומפעיל workflows אחרים (ש-`GITHUB_TOKEN` לא מפעיל). גם כשצריך הרשאות מדויקות שאין ל-`GITHUB_TOKEN`.

## דוגמה

```
# illustrative example: a bot that adds issues to an organisation project
App permissions : Issues: read, Projects: read and write
Installed on    : acme/data-platform, acme/dbt-models
Token lifetime  : short, requested per run
```

## חלופות

`GITHUB_TOKEN`, אסימון fine-grained של אדם, deploy key, ו-OIDC לענן.

## עלות ומורכבות

חינמית, אבל צריך ליצור את האפליקציה, לשמור את המפתח הפרטי שלה כסוד, ולבקש אסימונים בקוד או בפעולה מוכנה. זה יותר הקמה מ-PAT, ובתמורה אין קשר לאדם ויש הרשאות מצומצמות.

## איפה זה בפרויקט

אין אפליקציה כזו בפרויקט. ה-workflow `bump-platform-pin` משתמש ב-`GITHUB_TOKEN` שלו. אם הוא היה צריך להפעיל CI על ה-pull request שהוא פותח, GitHub App הייתה הפתרון.
