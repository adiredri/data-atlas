import { BookOpen, Clock, Database, GitBranch, History, ListChecks, Network, Route, type LucideIcon } from 'lucide-react';
import { AppLink, Callout, CardShell, Chip, IconEnter, IsoNode, StatTile } from '@/ui';
import { HubPage, Section } from './HubFrame';
import { LAYERS } from './lib';

const ICONS: Record<string, [LucideIcon, string]> = {
  '/hub/story': [Route, 'bg-sys-blue'],
  '/hub/architecture': [Network, 'bg-sys-indigo'],
  '/hub/day': [Clock, 'bg-sys-orange'],
  '/hub/tables': [Database, 'bg-sys-teal'],
  '/hub/lineage': [GitBranch, 'bg-sys-purple'],
  '/hub/jobs': [ListChecks, 'bg-sys-green'],
  '/hub/adrs': [BookOpen, 'bg-sys-pink'],
  '/hub/history': [History, 'bg-sys-red'],
};

const PARTS = [
  { to: '/hub/story', title: 'מסלול של שקל עמלה', text: 'הסיפור העסקי: איך עסקת ביטוח הופכת לשקל שמגיע לסוכן, ומה יכול להשתבש בדרך.' },
  { to: '/hub/architecture', title: 'ארכיטקטורה', text: 'תרשים חי של כל החלקים. לחץ על חלק כדי לראות מה הוא עושה, באיזה קוד, ולמה בחרנו בו.' },
  { to: '/hub/day', title: 'יום בחיי הצינור', text: 'ציר זמן של ערב אחד, מ־19:30 ועד שער האיכות, ומה קורה כשמשהו נופל.' },
  { to: '/hub/tables', title: 'קטלוג הטבלאות', text: 'כל טבלה עם הגרעין שלה, המפתח, העמודות, בדיקות האיכות ושורות לדוגמה.' },
  { to: '/hub/lineage', title: 'שושלת הנתונים', text: 'בחר טבלה וראה מאיפה כל עמודה בה הגיעה, ומי תלוי בה.' },
  { to: '/hub/jobs', title: 'משימות ו־jobs', text: 'גרף התלויות של כל job, עם ניסיונות חוזרים, תנאים ופיזור.' },
  { to: '/hub/adrs', title: 'החלטות ארכיטקטוניות', text: 'כל ה־ADRs בעברית: מה הוחלט, מה נדחה ולמה.' },
  { to: '/hub/history', title: 'היסטוריית הפרויקט', text: 'מפרויקט פתוח בשלב 0 ועד מערכת מרובת מקורות: PR אחרי PR.' },
];

export default function HubHome() {
  return (
    <HubPage title="הפרויקט: צינור עמלות סוכני ביטוח" lead="כל מה שבנינו, מוסבר מהקוד עצמו. הדפים כאן נוצרים אוטומטית מהמאגר, כך שהם תמיד מתארים את מה שבאמת רץ.">
      {(d) => (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile compact value={d.tables.filter((t) => t.layer !== 'serving').length} label="טבלאות בצינור" hint="Bronze, Silver, Gold" />
            <StatTile compact value={d.tables.filter((t) => t.layer === 'serving').length} label="תצוגות הגשה" hint="חשופות לאנליסטים" />
            <StatTile compact value={d.jobs.length} label="jobs ו־pipelines" />
            <StatTile compact value={d.adrs.length} label="החלטות מתועדות" />
          </div>

          <Section id="guides" title="איפה להתחיל" hint="מסלולי קריאה לפי מי שאתה היום. כל שלב הוא קישור.">
            <div className="grid gap-3 lg:grid-cols-3">
              {d.guides.map((g) => (
                <CardShell key={g.id} className="gap-3">
                  <h3 className="text-md font-semibold"><IsoNode>{g.title}</IsoNode></h3>
                  <p className="text-sm text-t2"><IsoNode>{g.audience}</IsoNode></p>
                  <ol className="m-0 grid list-decimal gap-1.5 ps-5 text-sm">
                    {g.steps.map((s) => (
                      <li key={s.to}>
                        <AppLink to={s.to} className="text-pri-ink"><IsoNode>{s.label}</IsoNode></AppLink>
                      </li>
                    ))}
                  </ol>
                </CardShell>
              ))}
            </div>
          </Section>

          <Section id="layers" title="ארבע שכבות" hint="הנתונים עוברים משכבה לשכבה, וכל שכבה מבטיחה משהו אחר.">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {LAYERS.map((l) => (
                <CardShell key={l.id} to={`/hub/tables?layer=${l.id}`} strip={l.domain}>
                  <div className="flex items-center justify-between gap-2">
                    <b className="font-latin text-md" dir="ltr">{l.label}</b>
                    <Chip>{d.tables.filter((t) => t.layer === l.id).length} טבלאות</Chip>
                  </div>
                  <p className="text-sm text-t2"><IsoNode>{l.blurb}</IsoNode></p>
                </CardShell>
              ))}
            </div>
          </Section>

          <Section id="parts" title="מה יש כאן">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {PARTS.map((p) => {
                const [Icon, tone] = ICONS[p.to] ?? [Route, 'bg-sys-blue'];
                return (
                  <CardShell key={p.to} to={p.to} className="flex-row items-center gap-3 !rounded-2xl">
                    <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-xl text-on-sys ${tone}`}>
                      <Icon className="size-6" />
                    </span>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <h3 className="text-md font-semibold"><IsoNode>{p.title}</IsoNode></h3>
                      <p className="text-sm text-t2"><IsoNode>{p.text}</IsoNode></p>
                    </span>
                    <IconEnter className="size-5 shrink-0 text-t3" />
                  </CardShell>
                );
              })}
            </div>
          </Section>

          <Callout kind="repo" title="הכול נוצר מהקוד">
            הקטלוג נבנה על ידי python -m tools.course_ci.hub: הוא קורא את קוד ה־Python, את הגדרות ה־jobs ואת ה־ADRs, ומשלים סכמות ושורות לדוגמה מהרצה אמיתית של הצינור על נתונים קטנים. רק הסיפור וההסברים בעברית נכתבו ביד.
          </Callout>
        </>
      )}
    </HubPage>
  );
}
