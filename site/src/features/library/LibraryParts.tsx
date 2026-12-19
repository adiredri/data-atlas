import { useRef, useState, type ReactNode } from 'react';
import { PanelRight, PenLine, Search } from 'lucide-react';
import { AppLink, IsoNode, cn } from '@/ui';
import { ResizeHandle, useRememberedWidth } from '@/ui/ResizeHandle';
import { NavTile, type Tone } from '@/ui/shell/Nav';
import { Tile, type TileTone } from '@/ui/kit';
import { DOMAIN_GLYPH } from './EntryMark';

/**
 * A container of the library and project pages (round 8): a coloured icon tile and the title in a white header, a hairline,
 * then the body. It is only as tall as its content (G3); two boxes in a row are not stretched to match.
 */
export function Box({
  title,
  icon,
  tone = 'navy',
  actions,
  children,
  className,
  bodyClassName,
  as: Tag = 'section',
}: {
  title: ReactNode;
  icon?: ReactNode;
  tone?: TileTone;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  as?: 'section' | 'div' | 'article';
}) {
  const named = typeof title === 'string' ? title : undefined;
  return (
    <Tag aria-label={named} className={cn('min-w-0 overflow-hidden rounded-lg border border-bd bg-s1 shadow-1', className)}>
      <header className="flex min-h-12 items-center gap-2.5 border-b border-bd px-4 py-2">
        {icon && <Tile icon={icon} tone={tone} size="s" />}
        <h2 className="m-0 min-w-0 flex-1 text-base font-semibold leading-snug text-t1">{typeof title === 'string' ? <IsoNode>{title}</IsoNode> : title}</h2>
        {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </Tag>
  );
}

const TONES: Tone[] = ['orange', 'yellow', 'teal', 'blue', 'purple', 'indigo', 'pink', 'green', 'red'];

export interface CategoryRow {
  id: string;
  label: string;
  count: number;
  /** a domain id for the glyph; none for "all" */
  glyph?: string;
  icon?: ReactNode;
  tone?: Tone;
}

/**
 * The second rail of the library (round 8, G1): a search box on top, then the categories with their counts and the other
 * things of the library. No title: the page title is in the top bar. It folds to a strip of tiles and its edge drags to resize,
 * both remembered; the scrollbar sits on the start (right) side like every rail.
 */
export function LibraryRail({
  query,
  onQuery,
  categories,
  activeId,
  onPick,
  extra,
  activeExtra,
  onSubmitQuery,
}: {
  query: string;
  onQuery: (q: string) => void;
  categories: CategoryRow[];
  activeId: string;
  onPick: (id: string) => void;
  extra?: Array<{ id: string; label: string; to: string; count?: number; icon: ReactNode; tone: Tone }>;
  /** the `extra` row of the page that is open */
  activeExtra?: string;
  /** Enter in the search box (the notebook page sends it to the library) */
  onSubmitQuery?: () => void;
}) {
  const key = 'atlas:rail:library-cats';
  const ref = useRef<HTMLElement>(null);
  const [collapsed, setCollapsedState] = useState(() => {
    try {
      return localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });
  const setCollapsed = (v: boolean) => {
    setCollapsedState(v);
    try {
      if (v) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    } catch {
      /* lasts until the page closes */
    }
  };
  const w = useRememberedWidth('atlas:rail-w:library-cats', 14.5, 12, 26);
  const tile = (c: CategoryRow, i: number) => {
    const Glyph = c.glyph ? DOMAIN_GLYPH[c.glyph] : undefined;
    return (
      <span data-mark className="grid shrink-0 place-items-center">
        <NavTile tone={c.tone ?? TONES[i % TONES.length] ?? 'orange'} className="size-8 rounded-sm [&_svg]:size-4.5">
          {c.icon ?? (Glyph ? <Glyph /> : null)}
        </NavTile>
      </span>
    );
  };
  const rowCls = (on: boolean) =>
    cn('piano-row flex min-h-touch w-full min-w-0 items-center gap-2.5 border-0 px-2 py-1.5 text-start text-t1 no-underline lg:min-h-ctl', on ? 'bg-s1 shadow-1 ring-1 ring-inset ring-bd' : 'bg-transparent');
  const label = 'קטגוריות המילון';
  return (
    <nav
      ref={ref}
      aria-label={label}
      data-chrome="list-rail"
      data-collapsed={collapsed || undefined}
      style={{ '--rail-w': `${w.width}rem` } as React.CSSProperties}
      className={cn(
        'relative flex min-h-0 min-w-0 flex-col rounded-lg border border-bd bg-s1 shadow-1 lg:h-full lg:w-(--rail-w) lg:rounded-none lg:border-0 lg:border-e lg:shadow-none',
        'motion-layer transition-[width] duration-300 ease-out motion-reduce:transition-none',
        collapsed && 'lg:w-16',
      )}
    >
      {collapsed ? (
        <ul className="ism-fade m-0 grid min-h-0 flex-1 list-none content-start justify-items-center gap-1 overflow-y-auto p-2 pt-3 max-lg:hidden">
          {categories.map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                title={c.label}
                aria-label={c.label}
                aria-current={c.id === activeId ? 'true' : undefined}
                onClick={() => onPick(c.id)}
                className={cn('motion-state grid size-10 place-items-center rounded-md border-0 bg-transparent transition-colors hover:bg-fill-2', c.id === activeId && 'bg-pri-s ring-2 ring-inset ring-pri')}
              >
                {tile(c, i)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className={cn('scroll-start min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain', collapsed && 'lg:hidden')}>
        <div className="ism-fade grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2 p-2">
          <form role="search" onSubmit={(e) => (e.preventDefault(), onSubmitQuery?.())} className="grid">
          <label className="focus-ring-within flex h-9 items-center gap-1.5 rounded-md bg-fill px-2.5 text-sm text-t2">
            <Search aria-hidden="true" className="size-4 shrink-0" />
            <span className="sr-only">חיפוש במילון</span>
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="חיפוש בספרייה"
              className="min-w-0 flex-1 border-0 bg-transparent text-sm text-t1 outline-none placeholder:text-t3"
            />
          </label>
          </form>
          <h2 className="m-0 mt-2 px-2 text-xs font-semibold text-t2">מילון</h2>
          <ul className="piano-list m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-0.5 p-0">
            {categories.map((c, i) => {
              const on = c.id === activeId;
              return (
                <li key={c.id} className="min-w-0">
                  <button type="button" aria-current={on ? 'true' : undefined} onClick={() => onPick(c.id)} className={rowCls(on)}>
                    {tile(c, i)}
                    <span className={cn('min-w-0 flex-1 truncate text-sm', on ? 'font-bold text-pri-ink' : 'font-semibold')}>
                      <IsoNode>{c.label}</IsoNode>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-t2 tabular-nums">{c.count}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {extra && extra.length > 0 && (
            <>
              <h2 className="m-0 mt-2 px-2 text-xs font-semibold text-t2">ספרייה</h2>
              <ul className="piano-list m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-0.5 p-0">
                {extra.map((x) => (
                  <li key={x.id} className="min-w-0">
                    <AppLink to={x.to} aria-current={x.id === activeExtra ? 'page' : undefined} className={rowCls(x.id === activeExtra)}>
                      <span data-mark className="grid shrink-0 place-items-center">
                        <NavTile tone={x.tone} className="size-8 rounded-sm [&_svg]:size-4.5">{x.icon}</NavTile>
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{x.label}</span>
                      {x.count != null && <span className="shrink-0 text-xs font-semibold text-t2 tabular-nums">{x.count}</span>}
                    </AppLink>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      <div className={cn('flex shrink-0 items-center border-t border-bd px-3 py-2 max-lg:hidden', collapsed ? 'justify-center px-0' : 'justify-end')}>
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? `פתיחת ${label}` : `כיווץ ${label}`}
          title={collapsed ? `פתיחת ${label}` : `כיווץ ${label}`}
          aria-expanded={!collapsed}
          className="motion-state hit-area grid size-8 shrink-0 place-items-center rounded-sm border-0 bg-transparent text-t2 transition-colors hover:bg-fill-2 hover:text-t1"
        >
          <PanelRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      {!collapsed && <ResizeHandle target={ref} width={w.width} min={w.min} max={w.max} onWidth={w.setWidth} onReset={w.reset} label={`שינוי רוחב ${label}`} />}
    </nav>
  );
}

export const NOTEBOOK_ROW = { id: 'notebook', label: 'פנקס מונחים חסרים', to: '/me/notebook', icon: <PenLine />, tone: 'red' as Tone };
