import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Database, Download, KeyRound, LogOut, Palette, ShieldCheck } from 'lucide-react';
import { AppLink, Button, Callout, Ltr, PhoneNavBar, Skeleton, useToast } from '@/ui';
import { logout, useAuth } from '@/platform/auth/store';
import { supabase } from '@/platform/client';
import { ApiError } from '@/platform/api';
import { changePassword } from '@/platform/profile';
import { passwordError } from '@/platform/validators';
import type { Privacy } from '@/platform/types';
import { Field } from '../account/fields';
import { PrefsForm } from '../prefs/PrefsForm';
import { Panel, SettingsNav } from './SettingsNav';

const NAV = [
  { id: 'account', label: 'חשבון וסיסמה', icon: KeyRound },
  { id: 'privacy', label: 'פרטיות', icon: ShieldCheck },
  { id: 'appearance', label: 'נראות ונגישות', icon: Palette },
  { id: 'data', label: 'הנתונים שלי', icon: Database },
];

const PRIVACY: Array<{ value: Privacy; label: string; hint: string }> = [
  { value: 'none', label: 'פרטי', hint: 'רק אני רואה את ההתקדמות שלי.' },
  { value: 'summary', label: 'חברים רואים סיכום', hint: 'רצף, נקודות ומספרים כלליים. בלי פירוט שיעורים ושגיאות.' },
  { value: 'all', label: 'חברים רואים הכול', hint: 'כולל שיעורים, תרגילים ונקודות חולשה, כדי לאתגר ולעזור.' },
];

function PasswordForm({ username }: { username: string }) {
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
      await supabase.auth.signOut({ scope: 'others' });
      setCurrent('');
      setNext('');
      setAgain('');
      toast.show({ title: 'הסיסמה הוחלפה. מכשירים אחרים נותקו.' });
    } catch (err) {
      setError(err instanceof ApiError ? err.messageHe : 'משהו השתבש. נסה שוב.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="הסיסמה הנוכחית" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <Field label="סיסמה חדשה" type="password" autoComplete="new-password" hint="לפחות 8 תווים." value={next} onChange={(e) => setNext(e.target.value)} />
      <Field label="סיסמה חדשה, שוב" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      {error && <Callout kind="trap" title="לא הוחלף">{error}</Callout>}
      <div>
        <Button type="submit" loading={busy}>
          החלפת סיסמה
        </Button>
      </div>
    </form>
  );
}

/** /me/settings: account, password, who sees my progress, appearance, my data. */
export default function SettingsPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const userId = auth.userId;
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [saved, setSaved] = useState<Privacy | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void supabase
      .from('profile_details')
      .select('privacy')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }: { data: { privacy: Privacy } | null }) => {
        if (!live || !data) return;
        setPrivacy(data.privacy);
        setSaved(data.privacy);
      });
    return () => {
      live = false;
    };
  }, [userId]);

  if (auth.status === 'loading') return <Skeleton className="mx-auto my-6 h-64 max-w-3xl" />;
  if (auth.status === 'anon' || !userId) {
    return (
      <div className="mx-auto grid max-w-2xl gap-4 py-8">
        <h1 className="m-0 font-display text-2xl text-t1 max-lg:sr-only">הגדרות</h1>
        <p className="m-0 text-t2">ההגדרות האישיות זמינות אחרי התחברות. את הנראות והנגישות אפשר לשנות גם בלי חשבון.</p>
        <div className="flex flex-wrap gap-2">
          <AppLink to="/login">
            <Button tabIndex={-1}>התחברות</Button>
          </AppLink>
          <AppLink to="/me/appearance">
            <Button variant="secondary" tabIndex={-1}>
              נראות ונגישות
            </Button>
          </AppLink>
        </div>
      </div>
    );
  }

  async function savePrivacy() {
    if (!privacy || !userId) return;
    setBusy(true);
    const { error } = await supabase.from('profile_details').update({ privacy }).eq('user_id', userId);
    setBusy(false);
    if (error) return toast.show({ title: 'השמירה נכשלה. נסה שוב.' });
    setSaved(privacy);
    toast.show({ title: 'הפרטיות עודכנה' });
  }

  async function exportData() {
    if (!userId) return;
    const [d, p, s, e] = await Promise.all([
      supabase.from('profile_details').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('profile_private').select('birth_year, city').eq('user_id', userId).maybeSingle(),
      supabase.from('progress_summary').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('progress_events').select('*').eq('user_id', userId).order('occurred_at', { ascending: true }).limit(5000),
    ]);
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), profile: auth.profile, details: d.data, private: p.data, summary: s.data, events: e.data }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `data-atlas-${auth.profile?.username ?? 'me'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="mx-auto grid max-w-page gap-6 pb-24 pt-2 lg:pb-12 lg:pt-6">
      <PhoneNavBar title="הגדרות" heading to="/me" />
      <header className="grid gap-1">
        <h1 className="m-0 hidden text-3xl lg:block font-bold text-t1">הגדרות</h1>
        <p className="m-0 text-sm text-t2">
          הפרטים האישיים נמצאים ב<AppLink to="/me">פרופיל</AppLink>.
        </p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <SettingsNav items={NAV} />
        <div className="cq min-w-0">
        <div className="grid items-start gap-5 cq-wide:grid-cols-2">
          <Panel id="account" icon={KeyRound} title="חשבון וסיסמה" hint="שם המשתמש קבוע. אם שכחת סיסמה, יש קוד שחזור שקיבלת בהרשמה.">
            <p className="m-0 text-sm text-t2">
              שם משתמש: <Ltr mono>@{auth.profile?.username}</Ltr>
            </p>
            <PasswordForm username={auth.profile?.username ?? ''} />
          </Panel>

          <Panel id="privacy" icon={ShieldCheck} title="פרטיות" hint="שנת הלידה והעיר אף פעם לא מוצגות לאחרים.">
            {!privacy ? (
              <Skeleton className="h-40" />
            ) : (
              <>
                <fieldset className="m-0 grid gap-2 border-0 p-0">
                  <legend className="mb-2 p-0 text-sm font-semibold text-t2">מי רואה את ההתקדמות שלי</legend>
                  {PRIVACY.map((o) => (
                    <label key={o.value} className="flex items-start gap-2.5 rounded-lg bg-fill p-3.5 text-sm has-checked:bg-pri-s has-checked:shadow-[inset_0_0_0_2px_var(--pri)]">
                      <input type="radio" name="privacy" className="mt-1 size-4 accent-(--pri)" checked={privacy === o.value} onChange={() => setPrivacy(o.value)} />
                      <span className="grid gap-0.5">
                        <b className="font-semibold text-t1">{o.label}</b>
                        <span className="text-t2">{o.hint}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div>
                  <Button onClick={() => void savePrivacy()} loading={busy} disabled={privacy === saved}>
                    שמירת פרטיות
                  </Button>
                </div>
              </>
            )}
          </Panel>

          <Panel id="appearance" icon={Palette} title="נראות ונגישות" hint="ערכת הנושא נבחרת רק כאן: יום, לילה או לפי המכשיר.">
            <PrefsForm />
          </Panel>

          <Panel id="data" icon={Database} title="הנתונים שלי" hint="הייצוא הוא קובץ JSON עם הפרופיל וההתקדמות שלך, עד 5,000 האירועים האחרונים.">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => void exportData()}>
                ייצוא הנתונים שלי
              </Button>
              <Button variant="danger" icon={<LogOut className="size-4" />} onClick={() => void logout().then(() => navigate('/'))}>
                התנתקות
              </Button>
            </div>
          </Panel>
        </div>
        </div>
      </div>
    </div>
  );
}
