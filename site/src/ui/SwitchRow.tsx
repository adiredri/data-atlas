import type { ReactNode } from 'react';
import { cn } from './cn';
import { InfoTip } from './InfoTip';
import { Switch } from './Switch';

/**
 * A setting row: the label (and an optional (i) with the long text) on the start side, the switch on the end side, vertically
 * centred on the same line. The whole row is one control: a click on the label flips the switch.
 */
export function SwitchRow({
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
  id,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
  id: string;
  className?: string;
}) {
  return (
    <div className={cn('flex min-h-ctl items-center gap-3', className)}>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-base text-t1">
        {label}
      </label>
      {hint && <InfoTip label={`עוד על ${typeof label === 'string' ? label : 'ההגדרה'}`}>{hint}</InfoTip>}
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} {...(disabled ? { disabled } : {})} />
    </div>
  );
}
