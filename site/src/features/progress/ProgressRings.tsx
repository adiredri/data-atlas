import { Surface } from '@/ui/kit';

export type RingItem = { id: string; label: string; value: number; tone: 'navy' | 'green' | 'orange' };

const STROKE: Record<RingItem['tone'], string> = { navy: 'stroke-pri', green: 'stroke-sys-green', orange: 'stroke-sys-orange' };
const DOT: Record<RingItem['tone'], string> = { navy: 'bg-pri', green: 'bg-sys-green', orange: 'bg-sys-orange' };

/** The summary card of the progress screen (board P-23): three nested rings with a legend of the three numbers. */
export function ProgressRings({ items }: { items: RingItem[] }) {
  const radii = [44, 33, 22];
  return (
    <Surface className="flex flex-wrap items-center justify-center gap-6 lg:justify-start lg:gap-10">
      <svg viewBox="0 0 100 100" role="img" aria-label={items.map((i) => `${i.label}: ${i.value}%`).join(', ')} className="size-36 shrink-0 -rotate-90">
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
      <ul className="m-0 grid list-none gap-2.5 p-0">
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-2.5 text-base">
            <span aria-hidden="true" className={`size-2.5 rounded-full ${DOT[it.tone]}`} />
            <span className="text-t2">{it.label}</span>
            <b className="tabular-nums [direction:ltr]">{it.value}%</b>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
