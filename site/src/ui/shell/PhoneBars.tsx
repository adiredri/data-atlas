import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { X } from 'lucide-react';
import { cn } from '../cn';
import { AppLink } from '../link';
import { IconBack } from '../icons';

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
  'grid size-touch shrink-0 place-items-center rounded-lg border border-glass-b bg-glass text-t1 no-underline shadow-1 backdrop-blur-glass backdrop-saturate-180 motion-spring hover-pop [&_svg]:size-5';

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
  className,
}: {
  title: ReactNode;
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
  const label = backLabel ?? (close ? 'סגירה' : 'חזרה');
  const icon = close ? <X aria-hidden="true" /> : <IconBack />;
  return (
    <div className={cn('sticky top-0 z-20 grid gap-2 py-2 before:absolute before:-inset-x-4 before:inset-y-0 before:-z-1 before:bg-bg lg:hidden', className)}>
      <div className="grid grid-cols-[var(--spacing-touch)_minmax(0,1fr)_var(--spacing-touch)] items-center gap-3">
        {to ? (
          <AppLink to={to} aria-label={label} className={GLASS_ROUND}>
            {icon}
          </AppLink>
        ) : (
          <button type="button" aria-label={label} onClick={() => void navigate(-1)} className={GLASS_ROUND}>
            {icon}
          </button>
        )}
        {heading ? (
          <h1 className="m-0 truncate text-center text-base font-semibold text-t1">{title}</h1>
        ) : (
          <p className="m-0 truncate text-center text-base font-semibold text-t1">{title}</p>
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
          'pointer-events-none fixed inset-x-0 top-0 z-20 grid h-11 place-items-center border-b bg-glass text-base font-semibold text-t1 backdrop-blur-glass backdrop-saturate-180 safe-pt motion-state transition-[opacity,border-color]',
          collapsed ? 'border-bd opacity-100' : 'border-transparent opacity-0',
        )}
      >
        {title}
      </div>
      <div className="flex items-center gap-3 pt-2 pb-3">
        <h1 className="m-0 min-w-0 flex-1 truncate font-display text-3xl font-bold leading-tight tracking-display text-t1">{title}</h1>
        {end}
      </div>
      <div ref={sentinel} aria-hidden="true" className="h-px" />
    </div>
  );
}
