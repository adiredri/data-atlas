import type { ReactNode } from 'react';
import { cn } from './cn';
import { InfoTip } from './InfoTip';

/**
 * A form row (round 4, F1/F2). In a container at least 30rem wide the label sits on the start side and the field on the same
 * row; in a narrower one (a side panel, a phone) the label is above the field. The row answers to its own container, not the
 * window. Helper text goes in `hint`: it opens from an (i) beside the label instead of taking a line under the field.
 * Pass the id of the control as `htmlFor`; a group of controls (radio cards) passes `group` instead.
 */
export function FieldRow({
  label,
  htmlFor,
  hint,
  hintLabel,
  group,
  error,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  /** the accessible name of the (i), defaults to "עוד על <label>" when the label is plain text */
  hintLabel?: string;
  group?: boolean;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const Label = group ? 'span' : 'label';
  return (
    <div className="@container min-w-0">
      <div
        role={group ? 'group' : undefined}
        className={cn('grid min-w-0 gap-1.5 @min-[30rem]:grid-cols-[minmax(7rem,11rem)_minmax(0,1fr)] @min-[30rem]:items-center @min-[30rem]:gap-x-4', className)}
      >
        <span className="flex min-w-0 items-center gap-1">
          <Label {...(group ? {} : { htmlFor })} className="text-sm font-semibold text-t1">
            {label}
          </Label>
          {hint && <InfoTip label={hintLabel ?? `עוד על ${typeof label === 'string' ? label : 'השדה'}`}>{hint}</InfoTip>}
        </span>
        <div className="min-w-0">{children}</div>
        {error && (
          <p role="alert" className="m-0 text-sm text-bad-ink @min-[30rem]:col-start-2">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
