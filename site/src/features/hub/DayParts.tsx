import { BarChart3, Layers, Server, ShieldCheck, Star, Zap, TriangleAlert, RefreshCw } from 'lucide-react';
import { AppLink, IsoNode, Ltr } from '@/ui';
import { Tile, type TileTone } from '@/ui/kit';
import { Box } from './HubFrame';
import type { HubData } from './types';

const LOOK: Array<{ icon: React.ReactNode; tone: TileTone }> = [
  { icon: <Server />, tone: 'gray' },
  { icon: <Zap />, tone: 'yellow' },
  { icon: <Layers />, tone: 'orange' },
  { icon: <Layers />, tone: 'gray' },
  { icon: <Star />, tone: 'yellow' },
  { icon: <ShieldCheck />, tone: 'purple' },
  { icon: <BarChart3 />, tone: 'blue' },
];

/** One evening of the pipeline, step by step, and what happens when a step fails (part of the hub's story page). */
export function DayBody({ d }: { d: HubData }) {
  return (
    <>
      <ol className="m-0 grid list-none gap-2 p-0">
        {d.day.map((s, i) => {
          const look = LOOK[i % LOOK.length]!;
          return (
            <li
              key={`${s.job}-${s.task}-${i}`}
              className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-lg border border-bd bg-s1 px-3.5 py-2.5 shadow-1 lg:grid-cols-[auto_auto_minmax(0,1fr)_minmax(0,2fr)] lg:items-start"
            >
              <b className="text-md tabular-nums [direction:ltr] rtl:text-end">
                <IsoNode>{s.time}</IsoNode>
              </b>
              <Tile icon={look.icon} tone={look.tone} size="s" />
              <h3 className="m-0 text-base font-semibold">
                <IsoNode>{s.title}</IsoNode>
              </h3>
              <div className="col-span-3 grid min-w-0 gap-2 lg:col-span-1">
                <p className="m-0 text-sm text-t2">
                  <IsoNode>{s.body}</IsoNode>
                </p>
                <AppLink
                  to={`/hub/job/${s.job}`}
                  className="inline-flex w-fit max-w-full items-center rounded-sm border border-bd bg-s1 px-2 py-0.5 text-xs font-semibold text-t2 no-underline [overflow-wrap:anywhere] hover:bg-fill-2"
                >
                  <Ltr mono>{s.job}</Ltr>&nbsp;·&nbsp;<Ltr mono>{s.task}</Ltr>
                </AppLink>
              </div>
            </li>
          );
        })}
      </ol>

      <Box title="ומה אם משהו נופל?" icon={<TriangleAlert />} tone="red">
        <p className="m-0 mb-3 text-sm text-t2">הצינור בנוי כך שכשל באמצע לא משאיר חצי תוצאה.</p>
        <div className="grid gap-3 lg:grid-cols-2">
          {d.failures.map((f) => (
            <div key={f.task} className="grid content-start gap-1.5 rounded-md border border-bd p-3">
              <b className="text-sm text-bad-ink">
                נכשל: <Ltr mono>{f.task}</Ltr>
              </b>
              <p className="m-0 text-sm">
                <b>מתי: </b>
                <IsoNode>{f.when}</IsoNode>
              </p>
              <p className="m-0 text-sm">
                <b>למה: </b>
                <IsoNode>{f.why}</IsoNode>
              </p>
              <p className="m-0 text-sm">
                <b>מה קורה: </b>
                <IsoNode>{f.what}</IsoNode>
              </p>
            </div>
          ))}
        </div>
      </Box>

      <Box title="Backfill: להריץ יום שפספסנו" icon={<RefreshCw />} tone="teal">
        <p className="m-0 max-w-prose text-sm leading-relaxed">
          רוצים להריץ יום שפספסנו, או כמה ימים ברצף? ה־job בשם <Ltr mono>commissions_backfill</Ltr> מריץ את אותה לוגיקה בלולאת for_each, יום אחרי יום.
        </p>
      </Box>
    </>
  );
}
