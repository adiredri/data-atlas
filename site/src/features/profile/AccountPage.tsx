import { Children, isValidElement, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { useAnimatedNavigate } from '@/app/transition';
import { BookOpen, Briefcase, Cloud, CloudOff, Database, Download, IdCard, KeyRound, Keyboard, Link2, Lock, LogOut, Palette, Pencil, Settings, ShieldCheck, Star, Target, Trophy, UserRound, Zap, type LucideIcon } from 'lucide-react';
import { AppLink, Button, Callout, EmptyState, Ltr, Page, PhoneNavBar, Rule, Skeleton, StatTile, UserText, cn, usePhone, useToast } from '@/ui';
import { PhoneRows } from '@/features/org/PhoneRows';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { Panel, WindowPane } from '@/ui/Panel';
import { CardRow, StatStrip } from '@/ui/IconCard';
import { Chip } from '@/ui/Chip';
import { refreshProfile, logout, useAuth } from '@/platform/auth/store';
import { supabase } from '@/platform/client';
import { useLocalProgress, usePendingCount } from '@/platform/progress/store';
import { ageFromBirthDate, ageFromBirthYear, clampInt, isoDate, linkError, loadPrivate, parseBirthDate, savePrivate } from '@/platform/profile';
import { countryOptions } from '@/platform/countries';
import type { Privacy, ProfileDetails, ProgressSummary } from '@/platform/types';
import { useDevice } from '@/ui/device';
import { ListenNote } from '../listen/ListenNote';
import { InstallRow } from '../offline/InstallRow';
import { openShortcuts } from '../prefs/events';
import { PrefsForm } from '../prefs/PrefsForm';
import { FormList, FormRow, ROW_INPUT, SelectRow, TextRow } from './FormRows';
import { PasswordForm } from './PasswordForm';
import { EditablePhoto, PresetPicker } from './PhotoPicker';
import { SettingsNav } from './SettingsNav';
import { ExperienceSelect, RoleSelect, SaveButton } from './pickers';

const textOrNull = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

const PRIVACY: Array<{ value: Privacy; label: string; hint: string }> = [
  { value: 'none', label: 'פרטי', hint: 'רק אני רואה את ההתקדמות שלי.' },
  { value: 'summary', label: 'חברים רואים סיכום', hint: 'רצף, נקודות ומספרים כלליים. בלי פירוט שיעורים ושגיאות.' },
  { value: 'all', label: 'חברים רואים הכול', hint: 'כולל שיעורים, תרגילים ונקודות חולשה, כדי לאתגר ולעזור.' },
];

/** The sections in order: id (also the anchor and the `data-spy` value), label, icon. Two groups: the profile, then the account. */
const PROFILE_SECTIONS: Array<{ id: string; label: string; icon: LucideIcon }> = [
  { id: 'identity', label: 'תמונה ושם', icon: UserRound },
  { id: 'work', label: 'איפה אני ולאן אני הולך', icon: Briefcase },
  { id: 'private', label: 'רק אני רואה', icon: Lock },
  { id: 'links', label: 'קישורים מקצועיים', icon: Link2 },
  { id: 'goals', label: 'יעדים שבועיים', icon: Target },
];
const ACCOUNT_SECTIONS: Array<{ id: string; label: string; icon: LucideIcon }> = [
  { id: 'account', label: 'חשבון וסיסמה', icon: KeyRound },
  { id: 'privacy', label: 'פרטיות', icon: ShieldCheck },
  { id: 'appearance', label: 'נראות ונגישות', icon: Palette },
  { id: 'data', label: 'הנתונים שלי', icon: Database },
];

const MENU: SideItem[] = [
  { id: 'overview', label: 'סקירה', icon: <IdCard /> },
  { id: 'g-profile', label: 'הפרופיל שלי', icon: <UserRound />, children: PROFILE_SECTIONS.map(({ id, label }) => ({ id, label })) },
  { id: 'g-account', label: 'חשבון והגדרות', icon: <Settings />, children: ACCOUNT_SECTIONS.map(({ id, label }) => ({ id, label })) },
];
const PHONE_NAV = [...PROFILE_SECTIONS, ...ACCOUNT_SECTIONS];

/** A phone (ADR 0038): one screen for each group. The address says which one (`/me/settings#work`), so back and old links work. */
const PHONE_GROUPS: Array<{ title: string; icon: LucideIcon; ids: string[] }> = [
  { title: 'פרטים ותמונה', icon: UserRound, ids: ['identity', 'private', 'links'] },
  { title: 'תפקיד יעד ויעדים', icon: Target, ids: ['work', 'goals'] },
  { title: 'סיסמה ופרטיות', icon: Lock, ids: ['account', 'privacy', 'data'] },
];

/** One section: an anchor the side menu scrolls to and follows (scroll-spy), around a card. */
function Section({ id, title, icon: Icon, info, children }: { id: string; title: string; icon: LucideIcon; info?: ReactNode; children: ReactNode }) {
  return (
    <div id={id} data-spy={id} className="scroll-mt-4 max-lg:scroll-mt-32">
      <Panel title={title} icon={<Icon />} info={info}>
        {children}
      </Panel>
    </div>
  );
}

/** A small caption that starts a group of sections ("הפרופיל שלי", "חשבון והגדרות"). */
function GroupLabel({ id, children, hidden = false }: { id: string; children: string; hidden?: boolean }) {
  return (
    <h2 id={id} data-spy={id} className={cn('m-0 scroll-mt-4 max-lg:scroll-mt-32 px-1 pt-2 text-sm font-semibold text-t2', hidden && 'sr-only')}>
      {children}
    </h2>
  );
}

function Anonymous({ children }: { children?: ReactNode }) {
  const local = useLocalProgress();
  const phone = usePhone();
  return (
    <Page kind="form" className="gap-5 py-6 phone:gap-3 phone:py-0">
      {phone && <PhoneNavBar title="הגדרות" to="/more" />}
      {/* a phone shows what can be changed first, and the invitation to sign in after it */}
      {phone && children}
      <h1 className="sr-only">פרופיל והגדרות</h1>
      <EmptyState
        icon={<CloudOff />}
        title="אתה לא מחובר"
        hint="ההתקדמות נשמרת כרגע רק במכשיר הזה. כשתיכנס או תירשם, היא תעבור לחשבון ותהיה זמינה בכל מכשיר. את הנראות והנגישות אפשר לשנות גם בלי חשבון."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <AppLink to="/login">
              <Button tabIndex={-1}>התחברות</Button>
            </AppLink>
            <AppLink to="/signup">
              <Button variant="secondary" tabIndex={-1}>
                הרשמה
              </Button>
            </AppLink>
          </div>
        }
      />
      <div className="flex flex-wrap gap-2">
        <StatTile compact value={Object.keys(local.lessons).length} label="שיעורים שהושלמו" />
        <StatTile compact value={local.streak} label="ימים ברצף" />
        <StatTile compact value={local.minutes} label="דקות למידה" />
      </div>
      {!phone && children}
    </Page>
  );
}

