import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AppLink, cn } from '@/ui';

export const CARD = 'm-0 min-w-0 list-none overflow-hidden rounded-xl border border-bd bg-s1 p-0';
export const ROW = 'flex min-h-touch w-full items-center gap-3 border-0 bg-transparent px-3 py-1.5 text-start text-t1 no-underline';
export const ICON = 'grid size-9 shrink-0 place-items-center rounded-sm border border-bd bg-s1 text-pri-ink [&_svg]:size-5';

/** One row that leads somewhere: an icon, a title, one line under it. */
export function LinkRow({ to, onClick, icon, title, sub, className }: { to?: string; onClick?: () => void; icon?: ReactNode; title: ReactNode; sub?: ReactNode; className?: string }) {
  const body = (
    <>
      {icon && (
        <span aria-hidden="true" className={ICON}>
          {icon}
        </span>
      )}
      <span className="grid min-w-0 flex-1">
        <span className="text-md leading-snug font-semibold">{title}</span>
        {sub && <span className="text-sm text-t2">{sub}</span>}
      </span>
      <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0 text-t3" />
    </>
  );
  return to ? (
    <AppLink to={to} className={cn(ROW, className)}>
      {body}
    </AppLink>
  ) : (
    <button type="button" onClick={onClick} className={cn(ROW, className)}>
      {body}
    </button>
  );
}
