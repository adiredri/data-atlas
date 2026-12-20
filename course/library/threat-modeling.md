## מה זה

מידול איומים הוא תרגיל קצר בזמן התכנון שבו שואלים ארבע שאלות: על מה אנחנו עובדים, מה יכול להשתבש, מה נעשה בנידון, והאם עשינו מספיק. משרטטים את המערכת כתרשים זרימת נתונים, מסמנים גבולות אמון (איפה נתון עובר מגורם אחד לאחר), ובודקים כל רכיב וכל חץ מול רשימת איומים.

## מתי משתמשים

בכל פיצ'ר חדש שנוגע בהרשאות, בנתונים רגישים, באינטגרציה עם גורם חיצוני או בכסף. מתאים לפגישה של 45 דקות עם ארכיטקט, מפתח ואיש אבטחה. התוצר הוא רשימת איומים עם בקרה לכל אחד (או החלטה מודעת לקבל סיכון), והוא נשמר ליד ה-ADR.

## דוגמה

STRIDE היא רשימת בדיקה נפוצה: Spoofing (התחזות), Tampering (שינוי), Repudiation (הכחשה), Information disclosure (דליפת מידע), Denial of service (מניעת שירות) ו-Elevation of privilege (העלאת הרשאות).

```text
# illustrative example: one arrow in the diagram
browser --> API   "submit a payment approval"
S: can someone pretend to be the approver?   -> sign-in + session check
T: can the amount be changed in transit?      -> TLS, server-side validation
R: can the approver deny approving?           -> audit log with user and time
I: does the error page leak internals?        -> generic errors
D: can one client flood the endpoint?         -> rate limit
E: can a regular agent call the admin path?   -> role check on the server
```

## חלופות

מסגרות אחרות כוללות PASTA ו-LINDDUN (פרטיות), עצי תקיפה וסקירות מבוססות OWASP. אפשר גם להסתפק בסקירת קוד אבטחתית, אבל היא תופסת רק מה שכבר נכתב.

## עלות ומורכבות

התרגיל זול יחסית, אבל רק אם נשארים ממוקדים: מודל של כל המערכת בבת אחת לא נגמר. עושים אותו לכל שינוי משמעותי וחוזרים אליו כשהארכיטקטורה משתנה. הסכנה היא לעשות אותו פעם אחת, לשים בתיקייה ולשכוח.

## איפה זה בפרויקט

בפלטפורמה גבולות האמון הם ההפרדה בין שכבות הנתונים והגישה אליהן דרך תצוגות מוגבלות (`docs/adr/0010-governance-serving-views.md`), והסודות יושבים רק בסביבות של GitHub. באתר, ההרשאות נאכפות בצד השרת, בכללי אבטחה ברמת השורה של Supabase שמוגדרים במיגרציות ב-`backend/supabase/migrations`, ולא בקוד הדפדפן.
