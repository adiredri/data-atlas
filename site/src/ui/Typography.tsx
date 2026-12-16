import type { ElementType, ReactNode } from 'react';
import { cn } from './cn';

/** A page or hero title in the serif display face. Use one per page. */
export function Display({ as: Tag = 'h1', className, children }: { as?: ElementType; className?: string; children: ReactNode }) {
  return <Tag className={cn('font-display text-3xl leading-tight text-t1 lg:text-display', className)}>{children}</Tag>;
}

/** A small label above a title: the section's "map legend". Not a heading, so screen readers skip it. */
export function Eyebrow({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn('text-xs font-semibold tracking-label text-pri-ink uppercase', className)}>{children}</p>;
}

/** A hairline rule, optionally with a centred label, used instead of a card border to separate sections. */
export function Rule({ label, className }: { label?: string; className?: string }) {
  if (!label) return <hr className={cn('border-0 border-t border-bd', className)} />;
  return (
    <div role="separator" className={cn('flex items-center gap-3 text-xs text-t2', className)}>
      <span className="h-px flex-1 bg-bd" />
      <span>{label}</span>
      <span className="h-px flex-1 bg-bd" />
    </div>
  );
}
