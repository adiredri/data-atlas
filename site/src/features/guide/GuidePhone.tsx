import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { AppLink, Button, PhoneNavBar, cn } from '@/ui';
import { Station as StationMark } from '@/ui/Station';
import { CARD, ICON, LinkRow, ROW } from '../lesson/phone/rows';
import { GUIDE, GUIDE_BY_ID } from './data';

/**
 * The guide on a phone: the first four steps on one line of stations, then every area as a row that opens in place. Closed, the whole
 * page is about two screens; nothing the desktop says is left out.
 */
export function GuidePhone({ first, look }: { first: readonly string[]; look: (id: string) => ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <PhoneNavBar heading title="מדריך לאתר" to="/more" />
      <ol aria-label="ארבעה צעדים ראשונים" className={CARD}>
        {first.map((id, i) => {
          const g = GUIDE_BY_ID.get(id);
          if (!g) return null;
          return (
            <li key={id}>
              <AppLink to={g.start.to} className={cn(ROW, 'py-0')}>
                <StationMark state="open" first={i === 0} last={i === first.length - 1} />
                <span className="grid min-w-0 flex-1 py-2">
                  <span className="text-md leading-snug font-semibold">{g.title}</span>
                  <span className="text-sm text-t2">{g.who}</span>
                </span>
              </AppLink>
            </li>
          );
        })}
      </ol>
      <h2 className="m-0 text-sm font-semibold text-t2">כל האזורים</h2>
      {GUIDE.map((g) => (
        <details key={g.id} className="group min-w-0 overflow-hidden rounded-xl border border-bd bg-s1">
          <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 px-3 py-1.5 [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className={ICON}>
              {look(g.id)}
            </span>
            <span className="min-w-0 flex-1 text-md font-semibold">{g.title}</span>
            <ChevronDown aria-hidden="true" className="size-4.5 shrink-0 text-t3 transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid gap-2 border-t border-bd px-3 py-3">
            <p className="m-0 text-prose">{g.what}</p>
            <ul className="m-0 list-none p-0">
              {g.parts.map((p) => (
                <li key={p.label} className="border-t border-bd first:border-t-0">
                  <LinkRow to={p.to} title={p.label} sub={p.text} className="px-0" />
                </li>
              ))}
            </ul>
            <p className="m-0 text-sm text-t2">
              <b className="text-t1">מתי להיכנס: </b>
              {g.who}
            </p>
            <AppLink to={g.start.to} className="no-underline">
              <Button tabIndex={-1} variant="secondary" className="w-full">
                {g.start.label}
              </Button>
            </AppLink>
          </div>
        </details>
      ))}
    </div>
  );
}
