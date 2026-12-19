import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/ui';
import { SelectRow, TextRow } from './FormRows';

const OTHER = '__other__';
const ROLES = ['Data Analyst', 'BI Developer', 'Data Engineer', 'Analytics Engineer', 'Data Scientist', 'ML Engineer', 'Data Architect', 'Software Engineer', 'Product Manager', 'סטודנט/ית', 'מנהל/ת דאטה'];

/** A pick list row with a last entry "אחר..." that opens a free text row (board K-11). A value that is not in the list starts as "other". */
export function RoleSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [other, setOther] = useState(() => !!value && !ROLES.includes(value));
  const shown = other ? OTHER : value;
  return (
    <>
      <SelectRow
        label={label}
        value={shown}
        onChange={(v) => {
          if (v === OTHER) {
            setOther(true);
            onChange('');
          } else {
            setOther(false);
            onChange(v);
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
      </SelectRow>
      {other && <TextRow label={`${label}: תיאור`} maxLength={60} value={value} onChange={(e) => onChange(e.target.value)} />}
    </>
  );
}

/** Years of experience as a pick list (0 to 40 and more) instead of typing a number. */
export function ExperienceSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <SelectRow label="שנות ניסיון" value={value} onChange={onChange}>
      <option value="">לא צוין</option>
      {Array.from({ length: 41 }, (_, i) => (
        <option key={i} value={String(i)}>
          {i === 0 ? 'פחות משנה' : i === 40 ? '40 ומעלה' : i}
        </option>
      ))}
    </SelectRow>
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
