import { useEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from './cn';
import { Button } from './Button';
import { IsoNode } from './bidi';

/** Progress as a bar. The value is also available to assistive tech. */
export function ProgressBar({ value, label, className }: { value: number; label?: string; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={label ?? 'התקדמות'}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-fill', className)}
    >
      <i className="block h-full rounded-[inherit] bg-pri motion-layer transition-[width]" style={{ width: `${v}%` }} />
    </div>
  );
}

const RING_R = 28;
const RING_C = 2 * Math.PI * RING_R;

/**
 * Progress as a ring (the default progress shape; a bar stays only inside a lesson and in comparisons).
 * Large (default): the percentage sits inside. `small` (under 50px): no text inside, the percentage is written beside the ring as "64%",
 * and 100% becomes a green check with "הושלם". The number is always available as text and to assistive tech.
 */
export function ProgressRing({ value, label, className, small = false }: { value: number; label?: string; className?: string; small?: boolean }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const done = v === 100;
  const ring = (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={label ?? 'התקדמות במודול'}
      className={cn('relative shrink-0', small ? 'size-8' : 'size-ring', className)}
    >
      <svg viewBox="0 0 64 64" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={RING_R} fill="none" stroke="var(--fill)" strokeWidth={small ? 8 : 5.5} />
        <circle
          cx="32"
          cy="32"
          r={RING_R}
          fill="none"
          stroke={done ? 'var(--ok)' : 'var(--pri)'}
          strokeWidth={small ? 8 : 5.5}
          strokeLinecap="round"
          strokeDasharray={RING_C}
          strokeDashoffset={RING_C * (1 - v / 100)}
          className="motion-layer transition-[stroke-dashoffset]"
        />
      </svg>
      {small ? (
        done ? (
          <span className="absolute inset-0 grid place-items-center text-ok">
            <Check aria-hidden="true" className="size-3.5" strokeWidth={3.4} />
          </span>
        ) : null
      ) : (
        <b className="absolute inset-0 grid place-items-center text-xs font-semibold [direction:ltr]">{v}%</b>
      )}
    </div>
  );
  if (!small) return ring;
  return (
    <span className="inline-flex items-center gap-2">
      {ring}
      <span className={cn('text-xs font-semibold tabular-nums [direction:ltr]', done ? 'text-ok-ink [direction:rtl]' : 'text-pri-ink')}>{done ? 'הושלם' : `${v}%`}</span>
    </span>
  );
}

/** A loading placeholder in the shape of the content that will arrive. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'h-3 animate-shimmer rounded-sm bg-[linear-gradient(90deg,var(--fill-2)_25%,var(--fill)_50%,var(--fill-2)_75%)] [background-size:200%_100%]',
        className,
      )}
    />
  );
}

/** A group of skeleton lines. After `retryAfterMs` (10 s by default) a message with "try again" appears. */
export function SkeletonBlock({
  lines = 3,
  retryAfterMs = 10_000,
  onRetry,
  className,
}: {
  lines?: number;
  retryAfterMs?: number;
  onRetry?: () => void;
  className?: string;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), retryAfterMs);
    return () => window.clearTimeout(t);
  }, [retryAfterMs]);
  return (
    <div className={cn('grid gap-2', className)} role="status" aria-label="טוען">
      <Skeleton className="h-3.5 w-3/5" />
      {Array.from({ length: Math.max(0, lines - 1) }, (_, i) => (
        <Skeleton key={i} className={i === lines - 2 ? 'w-4/5' : undefined} />
      ))}
      {slow && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-t2">
          <span>הטעינה לוקחת יותר מהרגיל.</span>
          <Button size="sm" variant="secondary" onClick={onRetry}>
            נסה שוב
          </Button>
        </div>
      )}
    </div>
  );
}

/** An empty state: a small picture, one sentence saying why it is empty, and one action that fixes it. */
export function EmptyState({
  icon,
  title,
  hint,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center gap-2 p-5 text-center text-t2', className)}>
      <div aria-hidden="true" className="grid size-14 place-items-center rounded-xl bg-pri-s text-pri-ink [&_svg]:size-6">
        {icon}
      </div>
      <b className="text-base font-semibold text-t1"><IsoNode>{title}</IsoNode></b>
      {hint && <span className="text-sm"><IsoNode>{hint}</IsoNode></span>}
      {action}
    </div>
  );
}
