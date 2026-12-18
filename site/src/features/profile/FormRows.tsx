import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/ui';
import { INPUT } from '../account/fields';

/**
 * The profile form as a list (Y4): every row has the label at the start (right side in Hebrew) and the control at the end, all rows
 * the same height, a hairline between rows. Hints and errors sit under the control, never next to the label.
 */
export function FormList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid divide-y divide-bd rounded-lg bg-fill px-3.5 sm:px-4', className)}>{children}</div>;
}

const ROW = 'grid grid-cols-[5.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-x-4';
const LABEL = 'text-sm font-semibold text-t2 leading-snug';
const CONTROL = 'h-ctl rounded-md bg-s1';

/** One row around any control. `htmlFor` is the id of the control; hints and errors go under it. */
export function FormRow({ label, htmlFor, hint, error, children, tall }: { label: string; htmlFor?: string; hint?: ReactNode; error?: string | null; children: ReactNode; /** a multi-line control: the label lines up with its first line */ tall?: boolean }) {
  return (
    <div className={cn(ROW, tall && 'items-start')}>
      <label htmlFor={htmlFor} className={cn(LABEL, tall && 'pt-2.5')}>
        {label}
      </label>
      <div className="grid min-w-0 gap-1">
        {children}
        {hint && (
          <p id={htmlFor ? `${htmlFor}-hint` : undefined} className="m-0 text-xs text-t2">
            {hint}
          </p>
        )}
        {error && (
          <p role="alert" className="m-0 text-xs font-semibold text-bad-ink">
            {error}
          </p>
        )}
      </div>
    </div>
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
        aria-describedby={hint ? `${id}-hint` : undefined}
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
