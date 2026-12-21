import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from './cn';
import { IsoNode } from './bidi';
import { Popover } from './Menu';

export interface MultiOption {
  value: string;
  label: string;
  /** how many items the choice would show (a dim number after the label) */
  count?: number;
}

const NORM = (s: string) => s.normalize('NFKD').replace(/[֑-ׇ]/g, '').toLowerCase().trim();

/** The chosen values as removable chips (square-cornered tags with an x), the first `max` of them and "+N" for the rest. */
function Chosen({ options, value, onChange, max }: { options: MultiOption[]; value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const label = (v: string) => options.find((o) => o.value === v)?.label ?? v;
  const shown = max == null ? value : value.slice(0, max);
  const rest = value.length - shown.length;
  return (
    <>
      {shown.map((v) => (
        <span key={v} className="inline-flex h-6 max-w-40 min-w-0 items-center rounded-sm bg-pri-s ps-2 text-xs font-semibold text-pri-ink">
          <span className="min-w-0 truncate">
            <IsoNode>{label(v)}</IsoNode>
          </span>
          <button
            type="button"
            aria-label={`הסר את ${label(v)}`}
            onClick={() => onChange(value.filter((x) => x !== v))}
            className="hit-area grid size-6 shrink-0 place-items-center rounded-sm border-0 bg-transparent text-pri-ink hover:bg-fill-2"
          >
            <X aria-hidden="true" className="size-3" />
          </button>
        </span>
      ))}
      {rest > 0 && <span className="shrink-0 text-xs font-semibold text-t2 tabular-nums">+{rest}</span>}
    </>
  );
}

/**
 * The list of a multi-select: a search box that narrows the options, then the options as a multi-select listbox (a checkbox
 * mark, the label, the count). Arrow keys move the active option, Enter toggles it, Backspace in an empty box removes the last
 * choice. The focus stays in the search box (the options are `aria-activedescendant`).
 */
function Panel({
  label,
  options,
  value,
  onChange,
  searchLabel,
  listClassName,
  autoFocus,
}: {
  label: string;
  options: MultiOption[];
  value: string[];
  onChange: (v: string[]) => void;
  searchLabel: string;
  listClassName?: string;
  autoFocus?: boolean;
}) {
  const [q, setQ] = useState('');
  const [active, setActiveState] = useState(0);
  // read by the key handler too: two quick key presses must not both see the old position
  const activeRef = useRef(0);
  const setActive = (n: number) => {
    activeRef.current = n;
    setActiveState(n);
  };
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => {
    const n = NORM(q);
    return n ? options.filter((o) => NORM(o.label).includes(n)) : options;
  }, [options, q]);
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);
  const at = Math.min(active, Math.max(0, shown.length - 1));
  useEffect(() => {
    // scroll the list itself, never the page or a clipping frame around it (scrollIntoView moves every ancestor)
    const box = list.current;
    const row = box?.querySelector('[data-active=true]');
    if (!box || !row) return;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop -= b.top - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }, [at, q]);
  // the page may take a moment to hand the new value back (the filters live in the address): two quick picks must both count
  const live = useRef(value);
  useEffect(() => {
    live.current = value;
  }, [value]);
  const commit = (next: string[]) => {
    live.current = next;
    onChange(next);
  };
  const toggle = (v: string) => commit(live.current.includes(v) ? live.current.filter((x) => x !== v) : [...live.current, v]);
  const key = (e: KeyboardEvent) => {
    const at = Math.min(activeRef.current, Math.max(0, shownRef.current.length - 1));
    const move = (to: number) => {
      e.preventDefault();
      setActive(to);
    };
    if (e.key === 'ArrowDown') move(Math.min(at + 1, shownRef.current.length - 1));
    else if (e.key === 'ArrowUp') move(Math.max(at - 1, 0));
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(shownRef.current.length - 1);
    else if (e.key === 'Enter') {
      e.preventDefault();
      const o = shownRef.current[at];
      if (o) toggle(o.value);
    } else if (e.key === 'Backspace' && q === '' && live.current.length > 0) commit(live.current.slice(0, -1));
  };
  return (
    <div className="grid min-w-0 gap-2">
      <label className="focus-ring-within flex h-9 items-center gap-1.5 rounded-sm bg-fill px-2.5 text-t2">
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <span className="sr-only">{searchLabel}</span>
        <input
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={shown[at] ? `${id}-${shown[at].value}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => (setQ(e.target.value), setActive(0))}
          onKeyDown={key}
          placeholder={searchLabel}
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-t1 outline-none placeholder:text-t3"
        />
      </label>
      <div
        ref={list}
        id={`${id}-list`}
        role="listbox"
        aria-multiselectable="true"
        aria-label={label}
        className={cn('scroll-start grid max-h-64 min-w-0 content-start gap-px overflow-y-auto overscroll-contain', listClassName)}
      >
        {shown.length === 0 && <p className="m-0 px-2 py-3 text-center text-sm text-t2">לא נמצא</p>}
        {shown.map((o, i) => {
          const on = value.includes(o.value);
          return (
            <div
              key={o.value}
              id={`${id}-${o.value}`}
              role="option"
              aria-selected={on}
              data-active={i === at}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (toggle(o.value), setActive(i))}
              className={cn(
                'motion-state flex min-h-touch cursor-pointer items-center gap-2 rounded-sm px-2 py-1 text-sm text-t1 transition-colors lg:min-h-ctl-sm',
                i === at ? 'bg-fill-2' : 'hover:bg-fill',
                on && 'font-semibold',
              )}
            >
              <span aria-hidden="true" className={cn('grid size-4 shrink-0 place-items-center rounded-full border', on ? 'border-transparent bg-pri text-on-pri' : 'border-bd bg-s1')}>
                {on && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1 truncate">
                <IsoNode>{o.label}</IsoNode>
              </span>
              {o.count != null && <span className="shrink-0 text-xs text-t2 tabular-nums">{o.count}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * A multi-select "chosen box" (Chosen.js style): the choices sit in the box as removable chips, the box opens a panel with a
 * search field and the list of options with their counts. `inline` draws the panel in place instead of in a popover (a phone
 * sheet), with the chips above it.
 */
export function MultiSelect({
  label,
  placeholder,
  searchLabel = 'חיפוש ברשימה',
  options,
  value,
  onChange,
  inline,
  icon,
  className,
  maxChips = 2,
  footer,
}: {
  label: string;
  /** shown in the box while nothing is chosen */
  placeholder: string;
  searchLabel?: string;
  options: MultiOption[];
  value: string[];
  onChange: (v: string[]) => void;
  inline?: boolean;
  icon?: ReactNode;
  className?: string;
  maxChips?: number;
  footer?: ReactNode;
}) {
  if (inline)
    return (
      <div role="group" aria-label={label} className={cn('grid min-w-0 gap-2', className)}>
        {value.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Chosen options={options} value={value} onChange={onChange} />
          </div>
        )}
        <Panel label={label} options={options} value={value} onChange={onChange} searchLabel={searchLabel} listClassName="max-h-60" />
        {footer}
      </div>
    );
  return (
    <div
      className={cn('flex min-h-8 min-w-0 items-center gap-1 rounded-sm border bg-s1 ps-1 transition-colors', value.length > 0 ? 'border-pri' : 'border-bd', className)}
    >
      <Chosen options={options} value={value} onChange={onChange} max={maxChips} />
      <Popover
        label={label}
        className="w-72 p-2"
        trigger={
          <button
            type="button"
            aria-haspopup="listbox"
            className="motion-state flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-sm border-0 bg-transparent px-2 text-start text-sm text-t1 hover:bg-fill-2"
          >
            {icon}
            <span className={cn('min-w-0 flex-1 truncate', value.length > 0 ? 'sr-only' : 'text-t2')}>{value.length > 0 ? `${label}: ${value.length}` : placeholder}</span>
            {value.length > 0 && <span aria-hidden="true" className="flex-1" />}
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-t3" />
          </button>
        }
      >
        <div className="grid gap-2">
          <Panel label={label} options={options} value={value} onChange={onChange} searchLabel={searchLabel} autoFocus />
          {value.length > 0 && (
            <button type="button" onClick={() => onChange([])} className="motion-state min-h-8 justify-self-start rounded-sm border-0 bg-transparent px-2 text-sm font-semibold text-pri-ink hover:bg-fill-2">
              נקה בחירה ({value.length})
            </button>
          )}
          {footer}
        </div>
      </Popover>
    </div>
  );
}
