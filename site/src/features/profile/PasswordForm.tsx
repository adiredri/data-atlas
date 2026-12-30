import { useId, useState, type FormEvent } from 'react';
import { Button, Callout, useToast } from '@/ui';
import { supabase } from '@/platform/client';
import { ApiError } from '@/platform/api';
import { changePassword } from '@/platform/profile';
import { passwordError } from '@/platform/validators';
import { FormList, FormRow, ROW_INPUT } from './FormRows';
import { renewSession } from '@/platform/auth/store';

function PasswordRow({ label, hint, autoComplete, value, onChange }: { label: string; hint?: string; autoComplete: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <FormRow label={label} htmlFor={id} hint={hint}>
      <input id={id} type="password" dir="ltr" autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} className={`${ROW_INPUT} text-start`} />
    </FormRow>
  );
}

/** Current password, new password twice; checked on the device first, then sent to the change-password function. Other devices are signed out. */
export function PasswordForm({ username }: { username: string }) {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const bad = !current ? 'חסרה הסיסמה הנוכחית.' : passwordError(next, username) ?? (next !== again ? 'שתי הסיסמאות החדשות לא זהות.' : null);
    if (bad) return setError(bad);
    setBusy(true);
    setError(null);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new ApiError(401, 'no_session', 'יש להתחבר מחדש.');
      await changePassword(token, current, next);
      const stayed = await renewSession(username, next);
      if (stayed) await supabase.auth.signOut({ scope: 'others' });
      setCurrent('');
      setNext('');
      setAgain('');
      toast.show({ title: stayed ? 'הסיסמה הוחלפה. מכשירים אחרים נותקו.' : 'הסיסמה הוחלפה. יש להתחבר מחדש.' });
    } catch (err) {
      setError(err instanceof ApiError ? err.messageHe : 'משהו השתבש. נסה שוב.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <FormList>
        <PasswordRow label="הסיסמה הנוכחית" autoComplete="current-password" value={current} onChange={setCurrent} />
        <PasswordRow label="סיסמה חדשה" hint="לפחות 8 תווים." autoComplete="new-password" value={next} onChange={setNext} />
        <PasswordRow label="סיסמה חדשה, שוב" autoComplete="new-password" value={again} onChange={setAgain} />
      </FormList>
      {error && <Callout kind="trap" title="לא הוחלף">{error}</Callout>}
      <div>
        <Button type="submit" loading={busy}>
          החלפת סיסמה
        </Button>
      </div>
    </form>
  );
}
