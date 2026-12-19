import { useEffect, useId, useState, type FormEvent } from 'react';
import { Briefcase, Cloud, CloudOff, Link2, Lock, Settings, Target, UserRound } from 'lucide-react';
import { AppLink, Button, Callout, Display, Page, PhoneNavBar, EmptyState, Ltr, Rule, Skeleton, StatTile, UserText, useToast } from '@/ui';
import { refreshProfile, useAuth } from '@/platform/auth/store';
import { supabase } from '@/platform/client';
import { useLocalProgress, usePendingCount } from '@/platform/progress/store';
import { ageFromBirthDate, ageFromBirthYear, clampInt, isoDate, linkError, loadPrivate, parseBirthDate, savePrivate } from '@/platform/profile';
import { countryOptions } from '@/platform/countries';
import type { ProfileDetails, ProgressSummary } from '@/platform/types';
import { FormList, FormRow, ROW_INPUT, SelectRow, TextRow } from './FormRows';
import { PhotoPicker } from './PhotoPicker';
import { ProfileAvatar } from './ProfileAvatar';
import { Panel } from './SettingsNav';
import { ExperienceSelect, RoleSelect, SaveButton } from './pickers';

const textOrNull = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

function Anonymous() {
  const local = useLocalProgress();
  return (
    <div className="mx-auto grid max-w-2xl gap-5 py-6">
      <h1 className="hidden lg:sr-only lg:block">הפרופיל שלי</h1>
      <EmptyState
        icon={<CloudOff />}
        title="אתה לא מחובר"
        hint="ההתקדמות נשמרת כרגע רק במכשיר הזה. כשתיכנס או תירשם, היא תעבור לחשבון ותהיה זמינה בכל מכשיר."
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
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatTile value={Object.keys(local.lessons).length} label="שיעורים שהושלמו" />
        <StatTile value={local.streak} label="ימים ברצף" />
        <StatTile value={local.minutes} label="דקות למידה" />
      </div>
    </div>
  );
}

