import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Eye, EyeOff, ShieldCheck, type LucideIcon } from 'lucide-react';
import { cn } from '@/ui';
import { FieldRow } from '@/ui/FieldRow';

export const INPUT =
  'h-touch w-full rounded-md border-0 bg-s1 ps-3.5 pe-3.5 text-base text-t1 shadow-[inset_0_0_0_1px_var(--bd)] placeholder:text-t3 lg:h-ctl ' +
  'motion-state transition-shadow outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--pri),0_0_0_4px_var(--pri-s)] disabled:opacity-45';

/** A labelled text field. Latin-only fields (username, codes) pass `latin` so typing and display run left to right. */
export function Field({
  label,
  hint,
  error,
  latin = false,
  icon: Icon,
  end,
  required,
  row = false,
  className,
  ...rest
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  latin?: boolean;
  /** a small icon at the start of the field */
  icon?: LucideIcon;
  /** a control at the end of the field (the password eye) */
  end?: ReactNode;
  required?: boolean;
  /** a form row (round 4, F1/F2): the label beside the field in a wide container, the hint in an (i) */
  row?: boolean;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;
  if (row) {
    return (
      <FieldRow
        htmlFor={id}
        label={
          <>
            {label}
            {required && (
              <span aria-hidden="true" className="ms-0.5 text-bad">
                *
              </span>
            )}
          </>
        }
        hintLabel={`עוד על ${label}`}
        {...(hint ? { hint } : {})}
        {...(error ? { error } : {})}
      >
        <div className="relative">
        {Icon && <Icon aria-hidden="true" className="pointer-events-none absolute inset-s-3.5 top-1/2 size-4.5 -translate-y-1/2 text-t2" />}
        <input
          id={id}
          dir={latin ? 'ltr' : undefined}
          autoCapitalize={latin ? 'none' : undefined}
          autoCorrect={latin ? 'off' : undefined}
          spellCheck={latin ? false : undefined}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          
          className={cn(INPUT, Icon && 'ps-10', end && 'pe-11', latin && 'text-start', error && 'shadow-[inset_0_0_0_2px_var(--bad),0_0_0_4px_var(--bad-s)]', className)}
          {...rest}
        />
        {end && <div className="absolute inset-e-1.5 top-1/2 -translate-y-1/2">{end}</div>}
      </div>
      </FieldRow>
    );
  }
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="px-1 text-sm font-semibold text-t2">
        {label}
        {required && (
          <span aria-hidden="true" className="ms-0.5 text-bad">
            *
          </span>
        )}
      </label>
      <div className="relative">
        {Icon && <Icon aria-hidden="true" className="pointer-events-none absolute inset-s-3.5 top-1/2 size-4.5 -translate-y-1/2 text-t2" />}
        <input
          id={id}
          dir={latin ? 'ltr' : undefined}
          autoCapitalize={latin ? 'none' : undefined}
          autoCorrect={latin ? 'off' : undefined}
          spellCheck={latin ? false : undefined}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={describedBy}
          className={cn(INPUT, Icon && 'ps-10', end && 'pe-11', latin && 'text-start', error && 'shadow-[inset_0_0_0_2px_var(--bad),0_0_0_4px_var(--bad-s)]', className)}
          {...rest}
        />
        {end && <div className="absolute inset-e-1.5 top-1/2 -translate-y-1/2">{end}</div>}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="m-0 px-1 text-xs text-t2">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="m-0 px-1 text-xs font-semibold text-bad-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/** A password field with an eye that shows or hides it (hidden by default). */
export function PasswordField({ label = 'סיסמה', ...rest }: Omit<Parameters<typeof Field>[0], 'type' | 'end' | 'icon'>) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      label={label}
      latin
      icon={ShieldCheck}
      type={shown ? 'text' : 'password'}
      end={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
          aria-pressed={shown}
          className="hit-area grid size-9 place-items-center rounded-full border-0 bg-transparent text-t2 motion-state transition-colors hover:bg-fill hover:text-t1"
        >
          {shown ? <EyeOff aria-hidden="true" className="size-4.5" /> : <Eye aria-hidden="true" className="size-4.5" />}
        </button>
      }
      {...rest}
    />
  );
}

export type Strength = { level: 0 | 1 | 2 | 3 | 4; label: string };
/** A rough strength read for instant feedback only (the server rule is 8 characters): length and variety. */
export function passwordStrength(p: string): Strength {
  if (!p) return { level: 0, label: '' };
  if (p.length < 8) return { level: 1, label: 'חלשה' };
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  const score = (p.length >= 12 ? 2 : p.length >= 10 ? 1 : 0) + (variety >= 3 ? 2 : variety === 2 ? 1 : 0);
  if (score >= 4) return { level: 4, label: 'חזקה' };
  if (score === 3) return { level: 3, label: 'טובה' };
  return { level: 2, label: 'בינונית' };
}
const METER = ['', 'bg-bad', 'bg-warn', 'bg-pri', 'bg-ok'];

/** Four bars that fill and change colour as the password gets stronger. The word is always written too. */
export function StrengthMeter({ password }: { password: string }) {
  const { level, label } = passwordStrength(password);
  return (
    <div className="grid gap-1.5 px-1" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <i key={i} className={cn('h-1.5 flex-1 rounded-full motion-state transition-colors', i <= level ? METER[level] : 'bg-fill')} />
        ))}
      </div>
      <p className="m-0 text-xs text-t2">{label ? `חוזק הסיסמה: ${label}` : 'לפחות 8 תווים. ככל שהיא ארוכה ומגוונת יותר, היא חזקה יותר.'}</p>
    </div>
  );
}

/** The centred card used by login, signup and recovery. */
export function AuthCard({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-form gap-5 py-6">
      <header className="grid gap-1.5 text-center">
        <h1 className="m-0 text-2xl font-bold text-t1">{title}</h1>
        {lead && <p className="m-0 text-t2">{lead}</p>}
      </header>
      <div className="grid gap-4 rounded-xl bg-s1 p-5 shadow-2">{children}</div>
    </div>
  );
}
