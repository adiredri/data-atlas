import { type ReactNode, type Ref } from 'react';
import { cn } from './cn';
import { InfoTip } from './InfoTip';
import { NavTile, type Tone } from './shell/Nav';

/**
 * A card (round 4, C1): a soft surface with an optional grey header band. The header's content is padded away from the band's
 * edges (the title never touches or cuts it) and the body is only as tall as its content. `info` puts the long explanation in
 * an (i) next to the title; `actions` sit at the end of the band.
 */
export function Panel({
  title,
  icon,
  tone,
  info,
  infoLabel,
  actions,
  children,
  className,
  bodyClassName,
  as: Tag = 'section',
  id,
  spy,
}: {
  title?: ReactNode;
  icon?: ReactNode;
  /** round 9 (G9): draw `icon` on a small colour tile (24px), like the mockups' box headers; without it the icon is a quiet grey glyph */
  tone?: Tone;
  info?: ReactNode;
  infoLabel?: string;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  as?: 'section' | 'div' | 'article' | 'aside';
  id?: string;
  /** the `data-spy` value a scroll-spy side menu scrolls to */
  spy?: string;
}) {
  const named = typeof title === 'string' ? title : undefined;
  return (
    <Tag id={id} data-spy={spy} aria-label={named} className={cn('min-w-0 overflow-hidden rounded-lg border border-bd bg-s1 shadow-1', className)}>
      {(title || actions) && (
        <header className="flex min-h-11 items-center gap-2 border-b border-bd bg-fill-2 px-4 py-2">
          {icon &&
            (tone ? (
              <NavTile tone={tone} className="size-6 rounded-sm [&_svg]:size-3.5">{icon}</NavTile>
            ) : (
              <span aria-hidden="true" className="grid shrink-0 place-items-center text-t2 [&_svg]:size-4.5">{icon}</span>
            ))}
          {title && <h2 className="m-0 min-w-0 flex-1 truncate text-base font-semibold leading-snug text-t1">{title}</h2>}
          {info && <InfoTip label={infoLabel ?? `עוד על ${named ?? 'הכרטיס'}`}>{info}</InfoTip>}
          {actions && <div className="ms-auto flex shrink-0 items-center gap-1.5">{actions}</div>}
        </header>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </Tag>
  );
}

/**
 * The puzzle (round 4, C1): cards flow into as many columns as fit (`min` is the narrowest column), and each card is only as
 * tall as its own content, so a card never grows because its neighbour did. Order runs down the first column, then the next.
 */
export function FlowGrid({ min = '20rem', children, className }: { min?: string; children: ReactNode; className?: string }) {
  return (
    <div style={{ columnWidth: min }} className={cn('gap-4 [&>*]:mb-4 [&>*]:break-inside-avoid', className)}>
      {children}
    </div>
  );
}

/**
 * Side menu + content that are exactly the window tall (round 4, C2, LeetCode style): the page does not scroll; the menu and the
 * content container scroll on their own. From 1024px; below that the menu sits above the content and the page scrolls as usual.
 * `menu` is an `InnerSideMenu` (its width follows its own collapsed state). Give `contentRef` to a scroll-spy menu.
 * `bare` drops the content's card surface when the content brings its own containers.
 * `filters` (round 7, G2): a `FilterBar` on top of the content, outside its scroll, so it always shows. For a third rail use
 * `RailPane` from `@/ui/ListRail`.
 */
export function WindowPane({
  menu,
  filters,
  children,
  contentRef,
  bare,
  className,
  contentClassName,
  contentLabel,
}: {
  menu: ReactNode;
  filters?: ReactNode;
  children: ReactNode;
  contentRef?: Ref<HTMLDivElement>;
  bare?: boolean;
  className?: string;
  contentClassName?: string;
  contentLabel?: string;
}) {
  const content = (
    <div
      ref={contentRef}
      role={contentLabel ? 'region' : undefined}
      aria-label={contentLabel}
      // a scroll container that holds focusable content needs no tabindex; one that holds none must be reachable
      className={cn(
        // round 9 (G7): the scrollbar sits on the right, like the mockups (`scroll-start`: the box is LTR, its children RTL)
        'relative min-h-0 min-w-0 lg:scroll-start lg:overflow-y-auto lg:overscroll-contain',
        filters && 'flex-1',
        !bare && 'rounded-lg border border-bd bg-s1 p-4 shadow-1 [--entry-bg:var(--s1)]',
        contentClassName,
      )}
    >
      {children}
    </div>
  );
  return (
    <div className={cn('window-pane grid min-w-0 max-lg:gap-4 lg:grid-cols-[auto_minmax(0,1fr)]', className)}>
      {menu}
      {filters ? (
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          {filters}
          {content}
        </div>
      ) : (
        content
      )}
    </div>
  );
}

/**
 * One pane exactly the window tall, with no side menu (round 8, G2): for pages such as home that hold boxes only. From 1024px
 * the page does not scroll; the pane scrolls on its own and is the card the boxes sit in. Below 1024px it is the plain page.
 */
export function PagePane({ children, label, className, contentClassName }: { children: ReactNode; label?: string; className?: string; contentClassName?: string }) {
  return (
    <div className={cn('window-pane grid min-w-0 lg:grid-rows-[minmax(0,1fr)]', className)}>
      <div
        role={label ? 'region' : undefined}
        aria-label={label}
        className={cn(
          'relative min-h-0 min-w-0 lg:scroll-start lg:overflow-y-auto lg:overscroll-contain lg:rounded-lg lg:border lg:border-bd lg:bg-s1 lg:p-3 lg:shadow-1 lg:[--entry-bg:var(--s1)]',
          contentClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