/** The birth date row: a date picker (the browser's own calendar), the age under it, and the old birth year when no full date was saved yet. */
function BirthRow({ value, error, age, legacyYear, onChange }: { value: string; error?: string; age: number | null; legacyYear: number | null; onChange: (v: string) => void }) {
  const id = useId();
  const hint = age != null ? `גיל: ${age}` : legacyYear ? `נשמרה רק שנת לידה (${legacyYear}). בחר תאריך מלא כדי לעדכן.` : 'הגיל מחושב בדפדפן מתאריך הלידה.';
  return (
    <FormRow label="תאריך לידה" htmlFor={id} hint={hint} error={error}>
      <input id={id} type="date" dir="ltr" min="1920-01-01" max={isoDate(new Date())} value={value} aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint`} onChange={(e) => onChange(e.target.value)} className={ROW_INPUT} />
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

/** /me: the personal profile. Photo and names, work, private details (only the owner), links and study goals. */
export default function ProfilePage() {
  const auth = useAuth();
  const toast = useToast();
  const pending = usePendingCount();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [busy, setBusy] = useState(false);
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
      const details = d.data as ProfileDetails | null;
      if (!details) return;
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

  if (auth.status === 'loading') return <Skeleton className="mx-auto my-6 h-64 max-w-3xl" />;
  if (auth.status === 'anon' || !userId) return <Anonymous />;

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

  const age = draft ? (ageFromBirthDate(draft.birth_date) ?? ageFromBirthYear(draft.legacy_year)) : null;
  const fullName = draft ? [draft.details.first_name, draft.details.last_name].filter(Boolean).join(' ') : '';

  return (
    <Page kind="list" className="gap-8 pb-24 pt-2 lg:pb-12 lg:pt-6">
      <PhoneNavBar title="הפרופיל שלי" heading to="/" end={<AppLink to="/me/settings" className="text-sm font-semibold">הגדרות</AppLink>} />
      <h1 className="hidden lg:sr-only lg:block">הפרופיל שלי</h1>
      <div className="cq">
      <div className="grid items-center gap-6 cq-xwide:grid-cols-[minmax(0,1fr)_var(--container-form)]">
      <header className="grid justify-items-center gap-4 text-center sm:grid-cols-[auto_1fr] sm:items-center sm:justify-items-stretch sm:text-start">
        <ProfileAvatar preset={draft?.avatar ?? profile?.avatar ?? 'a01'} path={profile?.avatar_path} size="xl" />
        <div className="grid gap-2">
          <Display as="h2">
            <UserText>{profile?.display_name ?? ''}</UserText>
          </Display>
          <p className="m-0 flex flex-wrap items-center justify-center gap-x-2 text-sm text-t2 sm:justify-start">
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
            <p className="m-0 text-base text-t1">
              <UserText>{draft.details.role_current || '—'}</UserText> <span aria-label="לכיוון">←</span> <UserText>{draft.details.role_target || '—'}</UserText>
            </p>
          )}
          <p className="m-0 flex flex-wrap items-center justify-center gap-2 text-xs text-t2 sm:justify-start">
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
            <span aria-hidden="true">·</span>
            <AppLink to="/me/settings" className="inline-flex items-center gap-1 font-semibold">
              <Settings className="size-4" aria-hidden="true" />
              הגדרות
            </AppLink>
          </p>
        </div>
      </header>

      <section aria-label="סיכום התקדמות" className="grid grid-cols-2 gap-4 sm:grid-cols-4 cq-xwide:grid-cols-2">
        <StatTile value={summary?.lessons_completed ?? 0} label="שיעורים" />
        <StatTile value={summary?.problems_solved ?? 0} label="תרגילים נפתרו" />
        <StatTile value={summary?.streak_current ?? 0} label="ימים ברצף" hint={summary ? `שיא: ${summary.streak_best}` : undefined} />
        <StatTile value={summary?.points_total ?? 0} label="נקודות" />
      </section>
      </div>
      </div>

      {!draft ? (
        <Skeleton className="h-96" />
      ) : (
        <form onSubmit={save} className="cq grid gap-5" noValidate>
          <div className="grid items-start gap-5 cq-wide:grid-cols-2">
          <div className="grid gap-5">
          <Panel id="identity" icon={UserRound} title="תמונה ושם" hint="כך אחרים רואים אותך ברשימת החברים, בלוח ובצ׳אט.">
            <PhotoPicker userId={userId} preset={draft.avatar ?? profile?.avatar ?? 'a01'} path={profile?.avatar_path} onPreset={(id) => patch({ avatar: id })} />
            <FormList>
              <TextRow label="שם פרטי" maxLength={40} value={draft.details.first_name ?? ''} onChange={(e) => setDetail('first_name', e.target.value)} />
              <TextRow label="שם משפחה" maxLength={40} value={draft.details.last_name ?? ''} onChange={(e) => setDetail('last_name', e.target.value)} />
              <TextRow label="שם לתצוגה" hint="זה השם שמופיע ליד התמונה." maxLength={40} value={draft.display_name ?? profile?.display_name ?? ''} onChange={(e) => patch({ display_name: e.target.value })} />
              <TextRow label="קצת עליי" hint="לא חובה, עד 280 תווים." maxLength={280} value={draft.details.bio} onChange={(e) => setDetail('bio', e.target.value)} />
            </FormList>
          </Panel>

          <Panel id="work" icon={Briefcase} title="איפה אני ולאן אני הולך">
            <FormList>
              <RoleSelect label="התפקיד היום" value={draft.details.role_current ?? ''} onChange={(v) => setDetail('role_current', v)} />
              <RoleSelect label="שואף להיות" value={draft.details.role_target ?? ''} onChange={(v) => setDetail('role_target', v)} />
              <TextRow label="חברה" maxLength={80} value={draft.details.company ?? ''} onChange={(e) => setDetail('company', e.target.value)} />
              <ExperienceSelect value={draft.experience} onChange={(v) => patch({ experience: v })} />
            </FormList>
          </Panel>

          </div>
          <div className="grid gap-5">
          <Panel
            id="private"
            icon={Lock}
            title="רק אני רואה"
            hint={
              <span className="inline-flex items-center gap-1.5">
                <Lock className="size-4" aria-hidden="true" />
                לא מוצג לחברים ולא למנהל.
              </span>
            }
          >
            <FormList>
              <BirthRow value={draft.birth_date} error={errors.birth} age={age} legacyYear={draft.legacy_year} onChange={(v) => patch({ birth_date: v })} />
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
          </Panel>

          <Panel id="links" icon={Link2} title="קישורים מקצועיים" hint="רק כתובות https. מוצגים לפי הפרטיות שבהגדרות.">
            <FormList>
              <TextRow label="LinkedIn" latin type="url" placeholder="https://www.linkedin.com/in/…" value={draft.linkedin} error={errors.linkedin} onChange={(e) => patch({ linkedin: e.target.value })} />
              <TextRow label="GitHub" latin type="url" placeholder="https://github.com/…" value={draft.github} error={errors.github} onChange={(e) => patch({ github: e.target.value })} />
            </FormList>
          </Panel>

          <Panel id="goals" icon={Target} title="יעדים שבועיים">
            <FormList>
              <TextRow label="דקות בשבוע" latin inputMode="numeric" value={String(draft.details.weekly_goal_minutes)} onChange={(e) => setDetail('weekly_goal_minutes', clampInt(e.target.value, 0, 3000))} />
              <TextRow label="שיעורים בשבוע" latin inputMode="numeric" value={String(draft.details.weekly_goal_lessons)} onChange={(e) => setDetail('weekly_goal_lessons', clampInt(e.target.value, 0, 100))} />
            </FormList>
          </Panel>
          </div>
          </div>

          <Rule />
          <div className="grid gap-3 sm:flex sm:items-center sm:justify-between">
            <div className="grid gap-2">{error && <Callout kind="trap" title="לא נשמר">{error}</Callout>}</div>
            <SaveButton busy={busy} saved={saved}>
              שמירת הפרופיל
            </SaveButton>
          </div>
        </form>
      )}
    </Page>
  );
}
