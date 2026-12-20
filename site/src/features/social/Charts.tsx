import { useId } from 'react';
import { paceSeries, type PersonView } from './lib/compare';

/*
  Charts for "ראש בראש": the butterfly bars and a small SVG line chart. Colours come from tokens through `currentColor`; the two people are also told apart by
  shape (solid line and circles for me, dashed line and squares for the friend), so the chart does not rely on colour. A text
  table with the same numbers sits next to each chart for screen readers.
*/

const BUTTERFLY_COLUMNS = { gridTemplateColumns: '3rem minmax(0, 1fr) minmax(5rem, 9rem) minmax(0, 1fr) 3rem' };

export interface ButterflyRow {
  id: string;
  label: string;
  a: number | null;
  b: number | null;
  /** the value that fills a whole side (a level 4, the larger of the two numbers) */
  max: number;
  /** what is written at the outer end of a side (a number, a level name, a percent) */
  aText: string;
  bText: string;
}

/**
 * "Area against area" (round 9, F7, mockup `compare`): one row per skill or metric, the label in the middle and a bar on each
 * side growing outward from it, me on the start side (navy) and the friend on the other (purple). The bars are decorative: each
 * row also carries its numbers as text, so the chart never relies on colour or length alone.
 */
export function Butterfly({ rows, meName, themName, label }: { rows: ButterflyRow[]; meName: string; themName: string; label: string }) {
  const lead = (r: ButterflyRow) => (r.a !== null && r.b !== null && r.a !== r.b ? (r.a > r.b ? 'a' : 'b') : null);
  return (
    <figure className="m-0 grid gap-3">
      <ul aria-label={label} className="m-0 grid list-none gap-2.5 p-0">
        {rows.map((r) => (
          <li key={r.id} style={BUTTERFLY_COLUMNS} className="grid items-center gap-2">
            <b className={`text-sm tabular-nums ${lead(r) === 'a' ? 'text-ok-ink' : 'text-t1'}`}>{r.aText}</b>
            <span aria-hidden="true" className="flex h-2 justify-end overflow-hidden rounded-full bg-fill-2">
              <i className="block h-full rounded-full bg-pri" style={{ width: `${Math.round(((r.a ?? 0) / Math.max(r.max, 1)) * 100)}%` }} />
            </span>
            <span className="truncate text-center text-sm font-semibold text-t1">{r.label}</span>
            <span aria-hidden="true" className="flex h-2 justify-start overflow-hidden rounded-full bg-fill-2">
              <i className="block h-full rounded-full bg-sys-purple" style={{ width: `${Math.round(((r.b ?? 0) / Math.max(r.max, 1)) * 100)}%` }} />
            </span>
            <b className={`text-sm tabular-nums ${lead(r) === 'b' ? 'text-ok-ink' : 'text-t1'}`}>{r.bText}</b>
            <span className="sr-only">
              {r.label}: {meName} {r.aText}, {themName} {r.bText}
              {lead(r) === 'a' ? `, ${meName} מוביל` : lead(r) === 'b' ? `, ${themName} מוביל` : ''}
            </span>
          </li>
        ))}
      </ul>
      <figcaption className="flex flex-wrap justify-center gap-4 text-xs text-t2">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block size-2 rounded-full bg-pri" /> {meName}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block size-2 rounded-full bg-sys-purple" /> {themName}
        </span>
      </figcaption>
    </figure>
  );
}

const W = 320;
const H = 150;
const PAD = { l: 8, r: 8, t: 10, b: 20 };

export function PaceChart({ me, them, goalMinutes }: { me: PersonView; them: PersonView; goalMinutes: number }) {
  const titleId = useId();
  const s = paceSeries(me, them, goalMinutes);
  const x = (i: number) => PAD.l + (i * (W - PAD.l - PAD.r)) / Math.max(1, s.weeks.length - 1);
  const y = (v: number) => H - PAD.b - (v / s.max) * (H - PAD.t - PAD.b);
  const line = (xs: number[]) => xs.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const date = (iso: string) => new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric' }).format(new Date(`${iso}T12:00:00`));
  return (
    <figure className="m-0 grid gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={titleId} className="h-auto w-full">
        <title id={titleId}>דקות לימוד בשמונה השבועות האחרונים: אני מול {them.name}</title>
        {goalMinutes > 0 && (
          <>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(goalMinutes)} y2={y(goalMinutes)} className="stroke-t2" strokeWidth="1" strokeDasharray="2 4" />
            <text x={W - PAD.r} y={y(goalMinutes) - 3} textAnchor="end" className="fill-t2" fontSize="8">
              הקצב הנדרש: {goalMinutes} דק׳ בשבוע
            </text>
          </>
        )}
        <polyline points={line(s.them)} fill="none" className="stroke-vio" strokeWidth="2" strokeDasharray="5 3" />
        <polyline points={line(s.me)} fill="none" className="stroke-pri" strokeWidth="2" />
        {s.me.map((v, i) => (
          <circle key={`m${i}`} cx={x(i)} cy={y(v)} r="2.5" className="fill-pri" />
        ))}
        {s.them.map((v, i) => (
          <rect key={`t${i}`} x={x(i) - 2.5} y={y(v) - 2.5} width="5" height="5" className="fill-vio" />
        ))}
        {[0, s.weeks.length - 1].map((i) => (
          <text key={i} x={x(i)} y={H - 5} textAnchor={i === 0 ? 'start' : 'end'} className="fill-t2" fontSize="8">
            {date(s.weeks[i]!)}
          </text>
        ))}
      </svg>
      <figcaption className="flex flex-wrap justify-center gap-4 text-xs text-t2">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block size-2 rounded-full bg-pri" /> אני
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block size-2 bg-vio" /> {them.name}
        </span>
      </figcaption>
      <details className="text-sm">
        <summary className="cursor-pointer text-pri-ink">הנתונים כטבלה</summary>
        <table className="mt-2 w-full border-collapse text-sm">
          <caption className="sr-only">דקות לימוד בכל שבוע</caption>
          <thead>
            <tr className="text-t2">
              <th scope="col" className="p-1.5 text-start font-semibold">שבוע שמתחיל ב</th>
              <th scope="col" className="p-1.5 text-start font-semibold">אני</th>
              <th scope="col" className="p-1.5 text-start font-semibold">{them.name}</th>
            </tr>
          </thead>
          <tbody>
            {s.weeks.map((w, i) => (
              <tr key={w} className="border-t border-bd">
                <th scope="row" className="p-1.5 text-start font-normal">{date(w)}</th>
                <td className="p-1.5">{s.me[i]}</td>
                <td className="p-1.5">{s.them[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
