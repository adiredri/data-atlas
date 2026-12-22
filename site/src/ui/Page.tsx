import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from './cn';
import { InfoTip } from './InfoTip';

/**
 * Page widths by kind of page (ADR 0026). The root font is 16px on every screen, so a wider screen gets more room,
 * not bigger letters.
 *  - read:  lessons, terms, guide: a 720px text column (side panels sit next to it)
 *  - list:  arena, academies, hub, home: up to 1280px, grids add columns as the screen grows
 *  - split: library, org chart, friends, chat: up to 1440px (the shell widens its main for these)
 *  - form:  settings, profile, sign-in: a 640px form column
 */
export type PageKind = 'read' | 'list' | 'split' | 'form';

const WIDTH: Record<PageKind, string> = {
  read: 'max-w-read',
  list: 'max-w-page',
  split: 'max-w-split',
  form: 'max-w-form',
};

export function Page({ kind = 'list', className, children }: { kind?: PageKind; className?: string; children: ReactNode }) {
  return (
    <div data-layout={kind} className={cn('mx-auto grid w-full min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4', WIDTH[kind], className)}>
      {children}
    </div>
  );
}

/**
 * The page's title row: the title and an optional one-line lead on the start side, actions (a search field, a
 * button) on the end side, on one row from 1024px. On a phone the title can stay visually hidden when the phone
 * bar already shows it.
 */
export function PageHeader({
  title,
  lead,
  actions,
  hideTitleOnPhone = false,
  className,
}: {
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  hideTitleOnPhone?: boolean;
  className?: string;
}) {
  return (
    <header className={cn(hideTitleOnPhone && !actions && 'max-lg:sr-only', 'flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-end lg:gap-6', className)}>
      {/* from 1024px the title lives in the top bar (round 4, R1): the h1 stays for screen readers and the lead moves into an (i) */}
      <div className={cn('grid min-w-0 gap-1 lg:sr-only', hideTitleOnPhone && 'max-lg:sr-only')}>
        <h1 className="text-2xl font-semibold text-balance lg:text-3xl">{title}</h1>
        {lead && <p className="max-w-prose text-t2 text-pretty">{lead}</p>}
      </div>
      {lead && typeof title === 'string' && (
        <span className="max-lg:hidden">
          <InfoTip label={`עוד על ${title}`}>{lead}</InfoTip>
        </span>
      )}
      {actions && <div className="flex shrink-0 items-center gap-2 lg:w-find">{actions}</div>}
    </header>
  );
}

/** An in-page search field: never wider than 480px, so it reads as a field and not a stripe across the page. Filtering follows 120ms after the last key, so a long list is not re-filtered on every letter. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // the value changed from outside (a reset, the URL): show it
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (v: string, wait = 120) => {
    setText(v);
    clearTimeout(timer.current);
    if (wait === 0) onChange(v);
    else timer.current = setTimeout(() => onChange(v), wait);
  };
  return (
    <label className={cn('flex h-touch w-full max-w-find items-center gap-2 rounded-md bg-fill px-4 focus-ring-within lg:h-ctl phone:h-searchbar phone:max-w-none phone:px-3', className)}>
      <Search className="size-4.5 shrink-0 text-t3" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={text}
        onChange={(e) => change(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 border-0 bg-transparent text-base text-t1 focus-visible:outline-none placeholder:text-t3 [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button type="button" onClick={() => change('', 0)} aria-label="ניקוי החיפוש" className="hit-area -me-1.5 grid size-7 shrink-0 place-items-center rounded-full text-t3 hover:bg-s2 hover:text-t1">
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </label>
  );
}

/**
 * The row under the header of a list page: filters on the start side, the live result count on the end side.
 * The count is a status region, so a screen reader hears it change.
 */
export function ListToolbar({ children, count, className }: { children?: ReactNode; count?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {children}
      {count != null && (
        <span role="status" className="ms-auto text-sm text-t2 tabular-nums">
          {count}
        </span>
      )}
    </div>
  );
}
