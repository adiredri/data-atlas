## מה זה

סוג של personal access token שמוגבל למאגרים שבחרתם ולהרשאות מדויקות לכל יכולת, ויש לו תפוגה. ארגון יכול לדרוש אישור לכל אסימון כזה. הוא בא במקום אסימון classic, שרחב בהרבה ואין לו דרישת תפוגה.

## מתי משתמשים

לכל סקריפט או כלי שמדבר עם GitHub בשם אדם ואין חלופה טובה יותר. אם מדובר באוטומציה של ארגון, GitHub App עדיפה, ובפריסה לענן עדיף OIDC.

## דוגמה

```
# illustrative example: a token for a release script
Repository access : only acme/data-platform
Permissions       : Contents: read and write, Pull requests: read
Expiration        : 30 days
```

## חלופות

אסימון classic, GitHub App, deploy key, `GITHUB_TOKEN` של ה-workflow, ו-OIDC לענן.

## עלות ומורכבות

חינמי. המחיר הוא ניהול: אסימון פג, וצריך לחדש ולשמור אותו כסוד. יש גם פערים בכיסוי, למשל גישה ל-Packages, ולכן לפעמים עדיין נשאר classic. כדאי לבדוק זאת בתיעוד הנוכחי.

## איפה זה בפרויקט

הפריסה ל-Databricks ב-`dev` משתמשת באסימון של Databricks בסוד של הסביבה, בתוקף 90 יום (ADR 0005). זה אותו עיקרון בצד Databricks: אסימון עם תפוגה בסביבה, כקיצור דרך שהצוות מצהיר עליו.
