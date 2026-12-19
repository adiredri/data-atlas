import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/ui';
import { FieldRow } from '@/ui/FieldRow';
import { INPUT } from '../account/fields';

/**
 * The profile form as rows (round 4, F1/F2): every row has the label at the start and the control on the same row; in a narrow
 * container the label moves above the control (`FieldRow` answers to its own container). Helper text lives in an (i) next to the label.
 */
export function FormList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-3.5', className)}>{children}</div>;
}

const CONTROL = 'h-ctl rounded-md bg-s1';

/** One row around any control. `htmlFor` is the id of the control; the hint opens from an (i), errors show under the control. */
export function FormRow({ label, htmlFor, hint, error, children }: { label: string; htmlFor?: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <FieldRow label={label} {...(htmlFor ? { htmlFor } : {})} {...(hint ? { hint } : {})} {...(error ? { error } : {})}>
      {children}
    </FieldRow>
  );
}

export const ROW_INPUT = cn(INPUT, CONTROL, 'lg:h-ctl');

/** A text input in a row. Latin-only fields (links, numbers) pass `latin`. */
export function TextRow({ label, hint, error, latin = false, className, ...rest }: { label: string; hint?: ReactNode; error?: string | null; latin?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <FormRow label={label} htmlFor={id} hint={hint} error={error}>
      <input
        id={id}
        dir={latin ? 'ltr' : undefined}
        autoCapitalize={latin ? 'none' : undefined}
        autoCorrect={latin ? 'off' : undefined}
        spellCheck={latin ? false : undefined}
        aria-invalid={error ? true : undefined}
        className={cn(ROW_INPUT, latin && 'text-start', error && 'shadow-[inset_0_0_0_2px_var(--bad),0_0_0_4px_var(--bad-s)]', className)}
        {...rest}
      />
    </FormRow>
  );
}

/** A pick list in a row. */
export function SelectRow({ label, hint, value, onChange, children }: { label: string; hint?: ReactNode; value: string; onChange: (v: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <FormRow label={label} htmlFor={id} hint={hint}>
      <select id={id} className={cn(ROW_INPUT, 'appearance-none')} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </FormRow>
  );
}
