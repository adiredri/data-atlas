import { BookOpen, ChevronDown, Eye, Clock, Database, GitBranch, History, ListChecks, Network, Route, type LucideIcon } from 'lucide-react';
import { AppLink, Chip, IsoNode, Ltr } from '@/ui';
import { Panel } from '@/ui/Panel';
import { HubPage, LayerBadge } from './HubFrame';
import { LAYERS } from './lib';
import type { HubData } from './types';

const PARTS: Array<{ to: string; title: string; Icon: LucideIcon; tone: string }> = [
  { to: '/hub/story', title: 'מסלול של שקל עמלה', Icon: Route, tone: 'bg-sys-blue' },
  { to: '/hub/architecture', title: 'ארכיטקטורה', Icon: Network, tone: 'bg-sys-indigo' },
  { to: '/hub/day', title: 'יום בחיי הצינור', Icon: Clock, tone: 'bg-sys-orange' },
  { to: '/hub/tables', title: 'קטלוג הטבלאות', Icon: Database, tone: 'bg-sys-teal' },
  { to: '/hub/lineage', title: 'שושלת הנתונים', Icon: GitBranch, tone: 'bg-sys-purple' },
  { to: '/hub/jobs', title: 'משימות ו־jobs', Icon: ListChecks, tone: 'bg-sys-green' },
  { to: '/hub/adrs', title: 'החלטות', Icon: BookOpen, tone: 'bg-sys-pink' },
  { to: '/hub/history', title: 'היסטוריה', Icon: History, tone: 'bg-sys-red' },
];

const BAR: Record<string, string> = { bronze: 'bg-sys-orange', silver: 'bg-t3', gold: 'bg-sys-yellow', serving: 'bg-sys-green' };

function Big({ value, label, Icon, tone, tint }: { value: number; label: string; Icon: LucideIcon; tone: string; tint: string }) {
  return (
    <div className={`grid min-w-0 justify-items-center gap-1.5 rounded-lg border border-bd px-3 py-4 text-center shadow-1 ${tint}`}>
      <span aria-hidden="true" className={`grid size-10 place-items-center rounded-xl text-on-sys ${tone}`}><Icon className="size-5" /></span>
      <b className="text-3xl font-semibold leading-none tabular-nums [direction:ltr]">{value}</b>
      <span className="text-sm font-semibold text-t2">{label}</span>
    </div>
  );
}

