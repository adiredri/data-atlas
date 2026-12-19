import type { ReactNode } from 'react';
import { cn } from './cn';
import { NavTile, type Tone } from './shell/Nav';

export interface ChipBarItem {
  id: string;
  label: string;
  icon?: ReactNode;
  tone?: Tone;
}

/**
 * A bar of choice chips, each with a small coloured icon tile (round 8, mockup `org`: the departments above the chart).
 * One is chosen at a time (`value`); the chosen chip has a navy ring. The chips wrap, so a narrower window drops a row
 * instead of clipping. It sits on top of a content container like a `FilterBar`.
 */
export function ChipBar({
  items,
  value,
  onChange,
  label,
  end,
  sticky = true,
  className,
}: {
  items: ChipBarItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  end?: ReactNode;
  sticky?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('z-20 flex min-w-0 items-start gap-2 rounded-lg border border-bd bg-s1/95 px-2.5 py-2 shadow-1 backdrop-blur-glass', sticky && 'sticky top-0', className)}>
      <div role="group" aria-label={label} className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {items.map((it) => {
          const on = it.id === value;
          return (
            <button
              key={it.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(it.id)}
              className={cn(
                'motion-state inline-flex min-h-touch items-center gap-1.5 rounded-md border bg-s1 py-0.5 ps-3 pe-0.5 text-sm font-semibold text-t1 transition-colors lg:min-h-ctl',
                on ? 'sel-mark border-pri bg-pri-s text-pri-ink' : 'border-bd hover:bg-fill-2',
              )}
            >
              {it.label}
              {it.icon && <NavTile tone={it.tone ?? 'navy'} className="size-7 rounded-sm [&_svg]:size-4">{it.icon}</NavTile>}
            </button>
          );
        })}
      </div>
      {end && <div className="flex shrink-0 items-center gap-1.5">{end}</div>}
    </div>
  );
}
