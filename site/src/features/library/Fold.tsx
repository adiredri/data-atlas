import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { IsoNode, cn } from '@/ui';

/** A part of a phone page that opens in place (ADR 0038): the title and one line while closed, everything inside once open. */
export function Fold({ title, hint, icon, open, children, id, className }: { title: ReactNode; hint?: ReactNode; icon?: ReactNode; open?: boolean; children: ReactNode; id?: string; className?: string }) {
  return (
    <details id={id} open={open} className={cn('group min-w-0 scroll-mt-14 rounded-lg border border-bd bg-s1', className)}>
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-2.5 px-3 py-1.5 [&::-webkit-details-marker]:hidden">
        {icon && <span aria-hidden="true" className="grid size-8.5 shrink-0 place-items-center rounded-md border border-bd text-pri-ink [&_svg]:size-4.5">{icon}</span>}
        <span className="grid min-w-0 flex-1">
          <span className="text-md font-semibold leading-snug text-t1">{typeof title === 'string' ? <IsoNode>{title}</IsoNode> : title}</span>
          {hint && <span className="truncate text-sm text-t2">{hint}</span>}
        </span>
        <ChevronDown aria-hidden="true" className="size-4.5 shrink-0 text-t3 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 px-3 pt-0.5 pb-3">{children}</div>
    </details>
  );
}
