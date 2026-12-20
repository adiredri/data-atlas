import type { ReactNode } from 'react';
import { cn } from './cn';
import { AppLink } from './link';

export interface TopTabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  /** a route: the tab is a link and the current one gets `aria-current="page"` */
  to?: string;
}

/**
 * A tab bar on top of a page that has no side rails (round 8, mockup `progress`): a thin container with the tabs at the
 * start, the chosen one with a navy ring, and `end` (a range menu, a button) at the end. The tabs wrap instead of
 * overflowing. Tabs with `to` are links (page routes); without it they are buttons that call `onChange`.
 */
export function TopTabs({
  items,
  value,
  onChange,
  label,
  end,
  sticky = true,
  className,
}: {
  items: TopTabItem[];
  value: string;
  onChange?: (id: string) => void;
  label: string;
  end?: ReactNode;
  sticky?: boolean;
  className?: string;
}) {
  const tab = 'motion-state inline-flex min-h-touch items-center gap-1.5 rounded-md border px-3 text-sm font-semibold no-underline transition-colors lg:min-h-ctl [&_svg]:size-4';
  return (
    <div className={cn('z-20 flex min-w-0 items-center gap-2 rounded-lg border border-bd bg-s1/95 px-2.5 py-1.5 shadow-1 backdrop-blur-glass', sticky && 'sticky top-0', className)}>
      <nav aria-label={label} className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
        {items.map((it) => {
          const on = it.id === value;
          const cls = cn(tab, on ? 'sel-mark border-pri bg-pri-s text-pri-ink' : 'border-transparent bg-transparent text-t2 hover:bg-fill-2 hover:text-t1');
          const body = (
            <>
              {it.icon && <span aria-hidden="true" className="grid shrink-0 place-items-center">{it.icon}</span>}
              {it.label}
            </>
          );
          return it.to ? (
            <AppLink key={it.id} to={it.to} aria-current={on ? 'page' : undefined} className={cls}>
              {body}
            </AppLink>
          ) : (
            <button key={it.id} type="button" aria-pressed={on} onClick={() => onChange?.(it.id)} className={cls}>
              {body}
            </button>
          );
        })}
      </nav>
      {end && <div className="flex shrink-0 items-center gap-1.5">{end}</div>}
    </div>
  );
}
