import { CalendarClock, ChevronLeft, Play } from 'lucide-react';
import { AppLink, IsoNode, Ltr, ProgressRing } from '@/ui';
import { Fold } from '@/features/library/Fold';
import type { HubData } from '../types';

/** The four numbers of the project, each a way to its page. */
export function PhoneNumbers({ d }: { d: HubData }) {
  const items = [
    { n: d.tables.length, label: 'טבלאות', to: '/hub/tables' },
    { n: d.jobs.length, label: 'משימות', to: '/hub/jobs' },
    { n: d.adrs.length, label: 'החלטות', to: '/hub/adrs' },
    { n: d.history.length, label: 'שינויים', to: '/hub/history' },
  ];
  return (
    <ul aria-label="מה יש כאן" className="m-0 grid list-none grid-cols-4 divide-x divide-x-reverse divide-bd rounded-lg border border-bd bg-s1 p-0">
      {items.map((x) => (
        <li key={x.to}>
          <AppLink to={x.to} className="grid min-h-13 content-center justify-items-center py-1.5 text-t1 no-underline">
            <b className="text-xl leading-tight tabular-nums">{x.n}</b>
            <span className="text-xs text-t2">{x.label}</span>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

/** When things run every day, one row per scheduled job. */
export function PhoneSchedule({ d }: { d: HubData }) {
  const scheduled = d.jobs.filter((j) => j.schedule?.time).sort((a, b) => (a.schedule?.time ?? '').localeCompare(b.schedule?.time ?? ''));
  return (
    <ul aria-label="לוח זמנים יומי" className="m-0 list-none divide-y divide-bd rounded-lg border border-bd bg-s1 p-0">
      {scheduled.map((j, i) => (
        <li key={j.id}>
          <AppLink to={`/hub/job/${j.id}`} className="flex min-h-13 items-center gap-2.5 px-3 py-1.5 text-t1 no-underline">
            <span aria-hidden="true" className="grid size-8.5 shrink-0 place-items-center rounded-md border border-bd text-pri-ink">
              {i === 0 ? <CalendarClock className="size-4.5" /> : <Play className="size-4.5" />}
            </span>
            <span className="grid min-w-0 flex-1">
              <b dir="ltr" className="text-end text-md tabular-nums">
                {j.schedule?.time}
              </b>
              <span className="truncate text-sm text-t2">
                <IsoNode>{j.summary ?? j.description}</IsoNode>
              </span>
            </span>
            <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-t3" />
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

/** The two progress boxes of the desktop, folded. */
export function PhoneProgress({ d, seen, pages }: { d: HubData; seen: number; pages: number }) {
  const pct = Math.round((seen / pages) * 100);
  const done = d.phases.filter((p) => p.status === 'done').length;
  const latest = [...d.history].sort((a, b) => b.date.localeCompare(a.date) || b.pr - a.pr).slice(0, 3);
  return (
    <>
      <Fold title="ההתקדמות שלך בפרויקט" hint={`${seen} מתוך ${pages} דפים נקראו`}>
        <div className="flex items-center gap-4">
          <ProgressRing value={pct} label={`${pct}% מדפי הפרויקט נקראו`} />
          <b className="text-xl tabular-nums" dir="ltr">
            {pct}%
          </b>
        </div>
      </Fold>
      <Fold title="התקדמות הפרויקט" hint={`${done} מתוך ${d.phases.length} שלבים הושלמו`}>
        <ul className="m-0 grid list-none gap-2 p-0">
          {latest.map((h) => (
            <li key={h.pr} className="grid gap-0.5 border-t border-bd pt-2">
              <span className="text-sm font-semibold">
                <IsoNode>{h.title}</IsoNode>
              </span>
              <span className="text-xs text-t2">
                <Ltr>PR #{h.pr}</Ltr> · <span dir="ltr">{h.date}</span>
              </span>
            </li>
          ))}
        </ul>
        <AppLink to="/hub/history" className="inline-flex min-h-touch items-center text-sm font-semibold">
          להיסטוריה המלאה
        </AppLink>
      </Fold>
    </>
  );
}
