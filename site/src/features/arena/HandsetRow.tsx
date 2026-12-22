import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AppLink } from '@/ui';

const ROW = 'flex min-h-touch w-full items-center gap-3 border-0 bg-transparent px-3 py-2 text-start text-t1 no-underline';

/** One row of a phone list: an icon tile, a title with one line under it, and where a tap goes. */
export function HandsetRow({ icon, title, sub, end, to, onClick }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; to?: string; onClick?: () => void }) {
  const body = (
    <>
      {icon && <span className="grid size-9 shrink-0 place-items-center rounded-sm border border-bd text-pri-ink [&_svg]:size-5">{icon}</span>}
      <span className="grid min-w-0 flex-1">
        <span className="text-md leading-snug font-semibold">{title}</span>
        {sub && <span className="text-sm text-t2">{sub}</span>}
      </span>
      {end}
      {(to || onClick) && <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0 text-t3" />}
    </>
  );
  if (to)
    return (
      <AppLink to={to} className={ROW}>
        {body}
      </AppLink>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={ROW}>
        {body}
      </button>
    );
  return <div className={ROW}>{body}</div>;
}

/** The card around a run of rows, with a hairline between them. */
export function HandsetList({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-xl border border-bd bg-s1 [&>*:not(:first-child)]:border-t [&>*:not(:first-child)]:border-solid [&>*:not(:first-child)]:border-bd">{children}</div>;
}
