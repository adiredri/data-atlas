import { useId, useState } from 'react';
import { Check } from 'lucide-react';
import { Button, cn } from '@/ui';
import { Field, INPUT } from '../account/fields';

const OTHER = '__other__';
const ROLES = ['Data Analyst', 'BI Developer', 'Data Engineer', 'Analytics Engineer', 'Data Scientist', 'ML Engineer', 'Data Architect', 'Software Engineer', 'Product Manager', 'סטודנט/ית', 'מנהל/ת דאטה'];

/** A pick list with a last entry "אחר..." that opens a free text field (board K-11). A value that is not in the list starts as "other". */
export function RoleSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const [other, setOther] = useState(() => !!value && !ROLES.includes(value));
  const shown = other ? OTHER : value;
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <label htmlFor={id} className="px-1 text-sm font-semibold text-t2">
          {label}
        </label>
        <select
          id={id}
          className={cn(INPUT, 'appearance-none')}
          value={shown}
          onChange={(e) => {
            if (e.target.value === OTHER) {
              setOther(true);
              onChange('');
            } else {
              setOther(false);
              onChange(e.target.value);
            }
          }}
        >
          <option value="">לא נבחר</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
          <option value={OTHER}>אחר...</option>
        </select>
      </div>
      {other && <Field label={`${label}: תיאור חופשי`} maxLength={60} value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

/** Years of experience as a pick list (0 to 40 and more) instead of typing a number. */
export function ExperienceSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="px-1 text-sm font-semibold text-t2">
        שנות ניסיון
      </label>
      <select id={id} className={cn(INPUT, 'appearance-none')} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">לא צוין</option>
        {Array.from({ length: 41 }, (_, i) => (
          <option key={i} value={String(i)}>
            {i === 0 ? 'פחות משנה' : i === 40 ? '40 ומעלה' : i}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The save button in its three states (board S-08): normal, saving (spinner), saved (check). The size never changes between them. */
export function SaveButton({ busy, saved, children }: { busy: boolean; saved: boolean; children: string }) {
  return (
    <Button type="submit" loading={busy} className="min-w-40" icon={saved && !busy ? <Check className="size-4" /> : undefined}>
      {saved && !busy ? 'נשמר' : children}
    </Button>
  );
}
