import { BarChart3, Layers, Server, ShieldCheck, Star, Zap, TriangleAlert, RefreshCw } from 'lucide-react';
import { AppLink, IsoNode, Ltr } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { NavTile, type Tone } from '@/ui/shell/Nav';
import { Box } from './HubFrame';
import type { HubData } from './types';

const LOOK: Array<{ icon: React.ReactNode; tone: Tone }> = [
  { icon: <Server />, tone: 'navy' },
  { icon: <Zap />, tone: 'yellow' },
  { icon: <Layers />, tone: 'orange' },
  { icon: <Layers />, tone: 'indigo' },
  { icon: <Star />, tone: 'yellow' },
  { icon: <ShieldCheck />, tone: 'purple' },
  { icon: <BarChart3 />, tone: 'blue' },
];

/** One evening of the pipeline, step by step, and what happens when a step fails (part of the hub's story page). */
export function DayBody({ d }: { d: HubData }) {
  return (
    <>
      <ol aria-label="שלבי הערב" className="m-0 grid list-none gap-1.5 p-0">
        {d.day.map((s, i) => {
          const look = LOOK[i % LOOK.length]!;
          return (
            <li
              key={`${s.job}-${s.task}-${i}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-bd bg-s1 px-3 py-2 shadow-1"
            >
              <b className="w-14 shrink-0 text-sm tabular-nums [direction:ltr] rtl:text-end">
                <IsoNode>{s.time}</IsoNode>
              </b>
              <NavTile tone={look.tone} className="size-8 rounded-sm [&_svg]:size-4">{look.icon}</NavTile>
              <h3 className="m-0 min-w-0 flex-1 basis-48 text-base font-semibold leading-snug lg:w-56 lg:flex-none lg:basis-auto">
                <IsoNode>{s.title}</IsoNode>
              </h3>
              <p className="m-0 min-w-0 basis-full text-sm text-t2 lg:flex-1 lg:basis-60">
                <IsoNode>{s.body}</IsoNode>
              </p>
              <AppLink
                to={`/hub/job/${s.job}`}
                className="inline-flex w-fit max-w-full items-center rounded-sm border border-bd bg-s1 px-2 py-0.5 text-xs font-semibold text-t2 no-underline [overflow-wrap:anywhere] hover:bg-fill-2"
              >
                <Ltr mono>{s.task}</Ltr>
              </AppLink>
            </li>
          );
        })}
      </ol>

      <BoxGrid cols={2} min="22rem">
        <Box title="ומה אם משהו נופל?" icon={<TriangleAlert />} tone="red">
          <p className="m-0 mb-3 text-sm text-t2">הצינור בנוי כך שכשל באמצע לא משאיר חצי תוצאה.</p>
          <div className="grid gap-2">
            {d.failures.map((f) => (
              <div key={f.task} className="grid content-start gap-1 rounded-md border border-bd p-3">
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
      </BoxGrid>
    </>
  );
}
