import { useState, type FormEvent } from 'react';
import { Monitor, Smartphone, User, UserRound } from 'lucide-react';
import { AppLink, Button, Callout, SegmentedControl, cn } from '@/ui';
import { ApiError } from '@/platform/api';
import { login, signup } from '@/platform/auth/store';
import { getRemember } from '@/platform/auth/remember';
import { normalizeUsername, passwordError, usernameError } from '@/platform/validators';
import { Field, PasswordField, StrengthMeter } from './fields';
import { useInviteCode } from './invite';

/** "Where are you signing in?": two centred choice cards. A shared device ends the session when the tab closes. */
function RememberMe({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const opts = [
    { v: true, icon: Smartphone, title: 'המכשיר שלי', note: 'נשאר מחובר' },
    { v: false, icon: Monitor, title: 'מכשיר משותף', note: 'מתנתק בסגירה' },
  ];
  return (
    <fieldset className="m-0 grid gap-2.5 border-0 p-0">
      <legend className="mx-auto mb-2.5 p-0 text-sm text-t2">איפה אתה מתחבר?</legend>
      <div role="radiogroup" aria-label="זכור אותי" className="grid grid-cols-2 gap-2.5">
        {opts.map((o) => {
          const on = checked === o.v;
          return (
            <button
              key={o.title}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.v)}
              className={cn(
                'motion-spring flex flex-col items-center gap-2.5 rounded-lg border-0 px-3 py-3.5 text-center',
                on ? 'bg-pri-s shadow-[inset_0_0_0_2px_var(--pri)]' : 'bg-s1 shadow-[inset_0_0_0_1.5px_var(--bd)] hover:bg-fill-2',
              )}
            >
              <span aria-hidden="true" className={cn('grid size-9 place-items-center rounded-sm text-on-sys motion-state transition-colors', on ? 'bg-pri' : 'bg-t3')}>
                <o.icon className="size-5" />
              </span>
              <span className="grid gap-0.5">
                <b className={cn('text-base', on ? 'text-pri-ink' : 'text-t1')}>{o.title}</b>
                <span className="text-xs text-t2">{o.note}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const messageOf = (err: unknown) => (err instanceof ApiError ? err.messageHe : 'משהו השתבש. נסה שוב.');

function LoginForm({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(getRemember);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) return setError('יש למלא שם משתמש וסיסמה.');
    setBusy(true);
    setError(null);
    try {
      await login(normalizeUsername(username), password, remember);
      onDone();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate aria-label="התחברות">
      <Field label="שם משתמש" latin icon={User} autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
      <PasswordField label="סיסמה" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <RememberMe checked={remember} onChange={setRemember} />
      {error && (
        <Callout kind="trap" title="לא הצלחנו להתחבר">
          {error}
        </Callout>
      )}
      <Button type="submit" loading={busy} className="w-full">
        התחברות
      </Button>
      <p className="m-0 text-center text-sm text-t2">
        <AppLink to="/recover">שכחתי סיסמה</AppLink>
      </p>
    </form>
  );
}

function SignupForm({ onCode, onPending }: { onCode: (code: string) => void; onPending: (pending: boolean) => void }) {
  const invite = useInviteCode();
  const [form, setForm] = useState({ username: '', display_name: '', password: '' });
  const [remember, setRemember] = useState(getRemember);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const username = normalizeUsername(form.username);
  const errors = {
    username: touched ? usernameError(form.username) : null,
    password: touched ? passwordError(form.password, username) : null,
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (usernameError(form.username) || passwordError(form.password, username) || !invite) return;
    setBusy(true);
    setError(null);
    onPending(true); // the session exists before the recovery code is shown: keep the page until it has been seen
    try {
      onCode(await signup({ username, password: form.password, invite_code: invite ?? '', display_name: form.display_name.trim() || undefined }, remember));
    } catch (err) {
      onPending(false);
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  if (!invite)
    return (
      <Callout kind="tip" title="ההרשמה בהזמנה בלבד">
        כדי לפתוח חשבון צריך את קישור ההזמנה האישי. פתח אותו מההודעה שקיבלת, ותגיע לכאן עם הכול מוכן.
      </Callout>
    );
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate aria-label="הרשמה">
      <Field
        label="שם משתמש"
        latin
        required
        icon={User}
        autoComplete="username"
        value={form.username}
        onChange={set('username')}
        error={errors.username}
        hint="3 עד 20 תווים: אותיות קטנות באנגלית, ספרות וקו תחתון. לא ניתן לשנות אחר כך."
      />
      <Field label="שם לתצוגה" icon={UserRound} autoComplete="nickname" maxLength={40} value={form.display_name} onChange={set('display_name')} />
      <PasswordField label="סיסמה" required autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
      <StrengthMeter password={form.password} />
      <RememberMe checked={remember} onChange={setRemember} />
      {error && (
        <Callout kind="trap" title="ההרשמה לא הושלמה">
          {error}
        </Callout>
      )}
      <Button type="submit" loading={busy} className="w-full">
        יצירת חשבון
      </Button>
    </form>
  );
}

export type AuthTab = 'login' | 'signup';

/** The two forms behind one tab row. `onSignedIn` is called after a login; after a signup `onCode` receives the one-time recovery code. */
export function AuthPanel({
  tab,
  onTab,
  onSignedIn,
  onCode,
  onSignupPending,
}: {
  tab: AuthTab;
  onTab: (t: AuthTab) => void;
  onSignedIn: () => void;
  onCode: (code: string) => void;
  onSignupPending: (pending: boolean) => void;
}) {
  return (
    <div className="grid gap-5">
      <SegmentedControl
        label="כניסה או הרשמה"
        value={tab}
        onValueChange={(v) => onTab(v as AuthTab)}
        items={[
          { value: 'login', label: 'התחברות' },
          { value: 'signup', label: 'הרשמה' },
        ]}
      />
      {tab === 'login' ? <LoginForm onDone={onSignedIn} /> : <SignupForm onCode={onCode} onPending={onSignupPending} />}
    </div>
  );
}
