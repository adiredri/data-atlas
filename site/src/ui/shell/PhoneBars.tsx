import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Check, ChevronDown, ChevronLeft, Search, X } from 'lucide-react';
import { cn } from '../cn';
import { AppLink } from '../link';
import { IconBack } from '../icons';
import { usePhone } from '../device';
import { Sheet } from '../Modal';
import { openSearch } from '../openSearch';

/** While a phone bar is on screen the shell's own top bar steps aside (tokens.css: `html[data-phone-bar] [data-topbar]`). */
function useHideShellTopBar() {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-phone-bar', '');
    return () => root.removeAttribute('data-phone-bar');
  }, []);
}

/** The round "glass" button used in the phone bars (board K-19): back, close and the one action. */
export const GLASS_ROUND =
  'grid size-touch shrink-0 place-items-center rounded-lg border border-glass-b bg-glass text-t1 no-underline shadow-1 backdrop-blur-glass backdrop-saturate-180 motion-spring hover-pop [&_svg]:size-5 phone:border-0 phone:bg-transparent phone:backdrop-blur-none';

/** A round glass icon button for the bar's action slot. */
export function BarButton({ label, children, onClick, to }: { label: string; children: ReactNode; onClick?: () => void; to?: string }) {
  return to ? (
    <AppLink to={to} aria-label={label} className={GLASS_ROUND}>
      {children}
    </AppLink>
  ) : (
    <button type="button" aria-label={label} onClick={onClick} className={GLASS_ROUND}>
      {children}
    </button>
  );
}

/**
 * The bar of an inner phone screen (board K-19): a round glass back button at the start (right), the title centred, an
 * optional action at the end (left). `close` swaps the arrow for an X (lessons, sheets that are full screens). Without `to`,
 * "back" goes one step back in the history. Hidden from the `lg` breakpoint up, where the page has its own header.
 */
export function PhoneNavBar({
  title,
  to,
  close,
  backLabel,
  end,
  below,
  heading,
  sections,
  className,
}: {
  title: ReactNode;
  /** the pages of this area: on a phone the title opens a list of all of them, so none is hidden at the end of a scrolling row */
  sections?: PhoneSection[];
  /** render the title as the page's h1 (use when the page's own h1 is hidden on phones) */
  heading?: boolean;
  to?: string;
  close?: boolean;
  backLabel?: string;
  end?: ReactNode;
  /** a row under the bar, such as a segmented progress strip */
  below?: ReactNode;
  className?: string;
}) {
  useHideShellTopBar();
  const navigate = useNavigate();
  const phone = usePhone();
  const label = backLabel ?? (close ? 'סגירה' : 'חזרה');
  const icon = close ? <X aria-hidden="true" /> : <IconBack />;
  return (
    <div className={cn('sticky top-0 z-20 -mx-4 grid gap-2 bg-bg px-4 py-2 lg:hidden phone:gap-1 phone:px-2 phone:pt-[calc(var(--safe-top)+var(--spacing)*0.5)] phone:pb-0.5', className)}>
      <div className="grid grid-cols-[var(--spacing-touch)_minmax(0,1fr)_var(--spacing-touch)] items-center gap-3 phone:gap-1">
        {to ? (
          <AppLink to={to} aria-label={label} className={GLASS_ROUND}>
            {icon}
          </AppLink>
        ) : (
          <button type="button" aria-label={label} onClick={() => void navigate(-1)} className={GLASS_ROUND}>
            {icon}
          </button>
        )}
        {sections && phone ? (
          <SectionsTitle title={title} sections={sections} heading={heading} />
        ) : heading ? (
          <h1 className="m-0 truncate text-center text-base font-semibold text-t1 phone:text-md">{title}</h1>
        ) : (
          <p className="m-0 truncate text-center text-base font-semibold text-t1 phone:text-md">{title}</p>
        )}
        <span className="flex justify-end">{end}</span>
      </div>
      {below}
    </div>
  );
}

/**
 * The header of a tab-root phone screen (board K-19): a big title at the start with one round glass action at the end.
 * When the big title scrolls out of view a small centred title fades in on a glass bar, like a large title in iOS.
 * Hidden from the `lg` breakpoint up.
 */
