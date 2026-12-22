import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AppLink, IsoNode, cn } from '@/ui';

export interface PhoneRow {
  key: string;
  title: ReactNode;
  sub?: ReactNode;
  /** at the start: a picture or an icon tile */
  lead?: ReactNode;
  /** a short fact at the end (a length, a count) */
  end?: ReactNode;
  to?: string;
  onClick?: () => void;
}

const ROW = 'flex min-h-13 w-full items-center gap-3 border-0 bg-transparent px-3 py-1.5 text-start text-t1 no-underline active:bg-fill';

/** A grouped list of a phone (ADR 0038): one box, one row for each thing, a tap opens it. */
export function PhoneRows({ rows, label, className }: { rows: PhoneRow[]; label: string; className?: string }) {
  return (
    <ul aria-label={label} className={cn('m-0 list-none overflow-hidden rounded-lg border border-bd bg-s1 p-0', className)}>
      {rows.map((r) => {
        const body = (
          <>
            {r.lead}
            <span className="grid min-w-0 flex-1">
              <span className="truncate text-md font-semibold">{typeof r.title === 'string' ? <IsoNode>{r.title}</IsoNode> : r.title}</span>
              {r.sub && <span className="truncate text-sm text-t2">{typeof r.sub === 'string' ? <IsoNode>{r.sub}</IsoNode> : r.sub}</span>}
            </span>
            {r.end && <span className="shrink-0 text-sm text-t2">{r.end}</span>}
            <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0 text-t3" />
          </>
        );
        return (
          <li key={r.key} className="border-t border-bd first:border-t-0">
            {r.to ? (
              <AppLink to={r.to} className={ROW}>
                {body}
              </AppLink>
            ) : (
              <button type="button" onClick={r.onClick} className={ROW}>
                {body}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
