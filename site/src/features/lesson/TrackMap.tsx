import { useLayoutEffect, useRef, useState } from 'react';
import { AppLink } from '@/ui';
import { cn } from '@/ui/cn';
import { LINE_LABEL, LINE_VAR } from '@/ui/MapPanel';
import { MAP_H, MAP_W, MAP_Y, mapWindow, type MapStation, type TrackMapData } from './trackMapData';

/** A station in words, for a screen reader: the shape and the fill say the same to the eye. */
function describe(s: MapStation, here: boolean): string {
  const state = s.state === 'done' ? 'הושלם' : s.state === 'started' ? 'בתהליך' : 'עוד לא התחלתם';
  // the words that are drawn on the map come first, so speech control can use them
  if (here) return `אתם כאן: ${s.label}, קו ${LINE_LABEL[s.line]}, ${s.done} מתוך ${s.total} שיעורים`;
  return `${s.label}, קו ${LINE_LABEL[s.line]}: ${state}, ${s.done} מתוך ${s.total} שיעורים`;
}

function StationMark({ s, here }: { s: MapStation; here: boolean }) {
  const color = LINE_VAR[s.line];
  const r = s.main ? 11 : 8;
  if (here) {
    return (
      <>
        <circle cx={s.x} cy={s.y} r="24" fill={color} opacity=".18" />
        <circle cx={s.x} cy={s.y} r="14" fill={color} stroke="var(--s1)" strokeWidth="4" />
      </>
    );
  }
  return (
    <>
      <circle cx={s.x} cy={s.y} r={r} fill={s.state === 'done' ? color : 'var(--s1)'} stroke={s.state === 'done' ? 'var(--s1)' : color} strokeWidth={s.main ? 4 : 3.5} />
      {s.state === 'started' && <circle cx={s.x} cy={s.y} r={s.main ? 4 : 3} fill={color} />}
    </>
  );
}

function StationLabel({ s, here }: { s: MapStation; here: boolean }) {
  if (here) {
    const text = `אתם כאן: ${s.label}`;
    const w = Math.max(120, text.length * 8.6);
    return (
      <>
        <rect x={s.x - w / 2} y={s.y + 24} width={w} height="28" rx="7" fill="var(--t1)" />
        <text x={s.x} y={s.y + 43} fontWeight="700" fill="var(--bg)">
          {text}
        </text>
      </>
    );
  }
  return (
    <text x={s.x + (s.dx ?? 0)} y={s.y + (s.dy ?? (s.main ? 33 : 28))} fontWeight={s.state === 'open' ? 500 : 600} fill={s.state === 'open' ? 'var(--t2)' : 'var(--t1)'}>
      {s.label}
    </text>
  );
}

/**
 * The learning map: five lines, a station for every subject. The finished part of a line is solid and the rest is pale; the current
 * station has a halo and a dark label. A narrow box shows the part of the map around the learner instead of shrinking the text.
 * Every station is a link to its first open chapter.
 */
export function TrackMap({ data, className }: { data: TrackMapData; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(MAP_W);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || MAP_W);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const here = data.current;
  const first = data.lines[0]?.stations.find((s) => s.state !== 'done') ?? data.lines[0]?.stations[0];
  const view = mapWindow(width, (here ?? first)?.x ?? MAP_W / 2);
  const back = [...data.lines].reverse();
  return (
    <div ref={box} className={cn('relative min-w-0', className)}>
      <svg
        role="group"
        aria-label="מפת הקווים"
        viewBox={`${view.x} ${MAP_Y} ${view.w} ${MAP_H}`}
        preserveAspectRatio="xMidYMid meet"
        direction="rtl"
        fontSize="14.5"
        textAnchor="middle"
        className="absolute inset-0 size-full font-sans"
      >
        <g fill="none" strokeWidth="9" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
          {back.map((l) => (
            <path key={l.def.id} d={l.def.path} stroke={LINE_VAR[l.def.id]} opacity=".32" />
          ))}
          {back.flatMap((l) =>
            l.stations.filter((s) => s.lead && (s.state !== 'open' || s === here)).map((s) => <path key={s.id} d={s.lead} stroke={LINE_VAR[l.def.id]} />),
          )}
        </g>
        {data.lines.flatMap((l) =>
          l.stations.map((s) => (
            <AppLink key={s.id} to={`/path/${s.target}`} aria-label={describe(s, s === here)} aria-current={s === here ? 'step' : undefined} className="track-station">
              <circle cx={s.x} cy={s.y + 8} r="26" fill="transparent" />
              <StationMark s={s} here={s === here} />
              <StationLabel s={s} here={s === here} />
            </AppLink>
          )),
        )}
      </svg>
    </div>
  );
}
