import type { ReactNode } from 'react';
import { cn } from '@/ui';
import { NavTile } from '@/ui/shell/Nav';
import type { NavTone as Tone } from '@/ui';

/**
 * A number card of the round 7 mockups (friends screen): a colour tile on top, the number big, its label under it. Put several in
 * a `CardRow` so they share the row. The tile is decorative: the label always says what the number is.
 */
export function StatBox({ icon, tone, value, label }: { icon: ReactNode; tone: Tone; value: ReactNode; label: string }) {
  return (
    <div className="flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-bd bg-s1 px-3 py-3 text-center shadow-1">
      <NavTile tone={tone} className="size-8 rounded-md [&_svg]:size-4.5">{icon}</NavTile>
      <b dir="ltr" className="text-2xl leading-none font-semibold text-t1 tabular-nums">{value}</b>
      <span className="text-sm leading-tight text-t2">{label}</span>
    </div>
  );
}

const FILL: Record<Tone, string> = {
  blue: 'bg-sys-blue',
  green: 'bg-sys-green',
  orange: 'bg-sys-orange',
  red: 'bg-sys-red',
  indigo: 'bg-sys-indigo',
  teal: 'bg-sys-teal',
  pink: 'bg-sys-pink',
  purple: 'bg-sys-purple',
  yellow: 'bg-sys-yellow',
  navy: 'bg-pri',
};

/** A thin progress bar in one colour (the goal cards, the leaders of a challenge). `value` is 0 to 100; the text is set by the caller. */
export function MiniBar({ value, tone = 'navy', className }: { value: number; tone?: Tone; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <span aria-hidden="true" className={cn('block h-1.5 min-w-0 overflow-hidden rounded-full bg-fill-2', className)}>
      <i className={cn('block h-full rounded-full', FILL[tone])} style={{ width: `${v}%` }} />
    </span>
  );
}

/** A compact row inside a box: the content, with a quiet border (the mockups' list rows inside a panel). */
export function RowBox({ children, className, highlight }: { children: ReactNode; className?: string; highlight?: boolean }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3 rounded-md border px-3 py-2', highlight ? 'border-pri bg-pri-s' : 'border-bd bg-s1', className)}>{children}</div>
  );
}
