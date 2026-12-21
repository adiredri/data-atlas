## מה זה

מניפסט הוא תיאור הצהרתי: לא "הרץ שני פודים" אלא "אני רוצה שיהיו שני פודים של התמונה הזאת". לכל אובייקט יש `apiVersion`, `kind`, `metadata` ו-`spec`, והבקר של Kubernetes מקרב את המצב בפועל למצב המתואר.

## מתי משתמשים

תמיד כשפורסים ל-Kubernetes, בדרך כלל דרך git ו-CI. טעויות נפוצות שאפשר לתפוס לפני הפריסה: selector שלא תואם, תמונה עם `latest`, חוסר requests ו-limits, פוד שרץ כ-root וסוד בקובץ.

## דוגמה

```yaml
# illustrative example
apiVersion: apps/v1
kind: Deployment
metadata: {name: commissions-api}
spec:
  replicas: 2
  selector: {matchLabels: {app: commissions-api}}
  template:
    metadata: {labels: {app: commissions-api}}
    spec:
      containers:
        - name: api
          image: ghcr.io/example/commissions-api:1.4.2
```

## חלופות

Helm ו-Kustomize מייצרים מניפסטים מתבנית. כלים כמו `kubeconform`, `kube-linter` ו-OPA/Kyverno בודקים אותם לפני ואחרי הפריסה.

## עלות ומורכבות

YAML מקבל כל שגיאת הזחה בשקט, והרבה שגיאות מתגלות רק בהרצה. בדיקה אוטומטית ב-CI חוסכת את רובן. הסימולטור של האתר בודק חלק מהכללים האלה אך אינו מחליף את בדיקות האשכול עצמו.

## איפה זה בפרויקט

הפלטפורמה רצה על Databricks ולא על Kubernetes, ולכן המניפסטים באתר הם תרגול בלבד: הסימולטור `cloud-k8s` ובעיות הזירה `cloud-029` עד `cloud-035`.
