import { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { DropdownMenu as D, Popover as P } from 'radix-ui';
import { cn } from './cn';
import { GLASS_PANEL } from './overlay';
import { usePortalContainer, useDevice } from './device';
import { Sheet } from './Modal';

export type MenuEntry =
  | { type: 'item'; label: string; onSelect: () => void; shortcut?: string; icon?: ReactNode; danger?: boolean; checked?: boolean }
  | { type: 'label'; label: string }
  | { type: 'separator' };

const LABEL = 'px-2.5 pt-2 pb-1 text-xs font-semibold text-t2';

const ITEM =
  'relative flex min-h-touch w-full cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm text-t1 outline-none ' +
  'lg:min-h-0 data-highlighted:bg-pri-s data-[disabled]:opacity-45';

/**
 * A floating menu. It opens above everything (top layer), starts at the trigger's inline-start edge,
 * flips upward when there is no room, and closes on Esc with focus returning to the trigger.
 * On phone, a menu with more than `sheetFrom` entries opens as a bottom sheet instead.
 */
export function Menu({
  trigger,
  entries,
  label,
  sheetFrom = 6,
  header,
  align = 'start',
  className,
}: {
  trigger: ReactNode;
  entries: MenuEntry[];
  label: string;
  sheetFrom?: number;
  /** a non-interactive block above the entries, e.g. who is signed in */
  header?: ReactNode;
  /** which edge of the trigger the menu lines up with: `end` for a trigger at the far end of a bar */
  align?: 'start' | 'end';
  className?: string;
}) {
  const container = usePortalContainer();
  const device = useDevice();
  const [sheet, setSheet] = useState(false);
  const useSheet = device === 'phone' && entries.filter((e) => e.type === 'item').length > sheetFrom;

  if (useSheet) {
    return (
      <>
        <span onClick={() => setSheet(true)} className="inline-flex">
          {trigger}
        </span>
        <Sheet open={sheet} onOpenChange={setSheet} title={label} detents={['half', 'full']}>
          {header}
          <ul className="m-0 grid list-none gap-0.5 p-0" role="menu" aria-label={label}>
            {entries.map((e, i) =>
              e.type === 'separator' ? (
                <hr key={i} className="my-1 border-0 border-t border-bd" />
              ) : e.type === 'label' ? (
                <li key={i} role="presentation" className={LABEL}>
                  {e.label}
                </li>
              ) : (
                <li key={i} role="none">
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setSheet(false);
                      e.onSelect();
                    }}
                    className={cn(ITEM, 'border-0 bg-transparent text-start', e.danger && 'text-bad-ink')}
                  >
                    {e.icon}
                    <span className="flex-1">{e.label}</span>
                    {e.checked && <Check className="size-4 text-pri-ink" aria-hidden="true" />}
                  </button>
                </li>
              ),
            )}
          </ul>
        </Sheet>
      </>
    );
  }

  return (
    <D.Root dir="rtl">
      <D.Trigger asChild>{trigger}</D.Trigger>
      <D.Portal container={container}>
        <D.Content
          aria-label={label}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          className={cn(GLASS_PANEL, 'min-w-menu max-w-(--radix-dropdown-menu-content-available-width) animate-pop p-1.5 data-[side=top]:origin-bottom', className)}
        >
          {header}
          {entries.map((e, i) =>
            e.type === 'separator' ? (
              <D.Separator key={i} className="my-1 h-px bg-bd" />
            ) : e.type === 'label' ? (
              <D.Label key={i} className={LABEL}>
                {e.label}
              </D.Label>
            ) : (
              <D.Item key={i} onSelect={e.onSelect} className={cn(ITEM, e.danger && 'text-bad-ink')}>
                {e.icon}
                <span className="flex-1">{e.label}</span>
                {e.checked && <Check className="size-4 text-pri-ink" aria-hidden="true" />}
                {e.shortcut && <kbd className="ms-auto text-xs text-t2">{e.shortcut}</kbd>}
              </D.Item>
            ),
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** A floating panel for richer content than a list of actions (a term definition, a filter form). */
export function Popover({
  trigger,
  children,
  label,
  className,
}: {
  trigger: ReactNode;
  children: ReactNode;
  label: string;
  className?: string;
}) {
  const container = usePortalContainer();
  return (
    <P.Root>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal container={container}>
        <P.Content
          dir="rtl"
          aria-label={label}
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className={cn(GLASS_PANEL, 'max-w-(--radix-popover-content-available-width) animate-pop p-3.5 text-sm', className)}
        >
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
