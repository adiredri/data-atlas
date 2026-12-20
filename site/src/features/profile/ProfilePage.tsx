import { useEffect, useState } from 'react';
import { BookOpen, Cloud, CloudOff, Flame, Landmark, MapPin, Medal, Pencil, Rocket, Settings, Sparkles, Star, Target, Trophy, UserRound, Zap, type LucideIcon } from 'lucide-react';
import { AppLink, Button, EmptyState, Ltr, NavTile, Page, PhoneNavBar, Skeleton, UserText, cn, useDevice, type NavTone } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { CardRow } from '@/ui/IconCard';
import { Chip } from '@/ui/Chip';
import { Modal } from '@/ui/Modal';
import { Panel, PagePane } from '@/ui/Panel';
import { refreshProfile, useAuth } from '@/platform/auth/store';
import { supabase } from '@/platform/client';
import { usePendingCount } from '@/platform/progress/store';
import { loadPrivate } from '@/platform/profile';
import type { ProfileDetails, ProgressSummary } from '@/platform/types';
import { EditablePhoto, PresetPicker } from './PhotoPicker';

interface Overview {
  summary: ProgressSummary | null;
  details: ProfileDetails | null;
  city: string;
  country: string;
}

/** The profile as the learner's own page (round 9, 3.1): a header row, four colour cards and three equal boxes. The forms are on /me/settings. */
function useOverview(userId: string | null): Overview | null {
  const [data, setData] = useState<{ user: string; value: Overview } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      const [d, s, priv] = await Promise.all([
        supabase.from('profile_details').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('progress_summary').select('*').eq('user_id', userId).maybeSingle(),
        loadPrivate(userId),
      ]);
      if (live) setData({ user: userId, value: { summary: (s.data as ProgressSummary | null) ?? null, details: (d.data as ProfileDetails | null) ?? null, city: priv.city ?? '', country: priv.country ?? '' } });
    })();
    return () => {
      live = false;
    };
  }, [userId]);
  return data && data.user === userId ? data.value : null;
}

interface Badge {
  label: string;
  icon: LucideIcon;
  tone: NavTone;
}

function badgesOf(s: ProgressSummary | null): Badge[] {
  const out: Badge[] = [];
  if ((s?.lessons_completed ?? 0) >= 1) out.push({ label: 'שיעור ראשון', icon: BookOpen, tone: 'blue' });
  if ((s?.lessons_completed ?? 0) >= 25) out.push({ label: '25 שיעורים', icon: Medal, tone: 'indigo' });
  if ((s?.problems_solved ?? 0) >= 10) out.push({ label: '10 תרגילים', icon: Target, tone: 'green' });
  if ((s?.problems_solved ?? 0) >= 100) out.push({ label: '100 תרגילים', icon: Rocket, tone: 'red' });
  if ((s?.streak_best ?? 0) >= 7) out.push({ label: 'שבוע ברצף', icon: Flame, tone: 'orange' });
  if ((s?.points_total ?? 0) >= 1000) out.push({ label: 'אלף נקודות', icon: Star, tone: 'yellow' });
  return out;
}

function ColourStat({ icon: Icon, tone, value, label }: { icon: LucideIcon; tone: NavTone; value: string | number; label: string }) {
  return (
    <div className="grid h-full content-center justify-items-center gap-2 rounded-lg border border-bd bg-s1 p-4 text-center shadow-1">
      <NavTile tone={tone} className="size-10 rounded-md [&_svg]:size-5">
        <Icon aria-hidden="true" />
      </NavTile>
      <Ltr className="block text-2xl font-semibold leading-none tabular-nums">{value}</Ltr>
      <span className="text-sm leading-snug text-t2">{label}</span>
    </div>
  );
}

