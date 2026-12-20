import { type CSSProperties, type ReactNode } from 'react';
import { cn } from './cn';

/**
 * Columns that always fill the row (round 9, ADR 0029): as many columns as fit at `min` wide, never more than `max`, and the items
 * share the whole row, so there is never an empty column at the end of a row on a wide screen. The column count follows the width
 * of the container, not of the window, so the same grid works in a narrow pane and on a 27" screen.
 */
export function flowColumns(min: string, max?: number, gap = '0.75rem'): CSSProperties {
  const cell = max && max > 1 ? `max(min(100%, ${min}), calc((100% - ${max - 1} * ${gap}) / ${max}))` : `min(100%, ${min})`;
  return { gridTemplateColumns: `repeat(auto-fit, minmax(${cell}, 1fr))`, gap };
}

/**
 * Boxes side by side (round 9, G2): the content of an entry page (a term, a role, a meeting, a story) in 2 to 4 columns of boxes,
 * one column when the pane is narrow. Each box is only as tall as its content (Adir's rule: an inner container ends where its
 * content ends); `equal` makes the boxes of a row the same height (cards that are alike: stat cards, topic cards).
 * `wide` children (`data-span="all"` or the `BoxGrid.Wide` wrapper) take the whole row.
 */
export function BoxGrid({
  cols = 2,
  min = '18rem',
  equal,
  children,
  className,
  label,
}: {
  /** the most columns the grid may have */
  cols?: number;
  /** the narrowest a column may be before the grid drops a column */
  min?: string;
  equal?: boolean;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role={label ? 'group' : undefined}
      aria-label={label}
      style={flowColumns(min, cols)}
      className={cn('grid min-w-0 [&>[data-span=all]]:col-span-full', equal ? 'items-stretch' : 'items-start', className)}
    >
      {children}
    </div>
  );
}

/** A child of `BoxGrid` that takes the whole row (a header card, a wide box). */
export function Wide({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-span="all" className={cn('min-w-0', className)}>
      {children}
    </div>
  );
}
