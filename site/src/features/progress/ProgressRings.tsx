import { Surface } from '@/ui/kit';

export type RingItem = { id: string; label: string; /** what the ring measures, in words */ hint: string; value: number; tone: 'navy' | 'green' | 'orange' };

/** Where each ring sits in the stack: the words say it, so the colour is not the only way to tell the rings apart. */
const POSITION = ['טבעת חיצונית', 'טבעת אמצעית', 'טבעת פנימית'];

const STROKE: Record<RingItem['tone'], string> = { navy: 'stroke-pri', green: 'stroke-sys-green', orange: 'stroke-sys-orange' };
const DOT: Record<RingItem['tone'], string> = { navy: 'bg-pri', green: 'bg-sys-green', orange: 'bg-sys-orange' };

/** The summary card of the progress screen (board P-23): three nested rings with a legend of the three numbers. */
export function ProgressRings({ items }: { items: RingItem[] }) {
  const radii = [44, 33, 22];
  return (
    <Surface className="flex flex-wrap items-center justify-center gap-6 lg:justify-start lg:gap-10">
      <svg viewBox="0 0 100 100" role="img" aria-label={items.map((i, n) => `${POSITION[n]}, ${i.label}: ${i.value}%`).join(', ')} className="size-36 shrink-0 -rotate-90 lg:size-40">
        {items.map((it, i) => {
          const r = radii[i]!;
          const c = 2 * Math.PI * r;
          const v = Math.max(0, Math.min(100, it.value));
          return (
            <g key={it.id}>
              <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-fill" />
              {v > 0 && <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} className={STROKE[it.tone]} />}
            </g>
          );
        })}
      </svg>
      <ul className="m-0 grid min-w-[15rem] flex-1 list-none gap-3 p-0">
        {items.map((it, n) => (
          <li key={it.id} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-2.5">
            <span aria-hidden="true" className={`size-2.5 self-center rounded-full ${DOT[it.tone]}`} />
            <b className="text-base">{it.label}</b>
            <b className="tabular-nums [direction:ltr]">{it.value}%</b>
            <span className="col-start-2 col-end-4 text-sm text-t2">
              {POSITION[n]} · {it.hint}
            </span>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
