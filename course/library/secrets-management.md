## מה זה

ניהול סודות (secrets management) הוא שמירה מאובטחת של סיסמאות, טוקנים ומפתחות, והעברתם לקוד בזמן ריצה בלי לכתוב אותם בקוד או בקובץ בריפו.

## מתי משתמשים

בכל אפליקציה שמתחברת לשירות חיצוני. סוד שנכנס ל-git נחשב חשוף, וצריך להחליף אותו.

## דוגמה

```yaml
# illustrative example
env:
  DATABRICKS_TOKEN: ${{ secrets.DATABRICKS_TOKEN_DEV }}
```

## חלופות

קובצי `.env` מקומיים (לפיתוח בלבד), Key Vault או Secrets Manager בענן, וזהות מנוהלת (managed identity) שלא דורשת סוד בכלל.

## עלות ומורכבות

סוד שפג ולא הוחלף שובר ייצור. צריך תוכנית רוטציה ואזהרה על פקיעה.

## איפה זה בפרויקט

`.github/workflows/cd-databricks.yml` קורא את `DATABRICKS_HOST_DEV` ו-`DATABRICKS_TOKEN_DEV` מ-GitHub secrets, ולא מהריפו. ב-`infra/terraform/main.tf` מוגדר Key Vault לסודות של Databricks.
