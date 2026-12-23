import { useState } from 'react';
import { Sheet } from '@/ui';
import { LINE_VAR } from '@/ui/MapPanel';
import { TrackMap } from '../TrackMap';
import type { TrackMapData } from '../trackMapData';

const W = 358;
const H = 170;
// the drawing's box (1140 x 384, stations between x 80..1060 and y 40..360) onto the small one
const SX = 330 / 980;
const SY = 126 / 320;
const TX = 14 - 80 * SX;
const TY = 22 - 40 * SY;

/**
 * The learning map as one small picture (the five lines and where the learner is); a tap opens the full map with its names,
 * where every station is a link.
 */
export function PhoneMap({ data }: { data: TrackMapData }) {
  const [open, setOpen] = useState(false);
  const here = data.current;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={here ? `אתם כאן: ${here.label}. פתיחת המפה המלאה` : 'פתיחת המפה המלאה'}
        onClick={() => setOpen(true)}
        className="block w-full overflow-hidden rounded-xl border border-bd bg-map p-0"
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden="true" direction="rtl">
          <g transform={`matrix(${SX} 0 0 ${SY} ${TX} ${TY})`} fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
            {[...data.lines].reverse().map((l) => (
              <path key={l.def.id} d={l.def.path} stroke={LINE_VAR[l.def.id]} opacity=".4" vectorEffect="non-scaling-stroke" />
            ))}
            {data.lines.flatMap((l) =>
              l.stations.filter((s) => s.lead && (s.state !== 'open' || s === here)).map((s) => <path key={s.id} d={s.lead} stroke={LINE_VAR[l.def.id]} vectorEffect="non-scaling-stroke" />),
            )}
          </g>
          {data.lines.flatMap((l) =>
            l.stations.map((s) => (
              <circle
                key={s.id}
                cx={s.x * SX + TX}
                cy={s.y * SY + TY}
                r={s === here ? 10 : 6}
                fill={s === here || s.state === 'done' ? LINE_VAR[l.def.id] : 'var(--s1)'}
                stroke={LINE_VAR[l.def.id]}
                strokeWidth="3"
              />
            )),
          )}
          {here && (
            <>
              <rect x={Math.min(W - 92, Math.max(4, here.x * SX + TX - 44))} y={here.y * SY + TY + (here.y > 300 ? -36 : 14)} width="88" height="22" rx="6" fill="var(--t1)" />
              <text x={Math.min(W - 48, Math.max(48, here.x * SX + TX))} y={here.y * SY + TY + (here.y > 300 ? -20 : 30)} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--bg)">
                אתם כאן
              </text>
            </>
          )}
        </svg>
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="מפת הלמידה המלאה" fit>
        {/* wider than the screen: the map scrolls sideways in its own box and opens on the learner's station */}
        <div
          className="overflow-x-auto"
          onClick={(e) => (e.target as Element).closest('a') && setOpen(false)}
          ref={(el) => el?.querySelector('[aria-current="step"]')?.scrollIntoView({ inline: 'center', block: 'nearest' })}
        >
          <div className="w-240">
            <TrackMap data={data} className="h-88" />
          </div>
        </div>
      </Sheet>
    </>
  );
}
