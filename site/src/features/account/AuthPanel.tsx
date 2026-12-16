import { useState, type FormEvent } from 'react';
import { AppLink, Button, Callout, TabPanel, Tabs } from '@/ui';
import { ApiError } from '@/platform/api';
import { login, signup } from '@/platform/auth/store';
import { getRemember } from '@/platform/auth/remember';
import { formatInviteCode, normalizeUsername, passwordError, usernameError } from '@/platform/validators';
import { Field } from './fields';

/** "Remember me" with its consequence spelled out, so unticking it is a clear choice. */
function RememberMe({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-t1">
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-(--pri)" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="grid gap-0.5">
        <span className="font-semibold">זכור אותי במכשיר הזה</span>
        <span className="text-xs text-t2">{checked ? 'תישאר מחובר גם אחרי סגירת הדפדפן.' : 'תתנתק כשתסגור את הלשונית.'}</span>
      </span>
    </label>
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
      <Field label="שם משתמש" latin autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
      <Field label="סיסמה" latin type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <RememberMe checked={remember} onChange={setRemember} />
      {error && (
        <Callout kind="trap" title="לא הצלחנו להתחבר">
          {error}
        </Callout>
      )}
      <Button type="submit" loading={busy}>
        התחברות
      </Button>
      <p className="m-0 text-sm text-t2">
        שכחת סיסמה? <AppLink to="/recover">שחזור עם קוד השחזור</AppLink>
      </p>
    </form>
  );
}

function SignupForm({ onCode, onPending }: { onCode: (code: string) => void; onPending: (pending: boolean) => void }) {
  const [form, setForm] = useState({ username: '', display_name: '', password: '', invite: '' });
  const [remember, setRemember] = useState(getRemember);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const username = normalizeUsername(form.username);
  const invite = formatInviteCode(form.invite);
  const errors = {
    username: touched ? usernameError(form.username) : null,
    password: touched ? passwordError(form.password, username) : null,
    invite: touched && !invite ? 'קוד הזמנה: 12 תווים, למשל ABCD-EFGH-JKMN.' : null,
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (usernameError(form.username) || passwordError(form.password, username) || !invite) return;
    setBusy(true);
    setError(null);
    onPending(true); // the session exists before the recovery code is shown: keep the page until it has been seen
    try {
      onCode(await signup({ username, password: form.password, invite_code: invite, display_name: form.display_name.trim() || undefined }, remember));
    } catch (err) {
      onPending(false);
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate aria-label="הרשמה">
      <Field label="קוד הזמנה" latin autoComplete="off" value={form.invite} onChange={set('invite')} error={errors.invite} placeholder="XXXX-XXXX-XXXX" hint="האתר פרטי: את הקוד מקבלים מעדיר." />
      <Field
        label="שם משתמש"
        latin
        autoComplete="username"
        value={form.username}
        onChange={set('username')}
        error={errors.username}
        hint="3 עד 20 תווים: אותיות קטנות באנגלית, ספרות וקו תחתון. לא ניתן לשנות אחר כך."
      />
      <Field label="שם לתצוגה (לא חובה)" autoComplete="nickname" maxLength={40} value={form.display_name} onChange={set('display_name')} />
      <Field label="סיסמה" latin type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="לפחות 8 תווים." />
      <RememberMe checked={remember} onChange={setRemember} />
      {error && (
        <Callout kind="trap" title="ההרשמה לא הושלמה">
          {error}
        </Callout>
      )}
      <Button type="submit" loading={busy}>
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
    <Tabs
      label="כניסה או הרשמה"
      value={tab}
      onValueChange={(v) => onTab(v as AuthTab)}
      items={[
        { value: 'login', label: 'התחברות' },
        { value: 'signup', label: 'הרשמה' },
      ]}
    >
      <TabPanel value="login" className="pt-5">
        <LoginForm onDone={onSignedIn} />
      </TabPanel>
      <TabPanel value="signup" className="pt-5">
        <SignupForm onCode={onCode} onPending={onSignupPending} />
      </TabPanel>
    </Tabs>
  );
}
