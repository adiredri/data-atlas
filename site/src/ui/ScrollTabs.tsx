import { useCallback, useEffect, useRef, useState } from 'react';
import { AppLink } from './link';
import { IsoNode } from './bidi';
import { cn } from './cn';

export interface ScrollTabItem {
  to: string;
  label: string;
}

type Fade = { left: boolean; right: boolean };

/**
 * A row of links between the pages of one area (hub, org world, friends, progress). It never wraps: on a screen
 * too narrow for all of it, it scrolls sideways, and a soft fade on the edge that still has links hiding shows
 * that there is more. The current link scrolls into view when the row opens.
 */
export function ScrollTabs({ items, label, isActive, className }: { items: ScrollTabItem[]; label: string; isActive: (to: string, index: number) => boolean; className?: string }) {
  const box = useRef<HTMLElement>(null);
  const [fade, setFade] = useState<Fade>({ left: false, right: false });

  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    const rtl = getComputedStyle(el).direction === 'rtl';
    // scrollLeft is 0 at the start edge in both directions; in RTL it grows negative toward the left
    const hiddenAtStart = pos > 1;
    const hiddenAtEnd = pos < max - 1;
    const next: Fade = rtl ? { right: hiddenAtStart, left: hiddenAtEnd } : { left: hiddenAtStart, right: hiddenAtEnd };
    setFade((cur) => (cur.left === next.left && cur.right === next.right ? cur : next));
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <nav
      ref={box}
      aria-label={label}
      onScroll={measure}
      data-fade-left={fade.left}
      data-fade-right={fade.right}
      className={cn('scroll-fade -mx-4 min-w-0 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden', className)}
    >
      <ul className="m-0 flex w-max list-none gap-1.5 p-0">
        {items.map((n, i) => {
          const on = isActive(n.to, i);
          return (
            <li key={n.to}>
              <AppLink
                to={n.to}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'motion-state inline-flex min-h-touch items-center whitespace-nowrap rounded-md border px-3.5 text-sm font-semibold no-underline transition-colors lg:min-h-ctl-sm phone:hit-area phone:min-h-9 phone:px-3',
                  on ? 'border-transparent bg-pri-s text-pri-ink' : 'border-bd bg-s1 text-t2 hover:text-t1',
                )}
              >
                <IsoNode>{n.label}</IsoNode>
              </AppLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
