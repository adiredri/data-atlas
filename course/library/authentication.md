## מה זה

אימות (authentication) בודק מי אתה: סיסמה, קוד חד-פעמי, טביעת אצבע או טוקן. הוא עונה על השאלה 'מי זה', ולא על 'מה מותר לו'.

## מתי משתמשים

בכל כניסה למערכת. משלימים אותו ב-MFA כשמדובר בנתונים רגישים.

## דוגמה

```python
# illustrative example
session = supabase.auth.sign_in_with_password({'email': email, 'password': pw})
token = session.session.access_token
```

## חלופות

SSO דרך ספק זהות (Microsoft Entra ID, Google), מפתחות API לשירות-לשירות, וזהות מנוהלת בענן.

## עלות ומורכבות

סיסמאות נשחקות. עדיף להעביר את האחריות לספק זהות ולחייב MFA.

## איפה זה בפרויקט

הפרויקט מתחבר ל-Databricks עם טוקן מ-GitHub secrets (`cd-databricks.yml`). באתר הזה האימות נעשה ב-Supabase Auth, בהגדרות `backend/supabase/config.toml`.