function AppearanceBody() {
  return (
    <div className="grid gap-4">
      <PrefsForm inPage />
      <InstallRow />
      <ListenNote />
      <div>
        <Button variant="secondary" icon={<Keyboard className="size-4" />} onClick={openShortcuts}>
          קיצורי מקלדת
        </Button>
      </div>
    </div>
  );
}

/** The birth date row: the browser's own calendar. A year saved before the date picker existed is mentioned until a full date replaces it. */
function BirthRow({ value, error, legacyYear, onChange }: { value: string; error?: string; legacyYear: number | null; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <FormRow label="תאריך לידה" htmlFor={id} hint={legacyYear && !value ? `נשמרה רק שנת לידה (${legacyYear}). בחר תאריך מלא כדי לעדכן.` : undefined} error={error}>
      <input id={id} type="date" dir="ltr" min="1920-01-01" max={isoDate(new Date())} value={value} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.value)} className={ROW_INPUT} />
    </FormRow>
  );
}

interface Draft {
  /** null means untouched: the profile row is shown and saved as it is */
  display_name: string | null;
  avatar: string | null;
  details: ProfileDetails;
  /** `YYYY-MM-DD` from the date picker */
  birth_date: string;
  /** a year saved before the date picker existed; kept until a full date replaces it */
  legacy_year: number | null;
  country: string;
  city: string;
  linkedin: string;
  github: string;
  experience: string;
}

