/*
  A local, rule-based check of a task brief for an AI agent (widget `ai-task-brief`). No model and no network: it looks for the
  parts that are missing or too thin to act on. It cannot judge whether the content is right, and the widget says so.
*/

export const FIELDS = ['goal', 'context', 'limits', 'done', 'checks'] as const;
export type Field = (typeof FIELDS)[number];
export type Brief = Record<Field, string>;

export const EMPTY: Brief = { goal: '', context: '', limits: '', done: '', checks: '' };

export const FIELD_LABEL: Record<Field, string> = {
  goal: 'מטרה',
  context: 'הקשר',
  limits: 'גבולות',
  done: 'הגדרת סיום',
  checks: 'איך בודקים',
};

export const FIELD_HINT: Record<Field, string> = {
  goal: 'מה צריך להשתנות ולשם מה',
  context: 'קבצים, נתונים, מה כבר ניסיתם',
  limits: 'מה לא נוגעים בו ומה דורש אישור',
  done: 'איך נראה "גמור", במספר או בבדיקה',
  checks: 'איזו פקודה או צפייה מוכיחה את זה',
};

export type Level = 'ok' | 'weak' | 'missing';

export interface Finding {
  field: Field;
  level: Level;
  note: string;
}

const VAGUE = /(לשפר|לסדר|לטפל|לתקן קצת|improve|clean ?up|fix stuff|make it better)/i;
const BOUNDARY = /(^|\s)(לא|אל|בלי|רק|אסור|ללא|no|not|never|only|without)(\s|$|:)|don't/i;
const MEASURE = /[0-9]|`|בדיק|test|pytest|ירוק|עובר/i;
const RUNNABLE = /`|pytest|npm|sql|select|בדיק|test|צילום|פקודה|הריצ|להריץ|לפתוח/i;

function judge(field: Field, raw: string): Finding {
  const text = raw.trim();
  if (!text) return { field, level: 'missing', note: 'חסר לגמרי' };
  if (text.length < 15) return { field, level: 'weak', note: 'קצר מדי כדי לפעול לפיו' };
  if (field === 'goal' && VAGUE.test(text) && !/[0-9]/.test(text)) return { field, level: 'weak', note: 'פועל כללי בלי תוצאה מדידה' };
  if (field === 'context' && !/[`./_]|[0-9]/.test(text)) return { field, level: 'weak', note: 'אין שם של קובץ, טבלה או מספר' };
  if (field === 'limits' && !BOUNDARY.test(text)) return { field, level: 'weak', note: 'לא נאמר מה אסור או מה מחוץ לתחום' };
  if (field === 'done' && !MEASURE.test(text)) return { field, level: 'weak', note: 'אין מספר או בדיקה שאפשר לאמת' };
  if (field === 'checks' && !RUNNABLE.test(text)) return { field, level: 'weak', note: 'אין פקודה, בדיקה או צפייה לביצוע' };
  return { field, level: 'ok', note: 'יש' };
}

export function checkBrief(brief: Brief): Finding[] {
  return FIELDS.map((f) => judge(f, brief[f]));
}

export interface Example {
  id: string;
  title: string;
  bad: Brief;
  good: Brief;
}

export const EXAMPLES: Example[] = [
  {
    id: 'report',
    title: 'הדוח איטי',
    bad: { ...EMPTY, goal: 'לשפר את הדוח' },
    good: {
      goal: 'זמן הטעינה של דוח העמלות החודשי ירד מ-90 שניות ל-15, כדי שהכספים יוכלו לסגור חודש',
      context: 'הדוח קורא את `agent_commission_summary`. ניסינו להוסיף מסנן חודש ולא עזר',
      limits: 'לא לשנות את הגדרת "עמלה נטו" ולא לגעת בצנרת. שינוי סכמה דורש אישור',
      done: 'אותם סכומים כמו קודם, וזמן טעינה מתחת ל-15 שניות בשלוש הרצות',
      checks: 'השוואת סכומים ב-`SELECT` לפי חודש ומדידת זמן ההרצה',
    },
  },
  {
    id: 'bug',
    title: 'יש באג בתשלומים',
    bad: { ...EMPTY, goal: 'לתקן את הבאג', context: 'משהו לא מסתדר בתשלומים' },
    good: {
      goal: 'תשלום שמגיע באיחור של יום ייספר בחודש שבו בוצע ולא בחודש שבו נקלט',
      context: 'קובץ `payments` מ-3 בדצמבר: 14 שורות עם `payment_date` של נובמבר. הלוגיקה ב-`commissions_pipeline`',
      limits: 'רק שכבת Silver. אסור להריץ backfill ואסור לפרוס בלי אישור',
      done: '14 השורות מופיעות בנובמבר, ובדיקה חדשה שנכשלה לפני התיקון עוברת',
      checks: '`pytest tests/unit -q` ושאילתת ספירה לפי חודש',
    },
  },
  {
    id: 'docs',
    title: 'תכתוב תיעוד',
    bad: { ...EMPTY, goal: 'תכתוב תיעוד', limits: 'שיהיה טוב' },
    good: {
      goal: 'מדריך תורן שמסביר מה עושים כשהריצה של 20:00 נכשלת, לאדם שלא בנה את המערכת',
      context: 'שלושת הכשלים האחרונים ביומן, והקובץ `docs/daily_operations_he.md`',
      limits: 'עד 2 עמודים, בלי סודות ובלי כתובות פנימיות, לא לשנות קוד',
      done: 'אנליסט מבצע את 6 הצעדים בסביבת הפיתוח בלי לשאול שאלה',
      checks: 'להריץ כל פקודה שבמדריך ולסמן את הפלט הצפוי',
    },
  },
];
