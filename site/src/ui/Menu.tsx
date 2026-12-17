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
  | { type: 'separator' }
  /** a row of icon choices (the theme: sun, moon, automatic). Stays open when a choice is picked. */
  | { type: 'choice'; label: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string; icon: ReactNode }> };

function ChoiceRow({ e }: { e: Extract<MenuEntry, { type: 'choice' }> }) {
  return (
    <div role="group" aria-label={e.label} className="flex items-center gap-3 px-2.5 py-2">
      <span className="flex-1 text-sm text-t1">{e.label}</span>
      <div className="flex rounded-full bg-fill p-0.75">
        {e.options.map((o) => {
          const on = o.value === e.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-label={o.label}
              aria-pressed={on}
              title={o.label}
              onClick={() => e.onChange(o.value)}
              className={cn(
                'motion-state grid size-8 place-items-center rounded-full border-0 transition-colors [&_svg]:size-4',
                on ? 'bg-s1 text-pri-ink shadow-2' : 'bg-transparent text-t2 hover:text-t1',
              )}
            >
              {o.icon}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const LABEL = 'px-2.5 pt-2 pb-1 text-xs font-semibold text-t2';

const ITEM =
  'relative flex min-h-touch w-full cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm text-t1 outline-none ' +
  'lg:min-h-0 data-highlighted:bg-fill data-[disabled]:opacity-45';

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
  arrow = false,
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
  /** a small arrow from the menu to the trigger (every floating layer points at what opened it) */
  arrow?: boolean;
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
        <Sheet open={sheet} onOpenChange={setSheet} title={label} hideTitle hideClose fit>
          {header}
          <ul className="m-0 grid list-none gap-0.5 p-0" role="menu" aria-label={label}>
            {entries.map((e, i) =>
              e.type === 'separator' ? (
                <hr key={i} className="my-1 border-0 border-t border-bd" />
              ) : e.type === 'choice' ? (
                <li key={i} role="presentation">
                  <ChoiceRow e={e} />
                </li>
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
          sideOffset={arrow ? 10 : 6}
          collisionPadding={8}
          className={cn(GLASS_PANEL, 'min-w-menu max-w-(--radix-dropdown-menu-content-available-width) animate-pop p-1.5 data-[side=top]:origin-bottom', className)}
        >
          {arrow && <D.Arrow aria-hidden="true" width={16} height={8} className="fill-glass" />}
          {header}
          {entries.map((e, i) =>
            e.type === 'separator' ? (
              <D.Separator key={i} className="my-1 h-px bg-bd" />
            ) : e.type === 'choice' ? (
              <ChoiceRow key={i} e={e} />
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
  arrow,
  onOpenChange,
}: {
  trigger: ReactNode;
  children: ReactNode;
  label: string;
  className?: string;
  /** Draw a small arrow that points at the trigger. */
  arrow?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const container = usePortalContainer();
  return (
    <P.Root onOpenChange={onOpenChange}>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal container={container}>
        <P.Content
          dir="rtl"
          aria-label={label}
          align="start"
          sideOffset={arrow ? 10 : 6}
          collisionPadding={8}
          className={cn(GLASS_PANEL, 'max-w-(--radix-popover-content-available-width) animate-pop p-3.5 text-sm', className)}
        >
          {children}
          {arrow && <P.Arrow className="fill-glass" width={16} height={8} />}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