export default function ProfilePage() {
  const auth = useAuth();
  const device = useDevice();
  const pending = usePendingCount();
  const userId = auth.status === 'authed' ? auth.userId : null;
  const profile = auth.profile;
  const o = useOverview(userId);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  if (auth.status === 'loading') return <Skeleton className="mx-auto my-6 h-64 max-w-3xl" />;
  if (!userId) {
    return (
      <Page kind="form" className="gap-5 py-6">
        <h1 className="sr-only">הפרופיל שלי</h1>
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
              <AppLink to="/me/settings">
                <Button variant="quiet" tabIndex={-1}>
                  נראות ונגישות
                </Button>
              </AppLink>
            </div>
          }
        />
      </Page>
    );
  }

  const s = o?.summary ?? null;
  const d = o?.details ?? null;
  const fullName = d ? [d.first_name, d.last_name].filter(Boolean).join(' ') : '';
  const preset = profile?.avatar ?? 'a01';
  const badges = badgesOf(s);

  async function pickPreset(id: string) {
    if (!userId) return;
    setSaving(true);
    await supabase.from('profiles').update({ avatar: id }).eq('id', userId);
    await refreshProfile();
    setSaving(false);
  }

  const body = (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
      <header data-pane-header className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-bd bg-s1 px-4 py-3 shadow-1 max-sm:justify-center max-sm:text-center">
        <EditablePhoto userId={userId} preset={preset} path={profile?.avatar_path} />
        <div className="grid min-w-0 flex-1 basis-56 gap-1">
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
            {(d?.role_current || d?.role_target) && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  <UserText>{d.role_current || '—'}</UserText> <span aria-label="לכיוון">←</span> <UserText>{d.role_target || '—'}</UserText>
                </span>
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 max-sm:justify-center">
            {(s?.streak_current ?? 0) > 0 && <Chip tone="warn">{s?.streak_current} ימים ברצף</Chip>}
            <Chip tone="level">{(s?.points_total ?? 0).toLocaleString('he-IL')} נקודות</Chip>
            <span className="inline-flex items-center gap-1 text-xs text-t2">
              {pending ? <CloudOff className="size-3.5" aria-hidden="true" /> : <Cloud className="size-3.5" aria-hidden="true" />}
              {pending ? `${pending} פעולות ממתינות לסנכרון` : 'ההתקדמות מסונכרנת'}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="sm" variant="outline" icon={<Pencil className="size-4" aria-hidden="true" />} onClick={() => setEditing(true)}>
            לערוך פרופיל
          </Button>
          <AppLink to="/me/settings" className="no-underline">
            <Button size="sm" variant="quiet" tabIndex={-1} icon={<Settings className="size-4" aria-hidden="true" />}>
              הגדרות
            </Button>
          </AppLink>
        </div>
      </header>

      <CardRow cols={4} min="9rem" label="סיכום התקדמות">
        <ColourStat icon={BookOpen} tone="blue" value={s?.lessons_completed ?? 0} label="שיעורים" />
        <ColourStat icon={Target} tone="red" value={s?.problems_solved ?? 0} label="תרגילים נפתרו" />
        <ColourStat icon={Zap} tone="orange" value={s?.streak_current ?? 0} label="ימים ברצף" />
        <ColourStat icon={Star} tone="yellow" value={(s?.points_total ?? 0).toLocaleString('he-IL')} label="נקודות" />
      </CardRow>

      {!o ? (
        <Skeleton className="h-40" />
      ) : (
        <BoxGrid cols={3} min="15rem" equal>
          <Panel title="המטרה שלי" icon={<Target />} tone="green">
            <p className="m-0 text-sm">
              {d?.role_target ? (
                <>
                  להיות <UserText>{d.role_target}</UserText>
                  {d.role_current ? (
                    <>
                      , בהמשך לתפקיד <UserText>{d.role_current}</UserText>
                    </>
                  ) : null}
                  .
                </>
              ) : (
                <span className="text-t2">
                  עוד לא בחרת תפקיד שאתה שואף אליו. אפשר לעדכן ב<AppLink to="/me/settings#work">הגדרות</AppLink>.
                </span>
              )}
            </p>
          </Panel>
          <Panel title="הישגים" icon={<Trophy />} tone="yellow">
            {badges.length === 0 ? (
              <p className="m-0 text-sm text-t2">הישג ראשון מחכה בשיעור הראשון.</p>
            ) : (
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {badges.map((b) => (
                  <li key={b.label} className="grid w-20 justify-items-center gap-1 text-center">
                    <NavTile tone={b.tone} className="size-10 rounded-md [&_svg]:size-5">
                      <b.icon aria-hidden="true" />
                    </NavTile>
                    <span className="text-xs leading-tight text-t2">{b.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="פרטים" icon={<UserRound />} tone="indigo">
            <dl className="m-0 grid gap-1.5 text-sm">
              {(
                [
                  ['עיר', o.city, MapPin],
                  ['מדינה', o.country, Landmark],
                  ['חברה', d?.company ?? '', Sparkles],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-t2">{k}</dt>
                    <dd className="m-0 font-semibold">
                      <UserText>{String(v)}</UserText>
                    </dd>
                  </div>
                ))}
              {!o.city && !o.country && !d?.company && <p className="m-0 text-t2">עוד לא מילאת פרטים.</p>}
            </dl>
          </Panel>
        </BoxGrid>
      )}

      <Modal open={editing} onOpenChange={setEditing} title="עריכת פרופיל" description="תמונה או סמל. את השם, התפקיד והיעדים משנים בהגדרות." className="max-w-xl">
        <div className="grid gap-4">
          <div className="flex items-center gap-4">
            <EditablePhoto userId={userId} preset={preset} path={profile?.avatar_path} />
            <p className="m-0 text-sm text-t2">אפשר להעלות תמונה, או לבחור סמל במקומה.</p>
          </div>
          <PresetPicker preset={preset} onPreset={(id) => void pickPreset(id)} />
          <div className={cn('flex flex-wrap items-center justify-between gap-2', saving && 'opacity-60')}>
            <AppLink to="/me/settings#identity" className="text-sm font-semibold text-pri-ink">
              לשם, לתפקיד ולשאר הפרטים
            </AppLink>
            <Button onClick={() => setEditing(false)}>סיום</Button>
          </div>
        </div>
      </Modal>
    </div>
  );

  return device === 'phone' ? (
    <Page kind="form" className="gap-4 pb-24 pt-2">
      <PhoneNavBar title="הפרופיל שלי" heading to="/" />
      {body}
    </Page>
  ) : (
    <Page kind="split" className="lg:pb-0">
      <h1 className="sr-only">הפרופיל שלי</h1>
      <PagePane label="הפרופיל שלי">{body}</PagePane>
    </Page>
  );
}
