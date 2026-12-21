## מה זה

סריקה סטטית של קוד ב-GitHub. היא מנתחת את המקור ומדווחת על פגיעויות אפשריות בלשונית Security של המאגר, ואפשר להציג את הממצאים גם על ה-pull request. הכלי המובנה הוא CodeQL, ואפשר להעלות תוצאות של כלי אחר בפורמט SARIF.

## מתי משתמשים

בקוד שמטפל בקלט חיצוני: שירותי API, פונקציות Edge, ובקבצי workflow עצמם. מפעילים בלחיצה ("default setup"), או כותבים workflow משלכם ("advanced setup") כשצריך שליטה בשפות ובבנייה.

## דוגמה

```yaml
# illustrative example: advanced setup, shortened
on:
  pull_request: {branches: [main]}
  schedule: [{cron: "17 3 * * 1"}]
permissions: {security-events: write, contents: read}
jobs:
  analyze:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4
      - uses: github/codeql-action/init@v3
        with: {languages: javascript-typescript}
      - uses: github/codeql-action/analyze@v3
```

## חלופות

כלים של צד שלישי כמו Semgrep או SonarQube (תוצאות ב-SARIF), lint אבטחתי בשפה, וסקירת אבטחה אנושית.

## עלות ומורכבות

לפי התיעוד, CodeQL חינמי למאגרים ציבוריים, ובמאגר פרטי דורש רישיון GitHub Code Security. המורכבות: false positives ועייפות התראות, ולכן מוסיפים בעלים ומסננים לפי חומרה.

## איפה זה בפרויקט

אין workflow של code scanning בשני המאגרים נכון ל-21.12.2026. אפשר להפעיל אותו בחינם כי המאגרים ציבוריים, והוא היה מכסה את פונקציית ה-Edge של האתר ואת ה-workflows.
