import { Switch as S } from 'radix-ui';
import { Check } from 'lucide-react';
import { cn } from './cn';

/**
 * A modern toggle (not the iOS green one): soft grey track, navy when on, a thumb with a gentle shadow and a small check inside when on.
 * The thumb moves with a spring. Give it an accessible name with `label` or an `aria-labelledby`.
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
        'group relative h-8 w-13 shrink-0 rounded-full bg-fill motion-state transition-colors data-[state=checked]:bg-pri',
        'disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      <S.Thumb
        className={cn(
          'grid size-6 place-items-center rounded-full bg-on-sys text-pri shadow-2 transition-[inset-inline-start,width] duration-300 ease-spring',
          'absolute top-1 inset-s-1 group-active:w-7 data-[state=checked]:inset-s-6 group-data-[state=checked]:group-active:inset-s-5',
        )}
      >
        <Check aria-hidden="true" strokeWidth={3.4} className="size-3 opacity-0 transition-opacity group-data-[state=checked]:opacity-100" />
      </S.Thumb>
    </S.Root>
  );
}