function Dashboard({ d }: { d: HubData }) {
  const perLayer = LAYERS.map((l) => ({ ...l, n: d.tables.filter((t) => t.layer === l.id).length }));
  const max = Math.max(1, ...perLayer.map((l) => l.n));
  const scheduled = d.jobs.filter((j) => j.schedule?.time).sort((a, b) => (a.schedule?.time ?? '').localeCompare(b.schedule?.time ?? ''));
  const done = d.phases.filter((p) => p.status === 'done').length;
  const latest = [...d.history].sort((a, b) => b.date.localeCompare(a.date) || b.pr - a.pr).slice(0, 3);
  const columns = d.tables.reduce((n, t) => n + t.columns.filter((c) => !c.lineage).length, 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Big value={d.tables.filter((t) => t.layer !== 'serving').length} label="טבלאות בצינור" Icon={Database} tone="bg-sys-teal" tint="bg-pri-s" />
        <Big value={d.tables.filter((t) => t.layer === 'serving').length} label="תצוגות הגשה" Icon={Eye} tone="bg-sys-green" tint="bg-ok-s" />
        <Big value={d.jobs.length} label="jobs ו־pipelines" Icon={ListChecks} tone="bg-sys-orange" tint="bg-warn-s" />
        <Big value={d.adrs.length} label="החלטות מתועדות" Icon={BookOpen} tone="bg-sys-pink" tint="bg-bad-s" />
      </div>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          <Panel title="איפה להתחיל" icon={<Route />} info="מסלולי קריאה לפי מי שאתה היום. כל שלב הוא קישור.">
            <div className="grid gap-4">
              {d.guides.map((g) => (
                <section key={g.id} className="grid gap-1.5">
                  <h3 className="text-base font-semibold"><IsoNode>{g.title}</IsoNode></h3>
                  <p className="text-sm text-t2"><IsoNode>{g.audience}</IsoNode></p>
                  <ol className="m-0 grid list-decimal gap-1 ps-5 text-sm">
                    {g.steps.map((s) => (
                      <li key={s.to}><AppLink to={s.to} className="text-pri-ink"><IsoNode>{s.label}</IsoNode></AppLink></li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          </Panel>
          <Panel title="התקדמות הפרויקט" icon={<History />} info="כל שלב נסגר ב־PR. כאן השלבים שהושלמו והשינויים האחרונים." actions={<AppLink to="/hub/history" className="text-sm font-semibold no-underline">היסטוריה</AppLink>}>
            <div className="grid gap-3">
              <div className="flex items-center gap-2">
                <b className="text-md tabular-nums">{done}/{d.phases.length}</b>
                <span className="text-sm text-t2">שלבים הושלמו</span>
              </div>
              <div role="img" aria-label={`${done} מתוך ${d.phases.length} שלבים הושלמו`} className="flex gap-1">
                {d.phases.map((p) => <span key={p.id} title={p.title} className={`h-2 flex-1 rounded-full ${p.status === 'done' ? 'bg-ok' : 'bg-fill-2'}`} />)}
              </div>
              <ul className="m-0 grid list-none gap-2 p-0">
                {latest.map((h) => (
                  <li key={h.pr} className="grid gap-0.5 border-t border-bd pt-2">
                    <span className="text-sm font-semibold"><IsoNode>{h.title}</IsoNode></span>
                    <span className="text-xs text-t2"><Ltr>PR #{h.pr}</Ltr> · <span dir="ltr">{h.date}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>
        <div className="grid min-w-0 gap-4">
          <Panel title="הצינור בקצרה" icon={<Network />} info="הנתונים עוברים משכבה לשכבה, וכל שכבה מבטיחה משהו אחר. האורך של הפס הוא מספר הטבלאות בשכבה." actions={<AppLink to="/hub/architecture" className="text-sm font-semibold no-underline">לתרשים</AppLink>}>
            <ol className="m-0 grid list-none gap-3 p-0">
              {perLayer.map((l, i) => (
                <li key={l.id} className="grid gap-1.5">
                  <AppLink to={`/hub/tables?layer=${l.id}`} className="grid gap-1.5 text-t1 no-underline">
                    <span className="flex items-center gap-2">
                      <LayerBadge layer={l.id} />
                      <span className="min-w-0 flex-1 truncate text-sm text-t2"><IsoNode>{l.blurb}</IsoNode></span>
                      <b className="text-sm tabular-nums">{l.n}</b>
                    </span>
                    <span aria-hidden="true" className="block h-2 rounded-full bg-fill-2">
                      <span className={`block h-full rounded-full ${BAR[l.id]}`} style={{ width: `${Math.max(6, (l.n / max) * 100)}%` }} />
                    </span>
                  </AppLink>
                  {i < perLayer.length - 1 && <ChevronDown aria-hidden="true" className="size-4 justify-self-center text-t3" />}
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title="לוח הזמנים היומי" icon={<Clock />} info="השעות לפי אזור הזמן של ישראל. ה־jobs מופעלים לפי לוח זמנים, והצינור מתחיל רק אחרי שהמקורות נחתו." actions={<AppLink to="/hub/day" className="text-sm font-semibold no-underline">יום בחיי הצינור</AppLink>}>
            <ol className="m-0 grid list-none gap-2.5 p-0">
              {scheduled.map((j) => (
                <li key={j.id}>
                  <AppLink to={`/hub/job/${j.id}`} className="flex items-center gap-3 rounded-md bg-fill px-3 py-2 text-t1 no-underline hover:bg-fill-2">
                    <b className="w-12 text-md tabular-nums [direction:ltr]">{j.schedule?.time}</b>
                    <span className="grid min-w-0 flex-1">
                      <Ltr mono className="truncate text-sm font-semibold">{j.name}</Ltr>
                      <span className="truncate text-xs text-t2"><IsoNode>{j.summary ?? j.description}</IsoNode></span>
                    </span>
                    <Chip tone="ok" dot>{j.tasks.length === 1 ? 'משימה אחת' : `${j.tasks.length} משימות`}</Chip>
                  </AppLink>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
        <Panel title="מה יש כאן" info={`הקטלוג נבנה על ידי python -m tools.course_ci.hub: הוא קורא את קוד ה־Python, את הגדרות ה־jobs ואת ה־ADRs, ומשלים סכמות ושורות לדוגמה מהרצה אמיתית של הצינור. רק הסיפור וההסברים בעברית נכתבו ביד. כרגע ${columns} עמודות בקטלוג.`} infoLabel="איך זה נוצר">
          <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 lg:grid-cols-4">
            {PARTS.map(({ to, title, Icon, tone }) => (
              <li key={to}>
                <AppLink to={to} className="flex min-h-ctl items-center gap-2 rounded-md bg-fill px-2.5 py-2 text-sm font-semibold text-t1 no-underline hover:bg-fill-2">
                  <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-md text-on-sys ${tone}`}><Icon className="size-4" /></span>
                  <span className="min-w-0"><IsoNode>{title}</IsoNode></span>
                </AppLink>
              </li>
            ))}
          </ul>
        </Panel>
    </>
  );
}

export default function HubHome() {
  return (
    <HubPage dashboard title="הפרויקט: צינור עמלות סוכני ביטוח" phoneTitle="הפרויקט">
      {(d) => <Dashboard d={d} />}
    </HubPage>
  );
}
