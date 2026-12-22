import { useEffect, useRef, type ReactNode } from 'react';
import { Tabs as T, RadioGroup as R } from 'radix-ui';
import { cn } from './cn';
import { useGlide } from './glide';

export interface TabItem {
  value: string;
  label: ReactNode;
}

/**
 * Navigation between parts of one piece of content. A 2px ink line glides to the chosen tab (200ms).
 * On phone the tab row scrolls sideways and the chosen tab scrolls into view.
 * Arrow keys are reversed in RTL by Radix because we pass dir="rtl".
 */
export function Tabs({
  items,
  value,
  onValueChange,
  children,
  label,
  className,
}: {
  items: TabItem[];
  value: string;
  onValueChange: (v: string) => void;
  children?: ReactNode;
  label: string;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const pos = useGlide(listRef, '[role=tab][data-state=active]', value);
  // move the row itself and only when the choice changes: scrollIntoView on every render pulled the whole page back to the tabs
  useEffect(() => {
    const row = listRef.current;
    const tab = row?.querySelector('[role=tab][data-state=active]')?.getBoundingClientRect();
    if (!row || !tab) return;
    const box = row.getBoundingClientRect();
    if (tab.left < box.left) row.scrollLeft += tab.left - box.left;
    else if (tab.right > box.right) row.scrollLeft += tab.right - box.right;
  }, [value]);
  return (
    <T.Root dir="rtl" value={value} onValueChange={onValueChange} className={className}>
      <T.List
        ref={listRef}
        aria-label={label}
        className="relative flex gap-5 overflow-x-auto border-b border-bd [scrollbar-width:none]"
      >
        {items.map((it) => (
          <T.Trigger
            key={it.value}
            value={it.value}
            className={cn(
              'min-h-touch shrink-0 border-0 bg-transparent px-0 py-2 text-base font-semibold text-t2 lg:min-h-ctl',
              'motion-state transition-colors data-[state=active]:text-t1 hover:text-t1',
            )}
          >
            {it.label}
          </T.Trigger>
        ))}
        {pos && (
          <span
            aria-hidden="true"
            className="motion-state pointer-events-none absolute -bottom-px h-0.5 rounded-full bg-pri transition-[inset-inline-start,width]"
            style={{ insetInlineStart: pos.start, width: pos.size }}
          />
        )}
      </T.List>
      {children}
    </T.Root>
  );
}
export const TabPanel = T.Content;

/** A choice between 2 to 4 views of the same thing (SQL / PySpark / pandas). A white pill slides to the choice. */
export function SegmentedControl({
  items,
  value,
  onValueChange,
  label,
  className,
}: {
  items: TabItem[];
  value: string;
  onValueChange: (v: string) => void;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pos = useGlide(ref, '[role=radio][data-state=checked]', value);
  return (
    <R.Root
      ref={ref}
      dir="rtl"
      aria-label={label}
      value={value}
      onValueChange={(v) => v && onValueChange(v)}
      className={cn('relative grid w-full auto-cols-fr grid-flow-col rounded-seg sm:inline-grid sm:w-auto bg-fill p-0.75', className)}
    >
      {pos && (
        <span
          aria-hidden="true"
          className="motion-state pointer-events-none absolute inset-y-0.75 rounded-seg-thumb bg-s1 shadow-2 transition-[inset-inline-start,width]"
          style={{ insetInlineStart: pos.start, width: pos.size }}
        />
      )}
      {items.map((it) => (
        <R.Item
          key={it.value}
          value={it.value}
          className={cn(
            'relative z-1 min-h-touch rounded-seg-thumb border-0 bg-transparent px-3.5 text-sm font-medium text-t2 lg:min-h-ctl-sm',
            'motion-state transition-colors data-[state=checked]:text-t1',
          )}
        >
          {it.label}
        </R.Item>
      ))}
    </R.Root>
  );
}
