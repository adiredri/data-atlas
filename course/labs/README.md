# מעבדות הרחבה של Data Atlas

מעבדה היא תרגיל שמוסיף לפרויקט יכולת שחסרה בו, כך שנושא כמו Kafka או ML לא נשאר תיאוריה. המעבדות כאן **לא משנות** את קוד הצינור
(`src/`, `resources/`, `infra/`). הן יושבות ב-`course/labs/`, ולכל אחת יש פתרון לדוגמה בתיקיית `reference/` ובדיקת pytest.
הבדיקות רצות על ספרייה סטנדרטית בלבד (`pytest` ו-`pyyaml` מספיקות), ובברירת מחדל על הפתרון לדוגמה, ולכן הן עוברות בשיבוץ נקי.
כדי לבדוק את העבודה שלכם, מצביעים עליה במשתנה סביבה.

| מעבדה | מודול | מה עושים | פקודת בדיקה |
|---|---|---|---|
| 14. מקור תשלומים בזמן אמת | m14 | יומן אירועים עם מחיצות, צרכן אידמפוטנטי, רשימת dead letters וחלונות עם watermark | `python -m pytest course/labs/streaming/lab14_payment_stream/test_lab14.py -q` |
| 15. שלב Event Hubs ב-Azure | m15 | משאבי Terraform עם הרשאה מינימלית, ו-ADR עם חלופות | `python -m pytest course/labs/azure/lab15_event_hubs_stage/test_lab15.py -q` |
| 16. חיזוי סיכון chargeback | m16 | features בלי דליפה, תווית, פיצול לפי זמן, קו בסיס ומדדים | `python -m pytest course/labs/ml/lab16_chargeback_risk/test_lab16.py -q` |
| 17. חבילת סיפור לראיון | m17 | שורות קורות חיים וסיפורי STAR שכל טענה בהם נתמכת בקובץ | `python -m pytest course/labs/career/lab17_story_pack/test_lab17.py -q` |

מעבדות מודול 45 (ארכיטקט פתרונות AI) נמצאות ב-`course/labs/ai/`.
מעבדות מודול 50 (Git ו-GitHub, שמונה מעבדות על Git אמיתי) נמצאות ב-`course/labs/git/`, ופקודת הבדיקה היא `python -m pytest course/labs/git/test_lab50.py -q`.
מעבדות מודול 55 (GitHub כפלטפורמה: ביקורת workflows, CODEOWNERS, מטריצות, OIDC ותגיות) נמצאות ב-`course/labs/github/`, ופקודת הבדיקה היא `python -m pytest course/labs/github/test_lab55.py -q`. `python course/labs/github/audit.py` מדפיס ממצאים על המאגר ועל הפלטפורמה הנעולה.
מעבדה 53 (פירוק מערכת קיימת והצגה להנהלה, מודול 53) נמצאת ב-`course/labs/systems/lab53_teardown/`, ופקודת הבדיקה היא `python -m pytest course/labs/systems/lab53_teardown/test_lab53.py -q`.

## כללי כנות

- הבדיקות מוכיחות **מבנה והתנהגות שאפשר להריץ**. הן לא מוכיחות ש-Kafka אמיתי יעבוד, ש-`terraform apply` יצליח, או שמודל טוב על נתונים אמיתיים.
- כל הנתונים במעבדות הם **בדויים**. המספרים ב-README ובשיעורים אומרים משהו על התהליך ועל הנתונים המדומים בלבד.
- שום מעבדה לא מוסיפה שירות בתשלום. הקוד של מעבדות 14, 16 ו-17 רץ מקומית, ו-Terraform של מעבדה 15 לא מופעל.
מעבדת מודול 81 (בניית תוכנת אינטרנט: צד קדמי וצד אחורי) נמצאת ב-`course/labs/web/`, ופקודת הבדיקה היא `python -m pytest course/labs/web/test_lab81.py -q`. היא בנויה מספריית הסטנדרט בלבד ובודקת, בין היתר, ניגודיות WCAG, debounce, מטמון HTTP, JWT, CORS ו-N+1.
מעבדת מודול 39 (PySpark על Databricks Free Edition, קריאה בלבד) נמצאת ב-`course/labs/pyspark/`, ופקודת הבדיקה היא `python -m pytest course/labs/pyspark/test_lab39.py -q`.
