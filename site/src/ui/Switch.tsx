import { Switch as S } from 'radix-ui';
import { cn } from './cn';

/**
 * A modern toggle (round 4): a slim pill, soft grey when off, navy when on, with a round thumb that stretches a little while pressed.
 * No icon inside: the position and the colour say the state, and the row's label says what it is. Give it an accessible name
 * with `label` or an `aria-labelledby`. In a settings list use `SwitchRow`, which lines it up with its text.
 */
export function Switch({
  checked,
  onCheckedChange,
  label,
  className,
  ...rest
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
  'aria-labelledby'?: string;
}) {
  return (
    <S.Root
      dir="rtl"
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={label}
      className={cn(
        'group hit-area relative h-6 w-11 shrink-0 rounded-full border-0 bg-fill-2 p-0 shadow-[inset_0_0_0_1px_var(--bd)] motion-state transition-colors data-[state=checked]:bg-pri data-[state=checked]:shadow-none',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      <S.Thumb
        className={cn(
          'block size-5 rounded-full bg-on-sys shadow-2 transition-[inset-inline-start,width] duration-300 ease-spring',
          'absolute top-0.5 inset-s-0.5 group-active:w-6 data-[state=checked]:inset-s-5.5 group-data-[state=checked]:group-active:inset-s-4.5',
        )}
      />
    </S.Root>
  );
}
