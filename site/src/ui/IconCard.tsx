import type { ReactNode } from 'react';
import { cn } from './cn';
import { flowColumns } from './BoxGrid';
import { AppLink } from './link';
import { IsoNode } from './bidi';

/**
 * A card in a row of alike cards (round 7, G9): the icon centred at the top, the title right under it, the text on the next
 * line, all centred. Put several in a `CardRow` so they are the same size. With `to` the whole card is a link.
 */
export function IconCard({
  icon,
  title,
  children,
  footer,
  to,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  /** a value, a button or a chip at the bottom of the card */
  footer?: ReactNode;
  to?: string;
  className?: string;
}) {
  const body = (
    <>
      {icon && <span aria-hidden="true" className="text-pri [&_svg]:size-6">{icon}</span>}
      <span className="text-base font-semibold leading-snug text-t1">
        <IsoNode>{title}</IsoNode>
      </span>
      {children && <span className="text-sm leading-snug text-t2">{children}</span>}
      {footer && <span className="mt-auto flex flex-wrap justify-center gap-1.5 pt-1">{footer}</span>}
    </>
  );
  const cls = cn(
    'flex h-full min-w-0 flex-col items-center gap-1.5 rounded-lg border border-bd bg-s1 p-4 text-center shadow-1 no-underline',
    to && 'motion-state hover-lift transition-[background-color,box-shadow] hover:bg-fill-2',
    className,
  );
  return to ? (
    <AppLink to={to} className={cls}>
      {body}
    </AppLink>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/**
 * A small number card (round 7, G9): the value and its label centred, for rows of overview numbers ("90 יום", "50%").
 */
export function StatCard({ value, label, hint, icon, className }: { value: ReactNode; label: string; hint?: string; icon?: ReactNode; className?: string }) {
  return (
    <div title={hint} className={cn('flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-bd bg-s1 px-3 py-3 text-center shadow-1', className)}>
      {icon && <span aria-hidden="true" className="text-t2 [&_svg]:size-5">{icon}</span>}
      <b dir="auto" className="text-2xl leading-none font-semibold text-t1 tabular-nums">{value}</b>
      <span className="text-sm leading-tight text-t2">{label}</span>
    </div>
  );
}

/** The learner's own numbers in one strip (UX10): icon, value and label per number, split by thin rules. One row at every width; the icons go on a phone. */
export function StatStrip({ label, items }: { label: string; items: Array<{ icon: ReactNode; value: ReactNode; label: string }> }) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col divide-x divide-bd rounded-xl border border-bd bg-s1 py-3.5">
      {items.map((it) => (
        <div key={it.label} className="flex min-w-0 flex-col items-center justify-start gap-1 px-1.5 text-center lg:flex-row lg:justify-center lg:gap-3 lg:text-start">
          <span aria-hidden="true" className="text-t2 max-lg:hidden [&_svg]:size-5">{it.icon}</span>
          <b dir="ltr" className="text-2xl leading-none font-bold tabular-nums">{it.value}</b>
          <span className="text-sm leading-tight text-t2">{it.label}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Cards of one kind in rows of equal cards (round 7, G9; round 9 G2). `cols` is the most cards in a row (3 for קל / בינוני / קשה);
 * the cards always share the whole row (auto-fit) and drop to fewer columns when a card would get narrower than `min`.
 * Every card in a row is the same height.
 */
export function CardRow({ cols, min = '11rem', children, className, label }: { cols?: number; min?: string; children: ReactNode; className?: string; label?: string }) {
  return (
    <div
      role={label ? 'group' : undefined}
      aria-label={label}
      style={flowColumns(min, cols)}
      className={cn('grid auto-rows-fr', className)}
    >
      {children}
    </div>
  );
}

/**
 * The title row of a section inside a container (round 7, G11): the same look everywhere ("מתי משתמשים", "מופיע בשיעורים"),
 * an optional icon, the title, and actions at the end. Use it as the first child of a section.
 */
export function SectionHead({ title, icon, actions, as: Tag = 'h3', id, className }: { title: ReactNode; icon?: ReactNode; actions?: ReactNode; as?: 'h2' | 'h3' | 'h4'; id?: string; className?: string }) {
  return (
    <div className={cn('flex min-h-9 items-center gap-2 border-b border-bd pb-2', className)}>
      {icon && <span aria-hidden="true" className="grid shrink-0 place-items-center text-t2 [&_svg]:size-4.5">{icon}</span>}
      <Tag id={id} className="m-0 min-w-0 flex-1 text-base font-semibold leading-snug text-t1">
        {title}
      </Tag>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  );
}
