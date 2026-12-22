import { useId, type ReactNode } from 'react';
import { Switch } from '@/ui';

/**
 * A labelled on/off switch in a row that is at least 44px tall and fully clickable.
 * The state is never shown by colour alone: the thumb moves, and a screen reader hears "on / off".
 */
export function Toggle({
  label,
  hint,
  checked,
  onCheckedChange,
  icon,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  icon?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-h-touch items-center gap-3 rounded-md py-1.5 phone:rounded-none">
      {icon && <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center text-t2 phone:hidden [&_svg]:size-5">{icon}</span>}
      <label htmlFor={id} className="grid min-w-0 flex-1 cursor-pointer gap-0.5">
        <span className="text-base font-semibold text-t1">{label}</span>
        {hint && <span className="text-sm text-t2">{hint}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}