export function LargeTitle({ title, end, className }: { title: ReactNode; end?: ReactNode; className?: string }) {
  useHideShellTopBar();
  const sentinel = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setCollapsed(!e!.isIntersecting), { rootMargin: [`-${Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize) * 3.5)}`, '0', '0', '0'].join('px ') + 'px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div className={cn('lg:hidden', className)}>
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none fixed inset-x-0 top-0 z-20 grid h-11 phone:hidden place-items-center border-b bg-glass text-base font-semibold text-t1 backdrop-blur-glass backdrop-saturate-180 safe-pt motion-state transition-[opacity,border-color]',
          collapsed ? 'border-bd opacity-100' : 'border-transparent opacity-0',
        )}
      >
        {title}
      </div>
      <div className="flex items-center gap-3 pt-2 pb-3 phone:min-h-topbar phone:gap-1 phone:pt-[var(--safe-top)] phone:pb-0">
        <h1 className="m-0 min-w-0 flex-1 truncate font-display text-3xl font-bold leading-tight tracking-display text-t1 phone:text-xl phone:tracking-normal">{title}</h1>
        {end}
      </div>
      <div ref={sentinel} aria-hidden="true" className="h-px" />
    </div>
  );
}

export interface PhoneSection {
  to: string;
  label: string;
  /** one short line about what is there */
  hint?: string;
  icon?: ReactNode;
  current?: boolean;
}

/** The title of an area on a phone: a tap opens every page of the area, as a list with one line about each. */
function SectionsTitle({ title, sections, heading }: { title: ReactNode; sections: PhoneSection[]; heading?: boolean }) {
  const [open, setOpen] = useState(false);
  const Tag = heading ? 'h1' : 'p';
  return (
    <>
      <Tag className="m-0 min-w-0 text-md font-semibold text-t1">
        <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="mx-auto flex h-touch max-w-full items-center gap-1 border-0 bg-transparent px-2">
          <span className="truncate">{title}</span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-t2" />
          <span className="sr-only">, כל החלקים</span>
        </button>
      </Tag>
      <Sheet open={open} onOpenChange={setOpen} title="כל החלקים" hideTitle hideClose fit>
        <ul className="-mx-2 m-0 list-none p-0">
          {sections.map((s) => (
            <li key={s.to} className="border-t border-bd first:border-t-0">
              <AppLink
                to={s.to}
                aria-current={s.current ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className={cn('flex min-h-touch items-center gap-3 rounded-sm px-2 py-1.5 text-t1 no-underline', s.current && 'bg-pri-s')}
              >
                {s.icon && <span className="grid size-9 shrink-0 place-items-center rounded-sm border border-bd bg-s1 text-pri-ink [&_svg]:size-5">{s.icon}</span>}
                <span className="grid min-w-0 flex-1">
                  <span className="text-md font-semibold">{s.label}</span>
                  {s.hint && <span className="truncate text-sm text-t2">{s.hint}</span>}
                </span>
                {s.current ? <Check aria-hidden="true" className="size-4.5 text-pri-ink" /> : <ChevronLeft aria-hidden="true" className="size-4.5 text-t3" />}
              </AppLink>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

/** Opens the search of the whole site from a phone bar. */
export function SearchButton() {
  return (
    <BarButton label="חיפוש" onClick={openSearch}>
      <Search aria-hidden="true" />
    </BarButton>
  );
}

/**
 * The one bar of a working screen on a phone (lesson, exercise, review, chat): its main action at the thumb. It takes the place of the
 * tab bar and stays above the keyboard. Renders nothing on an iPad or a desktop, where the page keeps its own controls.
 */
export function PhoneActionBar({ children, label = 'פעולות', className }: { children: ReactNode; label?: string; className?: string }) {
  const phone = usePhone();
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    if (!phone) return;
    const root = document.documentElement;
    root.setAttribute('data-phone-action', '');
    // iOS lays a fixed bar out under the keyboard; the visual viewport says how much of the window the keyboard covers
    const vv = window.visualViewport;
    const on = () => vv && setKeyboard(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv?.addEventListener('resize', on);
    vv?.addEventListener('scroll', on);
    return () => {
      root.removeAttribute('data-phone-action');
      vv?.removeEventListener('resize', on);
      vv?.removeEventListener('scroll', on);
    };
  }, [phone]);
  if (!phone) return null;
  return (
    <div
      role="group"
      aria-label={label}
      data-fab-avoid
      style={{ '--kb': `${keyboard}px`, bottom: 'var(--kb)' } as CSSProperties}
      className={cn('fixed inset-x-0 z-30 border-t border-bd bg-s1', !keyboard && 'safe-pb', className)}
    >
      <div className="flex items-center gap-2 px-4 py-2">{children}</div>
    </div>
  );
}

/** The first row of a phone screen that has no title bar (home, "more"): the page's own row takes the place of the shell's top bar. Use it inside `usePhone()`. */
export function PhoneTopRow({ children, className }: { children: ReactNode; className?: string }) {
  useHideShellTopBar();
  return <div className={cn('flex min-h-topbar items-center gap-2 pt-[var(--safe-top)]', className)}>{children}</div>;
}
