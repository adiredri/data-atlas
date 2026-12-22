import type { ReactNode } from 'react';
import { cn } from '@/ui';
import type { NavTone as Tone } from '@/ui';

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
