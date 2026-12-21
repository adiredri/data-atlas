## מה זה

תהליך עבודה לתרומה למאגר שאין לכם הרשאת כתיבה אליו. עושים fork, כלומר עותק אישי תחת החשבון שלכם. משכפלים אותו, פותחים ענף, דוחפים אליו, ופותחים pull request אל המאגר המקורי. הבעלים מחליט אם למזג.

## מתי משתמשים

בתרומה לפרויקט קוד פתוח ובמאגרים שבהם רק חלק מהאנשים מורשים לכתוב. בתוך צוות שיש לו הרשאת כתיבה עובדים בענפים, שהם פשוטים יותר.

## דוגמה

```bash
gh repo fork acme/data-platform --clone
git remote -v                      # origin = your fork, upstream = the original
git fetch upstream
git switch -c fix-typo upstream/main
git push -u origin fix-typo
gh pr create --repo acme/data-platform --fill
```

## חלופות

ענף במאגר עצמו (עם הרשאת כתיבה), `git format-patch` ושליחת תיקון במייל כמו בפרויקט הליבה של לינוקס, או merge request בין מאגרים ב-GitLab.

## עלות ומורכבות

צריך לשמור את ה-fork מסונכרן (`fetch upstream` ואז `rebase`). הסיכון האבטחתי הוא ב-workflows שרצים על pull requests מ-fork: `pull_request` בטוח כי אין לו סודות, ו-`pull_request_target` מסוכן אם מריצים בו את הקוד של ה-PR. מדצמבר 2026 GitHub חוסמת אותו כברירת מחדל במאגרים ציבוריים.

## איפה זה בפרויקט

הפרויקט לא משתמש ב-fork: יש הרשאת כתיבה, ו-workflow `bump-platform-pin` פותח pull request מענף באותו מאגר. הכלל ב-`CLAUDE.md` שלא עורכים את `platform-src/` הוא אותו רעיון: שינוי עושים אצל הבעלים.
