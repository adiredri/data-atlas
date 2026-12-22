import { useCallback, useId, useState, type ReactNode } from 'react';
import { ChevronsUpDown, EyeOff, ListFilter, X } from 'lucide-react';
import { cn } from './cn';
import { usePhone } from './device';
import { Sheet } from './Modal';

type Mode = 'open' | 'line' | 'hidden';

const readMode = (key: string): Mode => {
  try {
    const v = localStorage.getItem(key);
    if (v === 'line' || v === 'hidden') return v;
  } catch {
    /* private window */
  }
  return 'open';
};

/**
 * The filters of a screen (round 7, G2): a compact bar on top of the content container, never inside the side menu. It sticks to
 * the top of the content while the content scrolls. The reader can fold it to one line (the count and a summary of what is set)
 * or hide it to a small button; the choice is remembered per `id`.
 *
 * Put the controls in as children, each as a `FilterField` (a short label beside its control) or a `ToggleChip` row. `count` is
 * how many filters are set; with `onClear` a "נקה" button appears once one is. `end` holds things that are not filters (the result
 * count, a sort menu) at the end of the bar.
 */
export function FilterBar({
  id,
  label = 'סינון',
  count = 0,
  summary,
  onClear,
  end,
  sticky = true,
  layout = 'line',
  search,
  showLabel = 'הצגת התוצאות',
  children,
  className,
}: {
  id: string;
  /** the accessible name of the bar */
  label?: string;
  count?: number;
  /** what is set, in words, for the folded line ("SQL · קל") */
  summary?: ReactNode;
  onClear?: () => void;
  end?: ReactNode;
  sticky?: boolean;
  /**
   * `line` (default): one row that scrolls sideways. `wrap`: the controls are centred, spaced and wrap onto more rows (put each
   * row in its own element and use stacked `FilterField`s); the buttons of the bar stay at the top corners.
   */
  layout?: 'line' | 'wrap';
  /** a phone only: the search field that shares the one row with the filter button */
  search?: ReactNode;
  /** a phone only: the button that closes the sheet, best with the live count ("הצגת 106 תרגילים") */
  showLabel?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const key = `atlas:fb:${id}`;
  const [mode, setModeState] = useState<Mode>(() => readMode(key));
  const panel = useId();
  const setMode = useCallback(
    (m: Mode) => {
      setModeState(m);
      try {
        if (m === 'open') localStorage.removeItem(key);
        else localStorage.setItem(key, m);
      } catch {
        /* lasts until the page closes */
      }
    },
    [key],
  );

  const phone = usePhone();
  if (phone) return <PhoneFilters label={label} count={count} summary={summary} onClear={onClear} end={end} search={search} showLabel={showLabel} className={className}>{children}</PhoneFilters>;

  const badge = count > 0 && (
    <span className="grid h-5 min-w-5 place-items-center rounded-sm bg-pri px-1.5 text-xs font-semibold text-on-pri tabular-nums">{count}</span>
  );
  const iconBtn = 'motion-state hit-area grid size-7 shrink-0 place-items-center rounded-sm border-0 bg-transparent text-t2 transition-colors hover:bg-fill-2 hover:text-t1 [&_svg]:size-4';

  if (mode === 'hidden') {
    return (
      <div className={cn(sticky && 'sticky top-0 z-20', 'flex justify-end', className)}>
        <button
          type="button"
          onClick={() => setMode('open')}
          aria-label={`הצגת ${label}${count ? `, ${count} מסננים פעילים` : ''}`}
          className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-bd bg-s1 px-2.5 text-sm font-semibold text-t1 shadow-1 transition-colors hover:bg-fill-2"
        >
          <ListFilter aria-hidden="true" className="size-4 text-t2" />
          {label}
          {badge}
        </button>
      </div>
    );
  }

  const open = mode === 'open';
  const wrap = layout === 'wrap';
  return (
    <div
      role="search"
      aria-label={label}
      data-filterbar={mode}
      className={cn(
        'z-20 min-h-11 min-w-0 shrink-0 gap-2 rounded-lg border border-bd bg-s1/95 px-2.5 py-1 shadow-1 backdrop-blur-glass',
        // wrap: the buttons of the bar share one strip on top, the controls are centred under it across the whole width
        wrap && open ? 'grid grid-cols-[auto_minmax(0,1fr)] items-center gap-y-1 pb-3' : 'flex items-center',
        sticky && 'sticky top-0',
        className,
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setMode(open ? 'line' : 'open')}
        title={open ? 'קיפול לשורה אחת' : 'פתיחת המסננים'}
        className="motion-state inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border-0 bg-transparent px-1.5 text-sm font-semibold text-t1 transition-colors hover:bg-fill-2"
      >
        <ListFilter aria-hidden="true" className="size-4 text-t2" />
        <span className={cn(open && !wrap && 'sr-only')}>{label}</span>
        {badge}
      </button>
      {/* round 9: one line (mockup `.fb`); on a phone a longer row scrolls sideways, on a desktop it wraps so no filter hides (UX10) */}
      <div
        id={panel}
        className={cn(
          'flex min-h-8 min-w-0 flex-1 p-0.5',
          wrap && open ? 'col-span-full row-start-2 flex-col gap-3 px-2 py-0.5' : 'items-center gap-x-3 gap-y-1.5 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:[scrollbar-width:none] lg:flex-wrap',
        )}
      >
        {open ? children : <span className="min-w-0 truncate text-sm text-t2">{summary ?? (count ? `${count} מסננים פעילים` : 'הכול מוצג')}</span>}
      </div>
      <div className={cn('flex h-8 shrink-0 items-center gap-1', wrap && open && 'col-start-2 row-start-1 justify-self-end')}>
        {end}
        {onClear && count > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="motion-state inline-flex h-7 items-center gap-1 rounded-sm border-0 bg-transparent px-2 text-sm font-semibold text-pri-ink transition-colors hover:bg-fill-2"
          >
            <X aria-hidden="true" className="size-3.5" />
            {wrap ? 'נקה הכול' : 'נקה'}
          </button>
        )}
        <button type="button" onClick={() => setMode(open ? 'line' : 'open')} aria-label={open ? 'קיפול המסננים לשורה אחת' : 'פתיחת המסננים'} title={open ? 'קיפול לשורה אחת' : 'פתיחה'} className={iconBtn}>
          <ChevronsUpDown aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setMode('hidden')} aria-label={`הסתרת ${label}`} title="הסתרה" className={iconBtn}>
          <EyeOff aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * The filters of a phone (ADR 0038): always one row, the search field and a filter button of the same height with the number of filters
 * that are set. The filters open from the bottom, one under the other, so nothing hides at the end of a scrolling row.
 */
function PhoneFilters({ label, count, summary, onClear, end, search, showLabel, children, className }: { label: string; count: number; summary?: ReactNode; onClear?: () => void; end?: ReactNode; search?: ReactNode; showLabel: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div role="search" aria-label={label} data-filterbar="phone" className={cn('flex min-w-0 items-center gap-2', className)}>
      <div className="min-w-0 flex-1">{search ?? <span className="block truncate text-sm text-t2">{end ?? summary ?? (count ? `${count} מסננים פעילים` : 'הכול מוצג')}</span>}</div>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={count ? `${label}, ${count} מסננים פעילים` : label}
        onClick={() => setOpen(true)}
        className="hit-area relative grid size-searchbar shrink-0 place-items-center rounded-md border border-bd bg-s1 text-t1"
      >
        <ListFilter aria-hidden="true" className="size-5" />
        {count > 0 && <span className="absolute -inset-s-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-pri px-1 text-xs font-semibold text-on-pri tabular-nums">{count}</span>}
      </button>
      <Sheet open={open} onOpenChange={setOpen} title={label} hideTitle hideClose fit>
        <div className="grid gap-4">
          <button type="button" disabled={!count || !onClear} onClick={onClear} className="-mt-3 h-touch justify-self-end border-0 bg-transparent px-1 text-sm font-semibold text-pri-ink disabled:text-t3">
            איפוס
          </button>
          {children}
          {/* always in reach, however long the list of choices is */}
          <div className="sticky bottom-0 z-10 -mx-4 bg-s1 px-4 pt-2 shadow-[0_calc(var(--spacing)*8)_0_var(--s1)]">
            <button type="button" onClick={() => setOpen(false)} className="h-touch w-full rounded-md border-0 bg-pri text-md font-semibold text-on-pri">
              {showLabel}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

/** One filter in a `FilterBar`: a short label right beside its control, on one line. */
export function FilterField({
  label,
  icon,
  children,
  className,
  stacked,
}: {
  label: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  /** the label above its control (for a `wrap` bar) instead of beside it */
  stacked?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex shrink-0 gap-1.5', stacked ? 'flex-col items-stretch gap-1' : 'items-center whitespace-nowrap', 'phone:flex-col phone:items-stretch phone:gap-2', className)}>
      <span aria-hidden="true" className={cn('inline-flex shrink-0 items-center gap-1 text-t3 [&_svg]:size-4', stacked ? 'text-xs font-semibold text-t2' : 'text-sm', 'phone:text-md phone:font-semibold phone:text-t1')}>
        {icon}
        {label}
      </span>
      <div className={cn('flex items-center gap-1', stacked ? 'min-h-8 flex-wrap' : 'flex-nowrap', 'phone:flex-wrap phone:gap-2')}>{children}</div>
    </div>
  );
}

/**
 * A choice in a filter row (round 7, G10): a square-cornered tag that is set or not, not a round "AI" pill. Set: navy ring and
 * tint plus a weight change, so it never relies on colour alone. Use several in a `FilterField`; `aria-pressed` carries the state.
 */
export function ToggleChip({
  pressed,
  onPressedChange,
  icon,
  count,
  children,
  className,
  disabled,
}: {
  pressed: boolean;
  onPressedChange: (next: boolean) => void;
  icon?: ReactNode;
  /** a small number after the label (how many items have it) */
  count?: number;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        'motion-state inline-flex h-7 shrink-0 items-center gap-1.5 rounded-sm border px-2 text-sm whitespace-nowrap transition-colors [&_svg]:size-3.5 phone:h-searchbar phone:rounded-md phone:px-3',
        'disabled:cursor-not-allowed disabled:opacity-40',
        pressed ? 'border-transparent bg-pri-s font-semibold text-pri-ink ring-2 ring-inset ring-pri' : 'border-bd bg-s1 font-medium text-t1 hover:bg-fill-2',
        className,
      )}
    >
      {icon}
      {children}
      {count != null && <span className="text-xs text-t2 tabular-nums">{count}</span>}
    </button>
  );
}
