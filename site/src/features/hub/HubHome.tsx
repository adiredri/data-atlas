import { useState, type ReactNode } from 'react';
import { ArrowLeft, BookOpen, ChevronLeft, Clock, History, LayoutGrid, ListChecks, Network, Server, Flag } from 'lucide-react';
import { AppLink, IsoNode, Ltr, ProgressRing, SegmentedControl } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { CardRow, IconCard, StatCard } from '@/ui/IconCard';
import { NavTile, type Tone } from '@/ui/shell/Nav';
import { Box, HubPage, layerMark, seenHubPages } from './HubFrame';
import { LAYERS } from './lib';
import type { HubData } from './types';

/** The short name of each reading guide for the switch on top of "where to start". */
const GUIDE_NAME: Record<string, string> = { 'analyst-hour': 'אנליסט BI', engineer: 'מהנדס נתונים', architect: 'ארכיטקט' };
const STEP_TONES: Tone[] = ['orange', 'purple', 'blue', 'yellow', 'teal'];

function Stack({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">{children}</div>;
}

function WhereToStart({ d }: { d: HubData }) {
  const [pick, setPick] = useState(d.guides[0]?.id ?? '');
  const g = d.guides.find((x) => x.id === pick) ?? d.guides[0];
  if (!g) return null;
  return (
    <Box title="איפה להתחיל" icon={<Flag />} tone="teal" bodyClassName="grid gap-3 p-4">
      {d.guides.length > 1 && (
        <SegmentedControl label="למי המדריך מיועד" value={g.id} onValueChange={setPick} items={d.guides.map((x) => ({ value: x.id, label: GUIDE_NAME[x.id] ?? x.title }))} />
      )}
      <p className="m-0 text-sm text-t2"><b className="text-t1"><IsoNode>{g.title}</IsoNode></b> · <IsoNode>{g.audience}</IsoNode></p>
      <ol className="m-0 grid list-none gap-1.5 p-0">
        {g.steps.map((s, i) => (
          <li key={s.to}>
            <AppLink to={s.to} className="flex min-h-ctl items-center gap-3 rounded-md border border-bd bg-s1 px-2.5 py-1.5 text-sm font-semibold text-t1 no-underline transition-colors hover:bg-fill-2">
              <NavTile tone={STEP_TONES[i % STEP_TONES.length] ?? 'blue'} className="size-7 rounded-sm text-xs font-bold tabular-nums"><span aria-hidden="true">{i + 1}</span></NavTile>
              <span className="min-w-0 flex-1"><IsoNode>{s.label}</IsoNode></span>
              <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-t3" />
            </AppLink>
          </li>
        ))}
      </ol>
    </Box>
  );
}

function Pipeline({ d }: { d: HubData }) {
  const perLayer = LAYERS.map((l) => ({ ...l, n: d.tables.filter((t) => t.layer === l.id).length }));
  const cell = 'grid min-w-0 flex-1 content-start justify-items-center gap-1 rounded-md px-0 py-1 text-center';
  return (
    <Box title="הצינור בקצרה" icon={<Network />} tone="indigo" actions={<AppLink to="/hub/architecture" className="text-sm font-semibold no-underline">לתרשים</AppLink>}>
      <ol className="m-0 flex list-none items-start gap-1 p-0">
        <li className={cell}>
          <NavTile tone="navy" className="size-10 rounded-md [&_svg]:size-5"><Server /></NavTile>
          <b className="text-sm">{d.sources.length} מקורות</b>
          <span className="text-xs leading-snug text-t2">קבצי API ו־CSV</span>
        </li>
        {perLayer.map((l) => {
          const m = layerMark(l.id);
          return (
            <li key={l.id} className="contents">
              <ArrowLeft aria-hidden="true" className="mt-3 size-4 shrink-0 text-t3" />
              <AppLink to={`/hub/tables?layer=${l.id}`} className={`${cell} text-t1 no-underline transition-colors hover:bg-fill-2`}>
                <NavTile tone={m.tone} className="size-10 rounded-md [&_svg]:size-5">{m.icon}</NavTile>
                <b className="whitespace-nowrap text-sm max-sm:text-xs"><Ltr>{l.label}</Ltr></b>
                <span className="line-clamp-2 text-xs leading-snug text-t2"><IsoNode>{l.blurb}</IsoNode></span>
              </AppLink>
            </li>
          );
        })}
      </ol>
      <p className="m-0 mt-3 text-center text-xs text-t2">Databricks Free · Delta Lake · צינור סוכני ביטוח</p>
    </Box>
  );
}

function Dashboard({ d }: { d: HubData }) {
  const scheduled = d.jobs.filter((j) => j.schedule?.time).sort((a, b) => (a.schedule?.time ?? '').localeCompare(b.schedule?.time ?? ''));
  const done = d.phases.filter((p) => p.status === 'done').length;
  const latest = [...d.history].sort((a, b) => b.date.localeCompare(a.date) || b.pr - a.pr).slice(0, 3);
  // the pages of the hub this reader has opened: the main pages plus every table and job page
  const pages = 9 + d.tables.length + d.jobs.length;
  const seen = Math.min(pages, seenHubPages().filter((p) => p.startsWith('/hub')).length);
  const pct = Math.round((seen / pages) * 100);
  return (
    <BoxGrid cols={2} min="24rem" label="סקירת הפרויקט">
      <Stack>
        <WhereToStart d={d} />

        <Box title="ההתקדמות שלך בפרויקט" icon={<BookOpen />} tone="blue">
          <div className="flex items-center gap-4">
            <ProgressRing value={pct} label={`${pct}% מדפי הפרויקט נקראו`} />
            <div className="grid gap-0.5">
              <b className="text-2xl leading-none tabular-nums" dir="ltr">{pct}%</b>
              <span className="text-sm text-t2">{seen} מתוך {pages} דפים נקראו</span>
            </div>
          </div>
        </Box>

        <Box title="התקדמות הפרויקט" icon={<History />} tone="red" actions={<AppLink to="/hub/history" className="text-sm font-semibold no-underline">היסטוריה</AppLink>}>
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
        </Box>
      </Stack>

      <Stack>
        <Pipeline d={d} />

        <Box title="לוח זמנים יומי" icon={<Clock />} tone="green" actions={<AppLink to="/hub/day" className="text-sm font-semibold no-underline">יום בחיי הצינור</AppLink>}>
          <CardRow min="9rem">
            {scheduled.map((j) => (
              <IconCard key={j.id} to={`/hub/job/${j.id}`} tone="indigo" icon={<ListChecks />} title={<b dir="ltr" className="text-xl tabular-nums">{j.schedule?.time}</b>}>
                <span className="line-clamp-3"><IsoNode>{j.summary ?? j.description}</IsoNode></span>
              </IconCard>
            ))}
          </CardRow>
        </Box>

        <Box title="מה יש כאן" icon={<LayoutGrid />} tone="indigo">
          <CardRow min="6.5rem">
            <StatCard value={d.tables.length} label="טבלאות" />
            <StatCard value={d.jobs.length} label="משימות" />
            <StatCard value={d.adrs.length} label="החלטות" />
            <StatCard value={d.history.length} label="שינויים" />
          </CardRow>
        </Box>
      </Stack>
    </BoxGrid>
  );
}

export default function HubHome() {
  return (
    <HubPage title="הפרויקט: צינור עמלות סוכני ביטוח" phoneTitle="הפרויקט" lead="סקירה של הצינור: השכבות, לוח הזמנים היומי, ומאיפה כדאי להתחיל.">
      {(d) => <Dashboard d={d} />}
    </HubPage>
  );
}