/**
 * /me: the profile and the settings as ONE page (round 4, W6). From 1024px it is a window with a long inner side menu (the profile
 * sections first, then account and password, privacy, appearance and accessibility, my data) that follows the scroll, and one content
 * container that scrolls on its own. On a phone the same sections stack under a row of chips. /me/settings and /me/appearance redirect here.
 */
export default function AccountPage() {
  const auth = useAuth();
  const toast = useToast();
  const navigate = useAnimatedNavigate();
  const { hash } = useLocation();
  const device = useDevice();
  const phone = usePhone();
  const pending = usePendingCount();
  const pane = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [savedPrivacy, setSavedPrivacy] = useState<Privacy | null>(null);
  const [busy, setBusy] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<'birth' | 'linkedin' | 'github', string>>>({});
  const userId = auth.userId;
  const profile = auth.profile;

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      const [d, s, priv] = await Promise.all([
        supabase.from('profile_details').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('progress_summary').select('*').eq('user_id', userId).maybeSingle(),
        loadPrivate(userId),
      ]);
      if (!live) return;
      setSummary((s.data as ProgressSummary | null) ?? null);
      const details = d.data as (ProfileDetails & { privacy?: Privacy }) | null;
      if (!details) return;
      if (details.privacy) {
        setPrivacy(details.privacy);
        setSavedPrivacy(details.privacy);
      }
      setDraft({
        display_name: null,
        avatar: null,
        details,
        birth_date: priv.birth_date ?? '',
        legacy_year: priv.birth_date ? null : priv.birth_year,
        country: priv.country ?? '',
        city: priv.city ?? '',
        linkedin: details.links?.linkedin ?? '',
        github: details.links?.github ?? '',
        experience: details.years_experience != null ? String(details.years_experience) : '',
      });
    })();
    return () => {
      live = false;
    };
  }, [userId]);

  // an address like /me#privacy (also what the old /me/settings and /me/appearance redirect to) opens at that section
  const ready = auth.status !== 'loading' && (auth.status === 'anon' || draft !== null);
  useEffect(() => {
    const id = hash.slice(1);
    // a phone shows one group at a time, from its top
    if (phone) {
      // braces matter: newer Chrome returns a promise from scrollTo, and an effect must not return one
      window.scrollTo(0, 0);
      return;
    }
    if (!id || !ready) return;
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [hash, ready, phone]);

  if (auth.status === 'loading') return <Skeleton className="mx-auto my-6 h-64 max-w-3xl" />;
  if (auth.status === 'anon' || !userId) {
    return (
      <Anonymous>
        <Panel title="נראות ונגישות" icon={<Palette />}>
          <AppearanceBody />
        </Panel>
      </Anonymous>
    );
  }

  const patch = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const setDetail = <K extends keyof ProfileDetails>(k: K, v: ProfileDetails[K]) => setDraft((d) => (d ? { ...d, details: { ...d.details, [k]: v } } : d));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft || !userId) return;
    const birth = parseBirthDate(draft.birth_date);
    const next = { birth: birth.error ?? undefined, linkedin: linkError(draft.linkedin, 'linkedin.com') ?? undefined, github: linkError(draft.github, 'github.com') ?? undefined };
    setErrors(next);
    if (next.birth || next.linkedin || next.github) return setError('יש שדות שצריך לתקן.');
    setBusy(true);
    setError(null);
    const d = draft.details;
    const links: Record<string, string> = {};
    if (draft.linkedin.trim()) links.linkedin = draft.linkedin.trim();
    if (draft.github.trim()) links.github = draft.github.trim();
    const exp = draft.experience.trim() ? clampInt(draft.experience, 0, 60) : null;
    const [p, det, priv] = await Promise.all([
      supabase.from('profiles').update({ display_name: (draft.display_name ?? profile?.display_name ?? '').trim().slice(0, 40) || profile?.username, avatar: draft.avatar ?? profile?.avatar }).eq('id', userId),
      supabase
        .from('profile_details')
        .update({
          bio: d.bio.slice(0, 280),
          first_name: textOrNull(d.first_name),
          last_name: textOrNull(d.last_name),
          role_current: textOrNull(d.role_current),
          role_target: textOrNull(d.role_target),
          company: textOrNull(d.company),
          years_experience: exp,
          links,
          weekly_goal_minutes: d.weekly_goal_minutes,
          weekly_goal_lessons: d.weekly_goal_lessons,
        })
        .eq('user_id', userId),
      savePrivate(userId, { birth_year: birth.year ?? (draft.birth_date ? null : draft.legacy_year), birth_date: birth.value, city: textOrNull(draft.city), country: textOrNull(draft.country) }),
    ]);
    setBusy(false);
    if (p.error || det.error || priv.error) return setError('השמירה נכשלה. בדוק את הערכים ונסה שוב.');
    await refreshProfile();
    toast.show({ title: 'הפרופיל נשמר' });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function savePrivacy() {
    if (!privacy || !userId) return;
    setPrivacyBusy(true);
    const { error: err } = await supabase.from('profile_details').update({ privacy }).eq('user_id', userId);
    setPrivacyBusy(false);
    if (err) return toast.show({ title: 'השמירה נכשלה. נסה שוב.' });
    setSavedPrivacy(privacy);
    toast.show({ title: 'הפרטיות עודכנה' });
  }

  async function exportData() {
    if (!userId) return;
    const [d, p, s, e] = await Promise.all([
      supabase.from('profile_details').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('profile_private').select('*').eq('user_id', userId).maybeSingle(),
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

  const age = draft ? (ageFromBirthDate(draft.birth_date) ?? ageFromBirthYear(draft.legacy_year)) : null;
  const fullName = draft ? [draft.details.first_name, draft.details.last_name].filter(Boolean).join(' ') : '';
  const preset = draft?.avatar ?? profile?.avatar ?? 'a01';

  const badges: string[] = [];
  if ((summary?.lessons_completed ?? 0) >= 1) badges.push('שיעור ראשון');
  if ((summary?.lessons_completed ?? 0) >= 25) badges.push('25 שיעורים');
  if ((summary?.problems_solved ?? 0) >= 10) badges.push('10 תרגילים');
  if ((summary?.problems_solved ?? 0) >= 100) badges.push('100 תרגילים');
  if ((summary?.streak_best ?? 0) >= 7) badges.push('שבוע ברצף');
  if ((summary?.points_total ?? 0) >= 1000) badges.push('אלף נקודות');

  const overview = (
    <div id="overview" data-spy="overview" className="scroll-mt-4 max-lg:scroll-mt-32">
      <Panel bodyClassName="p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 max-sm:justify-center max-sm:text-center">
          <EditablePhoto userId={userId} preset={preset} path={profile?.avatar_path} />
          <div className="grid min-w-0 flex-1 gap-1 basis-56">
            <h2 className="m-0 text-xl font-semibold leading-snug text-t1">
              <UserText>{profile?.display_name ?? ''}</UserText>
            </h2>
            <p className="m-0 flex flex-wrap items-center gap-x-2 text-sm text-t2 max-sm:justify-center">
              <Ltr mono>@{profile?.username}</Ltr>
              {fullName && (
                <>
                  <span aria-hidden="true">·</span>
                  <UserText>{fullName}</UserText>
                </>
              )}
              {age != null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>גיל {age}</span>
                </>
              )}
            </p>
            {draft && (draft.details.role_current || draft.details.role_target) && (
              <p className="m-0 text-sm text-t1">
                <UserText>{draft.details.role_current || '—'}</UserText> <span aria-label="לכיוון">←</span> <UserText>{draft.details.role_target || '—'}</UserText>
              </p>
            )}
            <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-t2 max-sm:justify-center">
              {pending ? (
                <>
                  <CloudOff className="size-4" aria-hidden="true" />
                  {pending} פעולות ממתינות לסנכרון
                </>
              ) : (
                <>
                  <Cloud className="size-4" aria-hidden="true" />
                  ההתקדמות מסונכרנת
                </>
              )}
            </p>
          </div>
          <Button size="sm" variant="outline" icon={<Pencil className="size-4" aria-hidden="true" />} onClick={() => document.getElementById('identity')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            לערוך פרופיל
          </Button>
        </div>
      </Panel>
      <div className="cq mt-4 grid gap-4">
        <StatStrip
          label="סיכום התקדמות"
          items={[
            { icon: <BookOpen />, value: summary?.lessons_completed ?? 0, label: 'שיעורים' },
            { icon: <Target />, value: summary?.problems_solved ?? 0, label: 'תרגילים נפתרו' },
            { icon: <Zap />, value: summary?.streak_current ?? 0, label: summary?.streak_best ? `ימים ברצף, שיא ${summary.streak_best}` : 'ימים ברצף' },
            { icon: <Star />, value: (summary?.points_total ?? 0).toLocaleString('he-IL'), label: 'נקודות' },
          ]}
        />
        <CardRow cols={3} min="14rem">
          <Panel title="המטרה שלי" icon={<Target />}>
            <p className="m-0 text-sm">
              {draft?.details.role_target ? (
                <>
                  להיות <UserText>{draft.details.role_target}</UserText>
                  {draft.details.role_current ? (
                    <>
                      , בהמשך לתפקיד <UserText>{draft.details.role_current}</UserText>
                    </>
                  ) : null}
                  .
                </>
              ) : (
                <span className="text-t2">עוד לא בחרת תפקיד שאתה שואף אליו. אפשר לעדכן למטה.</span>
              )}
            </p>
          </Panel>
          <Panel title="הישגים" icon={<Trophy />}>
            {badges.length === 0 ? (
              <p className="m-0 text-sm text-t2">הישג ראשון מחכה בשיעור הראשון.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {badges.map((b) => (
                  <Chip key={b} tone="ok" mark>
                    {b}
                  </Chip>
                ))}
              </div>
            )}
          </Panel>
          <Panel title="פרטים" icon={<UserRound />}>
            {!draft?.city && !draft?.country && !draft?.details.company && <p className="m-0 text-sm text-t2">עוד לא מילאת פרטים. אפשר להוסיף למטה.</p>}
            <dl className="m-0 grid gap-1.5 text-sm">
              {[
                ['עיר', draft?.city],
                ['מדינה', draft?.country],
                ['חברה', draft?.details.company],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-t2">{k}</dt>
                    <dd className="m-0 font-semibold">
                      <UserText>{String(v)}</UserText>
                    </dd>
                  </div>
                ))}
            </dl>
          </Panel>
        </CardRow>
      </div>
    </div>
  );

  const profileForm = !draft ? (
    <Skeleton className="h-96" />
  ) : (
    <form onSubmit={save} className="grid gap-4" noValidate>
      <Section id="identity" title="תמונה ושם" icon={UserRound} info="כך אחרים רואים אותך ברשימת החברים, בלוח ובצ׳אט. בלי תמונה מוצג הסמל שבחרת. התמונה נחתכת ומוקטנת בדפדפן לפני ההעלאה.">
        <div className="grid gap-4">
          <PresetPicker preset={preset} onPreset={(id) => patch({ avatar: id })} />
          <FormList>
            <TextRow label="שם פרטי" maxLength={40} value={draft.details.first_name ?? ''} onChange={(e) => setDetail('first_name', e.target.value)} />
            <TextRow label="שם משפחה" maxLength={40} value={draft.details.last_name ?? ''} onChange={(e) => setDetail('last_name', e.target.value)} />
            <TextRow label="שם לתצוגה" hint="זה השם שמופיע ליד התמונה." maxLength={40} value={draft.display_name ?? profile?.display_name ?? ''} onChange={(e) => patch({ display_name: e.target.value })} />
            <TextRow label="קצת עליי" hint="לא חובה, עד 280 תווים." maxLength={280} value={draft.details.bio} onChange={(e) => setDetail('bio', e.target.value)} />
          </FormList>
        </div>
      </Section>

      <Section id="work" title="איפה אני ולאן אני הולך" icon={Briefcase}>
        <FormList>
          <RoleSelect label="התפקיד היום" value={draft.details.role_current ?? ''} onChange={(v) => setDetail('role_current', v)} />
          <RoleSelect label="שואף להיות" value={draft.details.role_target ?? ''} onChange={(v) => setDetail('role_target', v)} />
          <TextRow label="חברה" maxLength={80} value={draft.details.company ?? ''} onChange={(e) => setDetail('company', e.target.value)} />
          <ExperienceSelect value={draft.experience} onChange={(v) => patch({ experience: v })} />
        </FormList>
      </Section>

      <Section id="private" title="רק אני רואה" icon={Lock} info="לא מוצג לחברים ולא למנהל. תאריך הלידה, המדינה והעיר אף פעם לא מוצגים לאחרים.">
        <FormList>
          <BirthRow value={draft.birth_date} error={errors.birth} legacyYear={draft.legacy_year} onChange={(v) => patch({ birth_date: v })} />
          <SelectRow label="מדינה" value={draft.country} onChange={(v) => patch({ country: v })}>
            <option value="">לא נבחרה</option>
            {countryOptions(draft.country).map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </SelectRow>
          <TextRow label="עיר" maxLength={60} value={draft.city} onChange={(e) => patch({ city: e.target.value })} />
        </FormList>
      </Section>

      <Section id="links" title="קישורים מקצועיים" icon={Link2} info="רק כתובות https. מוצגים לפי הפרטיות שבהגדרות.">
        <FormList>
          <TextRow label="LinkedIn" latin type="url" placeholder="https://www.linkedin.com/in/…" value={draft.linkedin} error={errors.linkedin} onChange={(e) => patch({ linkedin: e.target.value })} />
          <TextRow label="GitHub" latin type="url" placeholder="https://github.com/…" value={draft.github} error={errors.github} onChange={(e) => patch({ github: e.target.value })} />
        </FormList>
      </Section>

      <Section id="goals" title="יעדים שבועיים" icon={Target}>
        <FormList>
          <TextRow label="דקות בשבוע" latin inputMode="numeric" value={String(draft.details.weekly_goal_minutes)} onChange={(e) => setDetail('weekly_goal_minutes', clampInt(e.target.value, 0, 3000))} />
          <TextRow label="שיעורים בשבוע" latin inputMode="numeric" value={String(draft.details.weekly_goal_lessons)} onChange={(e) => setDetail('weekly_goal_lessons', clampInt(e.target.value, 0, 100))} />
        </FormList>
      </Section>

      <div className="grid gap-3 sm:flex sm:items-center sm:justify-between">
        <div className="grid gap-2">{error && <Callout kind="trap" title="לא נשמר">{error}</Callout>}</div>
        <SaveButton busy={busy} saved={saved}>
          שמירת הפרופיל
        </SaveButton>
      </div>
    </form>
  );

  const accountSections = (
    <>
      <Section id="account" title="חשבון וסיסמה" icon={KeyRound} info="שם המשתמש קבוע. אם שכחת סיסמה, יש קוד שחזור שקיבלת בהרשמה.">
        <div className="grid gap-4">
          <p className="m-0 text-sm text-t2">
            שם משתמש: <Ltr mono>@{profile?.username}</Ltr>
          </p>
          <PasswordForm username={profile?.username ?? ''} />
        </div>
      </Section>

      <Section id="privacy" title="פרטיות" icon={ShieldCheck} info="תאריך הלידה, המדינה והעיר אף פעם לא מוצגים לאחרים.">
        {!privacy ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="grid gap-4">
            <fieldset className="m-0 grid gap-2 border-0 p-0">
              <legend className="mb-2 p-0 text-sm font-semibold text-t2">מי רואה את ההתקדמות שלי</legend>
              {PRIVACY.map((o) => (
                <label key={o.value} className="flex items-start gap-2.5 rounded-lg bg-fill p-3 text-sm has-checked:bg-pri-s has-checked:shadow-[inset_0_0_0_2px_var(--pri)]">
                  <input type="radio" name="privacy" className="mt-1 size-4 accent-(--pri)" checked={privacy === o.value} onChange={() => setPrivacy(o.value)} />
                  <span className="grid gap-0.5">
                    <b className="font-semibold text-t1">{o.label}</b>
                    <span className="text-t2">{o.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div>
              <Button onClick={() => void savePrivacy()} loading={privacyBusy} disabled={privacy === savedPrivacy}>
                שמירת פרטיות
              </Button>
            </div>
          </div>
        )}
      </Section>

      <Section id="appearance" title="נראות ונגישות" icon={Palette} info="ערכת הנושא נבחרת כאן: יום, לילה או לפי המכשיר. אפשר גם מהתפריט של התמונה שלך.">
        <AppearanceBody />
      </Section>

      <Section id="data" title="הנתונים שלי" icon={Database} info="הייצוא הוא קובץ JSON עם הפרופיל וההתקדמות שלך, עד 5,000 האירועים האחרונים.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => void exportData()}>
            ייצוא הנתונים שלי
          </Button>
          <Button variant="danger" icon={<LogOut className="size-4" />} onClick={() => void logout().then(() => navigate('/'))}>
            התנתקות
          </Button>
        </div>
      </Section>
    </>
  );

  const content = (
    <div className="grid max-w-4xl gap-4 pb-6">
      {overview}
      <GroupLabel id="g-profile" hidden>הפרופיל שלי</GroupLabel>
      {profileForm}
      <Rule />
      <GroupLabel id="g-account">חשבון והגדרות</GroupLabel>
      {accountSections}
    </div>
  );

  if (device !== 'phone') {
    return (
      // the title is in the top bar; the menu and the content are exactly the window tall and scroll on their own
      <Page kind="split" className="lg:pb-0">
        <h1 className="sr-only">פרופיל והגדרות</h1>
        <WindowPane
          bare
          contentRef={pane}
          contentLabel="פרופיל והגדרות"
          contentClassName="[scrollbar-gutter:stable] ps-1"
          menu={<InnerSideMenu id="account" label="פרופיל והגדרות" width="16rem" items={MENU} scrollRoot={pane} defaultOpen={['g-profile', 'g-account']} />}
        >
          {content}
        </WindowPane>
      </Page>
    );
  }

  if (phone) {
    const open = PHONE_GROUPS.find((g) => g.ids.includes(hash.slice(1)));
    // every section of the form stays one form with one save button; the others are only left out of this screen
    const shown = new Set(open?.ids ?? []);
    const inGroup = (node: ReactNode) => Children.toArray(isValidElement<{ children?: ReactNode }>(node) ? node.props.children : null).filter((c) => !isValidElement<{ id?: string }>(c) || !c.props.id || shown.has(c.props.id));
    return (
      <Page kind="form" className="gap-3 pb-6">
        <PhoneNavBar title={open?.title ?? 'הגדרות'} heading to={open ? '/me/settings' : '/more'} />
        {!open && (
          <>
            <h2 className="m-0 text-sm font-semibold text-t2">מראה ונגישות</h2>
            <div id="appearance">
              <AppearanceBody />
            </div>
            <h2 className="m-0 text-sm font-semibold text-t2">חשבון</h2>
            <PhoneRows
              label="חשבון"
              rows={[
                { key: 'me', title: 'הפרופיל שלי', lead: <IdCard aria-hidden="true" className="size-5 text-pri-ink" />, to: '/me' },
                ...PHONE_GROUPS.map((g) => ({ key: g.ids[0]!, title: g.title, lead: <g.icon aria-hidden="true" className="size-5 text-pri-ink" />, to: `/me/settings#${g.ids[0]}` })),
                { key: 'out', title: 'התנתקות', lead: <LogOut aria-hidden="true" className="size-5 text-bad" />, onClick: () => void logout().then(() => navigate('/')) },
              ]}
            />
          </>
        )}
        {open && (open.ids.includes('account') ? inGroup(accountSections) : draft ? (
          <form onSubmit={save} className="grid gap-3" noValidate>
            {inGroup(profileForm)}
          </form>
        ) : <Skeleton className="h-96" />)}
      </Page>
    );
  }

  return (
    <Page kind="form" className={cn('gap-4 pb-24 pt-2')}>
      <PhoneNavBar title="פרופיל והגדרות" heading to="/" />
      <SettingsNav items={PHONE_NAV} />
      {content}
    </Page>
  );
}
