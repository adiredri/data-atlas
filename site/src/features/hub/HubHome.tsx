import type { ReactNode } from 'react';
import { BarChart3, BookOpen, Clock, History, LayoutGrid, ListChecks, Network, Server, Star, Layers, Flag } from 'lucide-react';
import { AppLink, IsoNode, Ltr, ProgressRing } from '@/ui';
import { CardRow, IconCard, StatCard } from '@/ui/IconCard';
import { Box, HubPage, seenHubPages } from './HubFrame';
import { LAYERS } from './lib';
import type { HubData } from './types';

const LAYER_LOOK: Record<string, { icon: ReactNode; tone: 'orange' | 'gray' | 'yellow' | 'blue' }> = {
  bronze: { icon: <Layers />, tone: 'orange' },
  silver: { icon: <Layers />, tone: 'gray' },
  gold: { icon: <Star />, tone: 'yellow' },
  serving: { icon: <BarChart3 />, tone: 'blue' },
};

const TONE_BG = { orange: 'orange', gray: 'gray', yellow: 'yellow', blue: 'blue' } as const;

function Dashboard({ d }: { d: HubData }) {
  const perLayer = LAYERS.map((l) => ({ ...l, n: d.tables.filter((t) => t.layer === l.id).length }));
  const scheduled = d.jobs.filter((j) => j.schedule?.time).sort((a, b) => (a.schedule?.time ?? '').localeCompare(b.schedule?.time ?? ''));
  const done = d.phases.filter((p) => p.status === 'done').length;
  const latest = [...d.history].sort((a, b) => b.date.localeCompare(a.date) || b.pr - a.pr).slice(0, 3);
  // the pages of the hub this reader has opened: the main pages plus every table and job page
  const pages = 9 + d.tables.length + d.jobs.length;
  const seen = Math.min(pages, seenHubPages().filter((p) => p.startsWith('/hub')).length);
  const pct = Math.round((seen / pages) * 100);
  return (
    <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <Box title="איפה להתחיל" icon={<Flag />} tone="teal">
        <div className="grid gap-4">
          {d.guides.map((g) => (
            <section key={g.id} className="grid gap-1.5">
              <h3 className="m-0 text-base font-semibold"><IsoNode>{g.title}</IsoNode></h3>
              <p className="m-0 text-sm text-t2"><IsoNode>{g.audience}</IsoNode></p>
              <ol className="m-0 grid list-none gap-1.5 p-0">
                {g.steps.map((s, i) => (
                  <li key={s.to}>
                    <AppLink to={s.to} className="flex min-h-ctl items-center gap-2.5 rounded-md border border-bd bg-s1 px-3 py-1.5 text-sm font-semibold text-t1 no-underline transition-colors hover:bg-fill-2">
                      <span aria-hidden="true" className="tabular-nums text-t2">{i + 1}.</span>
                      <span className="min-w-0 flex-1"><IsoNode>{s.label}</IsoNode></span>
                    </AppLink>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </Box>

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
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <Box title="הצינור בקצרה" icon={<Network />} tone="indigo" actions={<AppLink to="/hub/architecture" className="text-sm font-semibold no-underline">לתרשים</AppLink>}>
        <ol className="m-0 grid list-none grid-cols-3 xl:grid-cols-5 gap-2 p-0">
          <li className="grid content-start justify-items-center gap-1 rounded-md border border-bd p-2 text-center">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-md bg-t3 text-on-sys [&_svg]:size-5"><Server /></span>
            <b className="text-sm">{d.sources.length} מקורות</b>
            <span className="text-xs text-t2">קבצי API ו־CSV</span>
          </li>
          {perLayer.map((l) => {
            const look = LAYER_LOOK[l.id];
            const bg = { orange: 'bg-sys-orange', gray: 'bg-t3', yellow: 'bg-sys-yellow', blue: 'bg-sys-blue' }[TONE_BG[look?.tone ?? 'gray']];
            return (
              <li key={l.id}>
                <AppLink to={`/hub/tables?layer=${l.id}`} className="grid h-full content-start justify-items-center gap-1 rounded-md border border-bd p-2 text-center text-t1 no-underline transition-colors hover:bg-fill-2">
                  <span aria-hidden="true" className={`grid size-10 place-items-center rounded-md text-on-sys [&_svg]:size-5 ${bg}`}>{look?.icon}</span>
                  <b className="text-sm"><Ltr>{l.label}</Ltr></b>
                  <span className="line-clamp-2 text-xs text-t2"><IsoNode>{l.blurb}</IsoNode></span>
                </AppLink>
              </li>
            );
          })}
        </ol>
      </Box>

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
        <CardRow min="7rem">
          <StatCard value={d.tables.length} label="טבלאות" />
          <StatCard value={d.jobs.length} label="משימות" />
          <StatCard value={d.adrs.length} label="החלטות" />
          <StatCard value={d.history.length} label="שינויים" />
        </CardRow>
      </Box>

      </div>
    </div>
  );
}

export default function HubHome() {
  return (
    <HubPage title="הפרויקט: צינור עמלות סוכני ביטוח" phoneTitle="הפרויקט" lead="סקירה של הצינור: השכבות, לוח הזמנים היומי, ומאיפה כדאי להתחיל.">
      {(d) => <Dashboard d={d} />}
    </HubPage>
  );
}
