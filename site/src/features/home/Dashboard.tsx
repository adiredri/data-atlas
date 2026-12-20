import type { ReactNode } from 'react';
import { AlertTriangle, CircleCheck, Gauge, Map, Repeat, Sparkles, TrendingUp, Workflow } from 'lucide-react';
import { AppLink, Ltr } from '@/ui';
import { cn } from '@/ui/cn';
import { flowColumns } from '@/ui/BoxGrid';
import { Panel } from '@/ui/Panel';
import { Tile, type TileTone } from '@/ui/kit';
import type { WeekBar } from './useHomeData';

export interface Stat {
  tone: TileTone;
  icon: ReactNode;
  value: string;
  label: string;
  /** a tile that leads somewhere is a link */
  to?: string;
}

export interface Bar {
  label: string;
  percent: number;
  tone: string;
}

/**
 * The home dashboard (round 9, G2): six stat cards that share the whole row (auto-fit), then the week chart (wide) next to progress by
 * area (narrow), each Panel only as tall as its content, then `extra` (today, weak spots, review, last lessons, calendar) in three
 * columns of boxes. The columns follow the pane's width (container queries), not the window's.
 */
export function Dashboard({ stats, week, bars, extra }: { stats: Stat[]; week: WeekBar[]; bars: Bar[]; extra?: ReactNode }) {
  const max = Math.max(1, ...week.map((b) => b.count));
  return (
    <section aria-label="הלוח שלך" className="grid gap-3">
      <ul style={flowColumns('8.5rem', 6)} className="m-0 grid list-none auto-rows-fr p-0">
        {stats.map((k) => {
          const body = (
            <>
              <Tile icon={k.icon} tone={k.tone} size="m" />
              <Ltr className="block text-2xl font-semibold leading-none tabular-nums">{k.value}</Ltr>
              <span className="text-sm leading-snug text-t2">{k.label}</span>
            </>
          );
          const cls = 'grid h-full content-center justify-items-center gap-2 rounded-lg border border-bd bg-s1 p-4 text-center text-t1 no-underline shadow-1';
          return <li key={k.label}>{k.to ? <AppLink to={k.to} className={cn(cls, 'motion-state hover-lift')}>{body}</AppLink> : <div className={cls}>{body}</div>}</li>;
        })}
      </ul>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 cq-wide:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="הפעילות השבוע" icon={<TrendingUp />} tone="blue" info="מספר הפעולות בכל יום: שיעורים, תרגילים וחזרות שנעשו במכשיר הזה.">
          <div role="img" aria-label={`פעילות לפי ימים: ${week.map((b) => `${b.letter} ${b.count}`).join(', ')}`} className="flex h-28 items-end justify-between gap-3">
            {week.map((b, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <i className={cn('w-full max-w-14 rounded-t-md', b.count > 0 ? 'bg-pri' : 'bg-fill-2', b.today && 'ring-2 ring-pri-s')} style={{ height: `${b.count > 0 ? Math.max(18, (b.count / max) * 100) : 14}%` }} />
                <span className={cn('text-xs', b.today ? 'font-bold text-t1' : 'text-t2')}>{b.letter}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="התקדמות לפי תחום" icon={<Map />} tone="indigo" info="כמה מהתרגילים והשיעורים של כל תחום כבר נפתרו.">
          <ul className="m-0 grid list-none gap-2.5 p-0">
            {bars.map((b) => (
              <li key={b.label} className="grid gap-1">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-semibold">{b.label}</span>
                  <Ltr className="text-t2 tabular-nums">{b.percent}%</Ltr>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-fill" role="img" aria-label={`${b.label}: ${b.percent}%`}>
                  <i className={cn('block h-full rounded-full', b.tone)} style={{ width: `${b.percent}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      {extra && (
        <div style={flowColumns('17rem', 3)} className="grid items-start">
          {extra}
        </div>
      )}
    </section>
  );
}

export const STAT_ICONS = { lessons: <CircleCheck />, problems: <TrendingUp />, due: <Repeat />, weak: <AlertTriangle />, points: <Sparkles />, path: <Workflow />, gauge: <Gauge /> };
