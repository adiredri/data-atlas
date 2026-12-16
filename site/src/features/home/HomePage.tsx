import { useMemo } from 'react';
import { AppLink, Button, Display, Eyebrow, IsoNode, Rule, StatTile } from '@/ui';
import { AREAS } from '@/app/areas';
import { useAuth } from '@/platform/auth/store';
import { content } from '@/features/lesson/content';
import { useAsync } from '@/features/lesson/hooks';
import { mergeModules, orderForTrack, weightFor } from '@/features/lesson/order';
import { routeAhead } from '@/features/lesson/pathMap';
import { StationDot } from '@/features/lesson/PathMapView';
import { useProgress } from '@/features/lesson/progress';
import { ContinueCard } from '@/features/progress/ContinueCard';
import { useIndex, useRoleChoice, useRoles } from '@/features/progress/hooks';
import { useProgressData } from '@/features/progress/lib/data';
import { roleReadiness } from '@/features/progress/lib/readiness';
import { dueCards } from '@/features/progress/lib/srs';
import { SignInNotice } from '@/features/progress/parts';
import { Reveal } from './Reveal';

/** What each area holds, from the built content (nothing is shown until the manifest arrives). */
function useAreaCounts(): Record<string, string> {
  const res = useAsync(() => content.manifest(), 'manifest');
  return useMemo(() => {
    if (res.status !== 'ready') return {};
    const a = res.data.areas;
    const n = (area: string) => a[area]?.count ?? 0;
    const out: Record<string, string> = {};
    if (n('path')) out.path = `${n('path')} שיעורים`;
    if (n('problems')) out.arena = `${n('problems')} בעיות`;
    if (n('glossary')) out.library = `${n('glossary')} מונחים`;
    if (n('interview')) out.interview = `${n('interview')} שאלות`;
    return out;
  }, [res]);
}

/** The next few stations on the learner's own line, drawn as a short stretch of the map. */
function RouteAhead() {
  const res = useAsync(() => content.modules(), 'modules');
  const p = useProgress();
  const track = p.track ?? 'bi_de';
  const stops = useMemo(() => {
    if (res.status !== 'ready') return [];
    const built = new Map(res.data.map((m) => [m.id, m]));
    const ordered = orderForTrack(mergeModules(res.data), track);
    return routeAhead(ordered, p, (m) => weightFor(track, m.id, built.get(m.id)?.roles), 4);
  }, [res, p, track]);
  if (stops.length === 0) return null;
  return (
    <section aria-labelledby="route-title" className="grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="route-title" className="font-display text-xl font-bold">
          התחנות הבאות שלך
        </h2>
        <AppLink to="/path" className="text-sm font-semibold">
          כל המפה
        </AppLink>
      </div>
      <ol className="m-0 grid list-none gap-x-4 p-0 md:grid-flow-col md:auto-cols-fr">
        {stops.map((s, i) => (
          <li key={s.module.id} className="grid grid-cols-[calc(var(--spacing)*5)_minmax(0,1fr)] gap-x-3 md:grid-cols-1 md:gap-y-2">
            <div className="relative grid justify-items-center md:justify-items-start">
              <StationDot station={s} className="mt-2.5 md:mt-0" />
              {i < stops.length - 1 && <span aria-hidden="true" className="absolute inset-x-0 top-5 bottom-0 mx-auto w-0 border-s-2 border-pri md:inset-x-auto md:inset-y-0 md:start-5 md:top-2.5 md:bottom-auto md:mx-0 md:h-0 md:w-full md:border-s-0 md:border-t-2" />}
            </div>
            <AppLink to={`/path/${s.module.id}`} className="mb-3 grid content-start gap-0.5 text-t1 no-underline md:mb-0">
              <span className="text-sm font-semibold">
                <IsoNode>{s.module.title_he}</IsoNode>
              </span>
              <span className="text-xs text-t2">{s.state === 'next' ? 'הבא בתור' : `${s.done}/${s.total} שיעורים`}</span>
            </AppLink>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function HomePage() {
  const areas = AREAS.filter((a) => a.id !== 'home');
  const counts = useAreaCounts();
  const auth = useAuth();
  const data = useProgressData();
  const roles = useRoles();
  const index = useIndex();
  const [roleId] = useRoleChoice();
  const now = useMemo(() => new Date(), []);

  const role = roles.status === 'ready' ? (roles.data.roles.find((r) => r.id === roleId) ?? roles.data.roles[0]) : undefined;
  const readiness = role && roles.status === 'ready' ? roleReadiness(role, roles.data.skills, data.levels).percent : null;
  const totalLessons = index.status === 'ready' ? index.data.lessons.length : 0;
  const due = dueCards(data.srs, now).length;
  // numbers only appear once there is something to show: a new learner sees no row of zeros
  const stats: Array<{ value: string | number; label: string; hint?: string }> = [
    data.streak > 0 && { value: data.streak, label: 'ימים ברצף', hint: data.streakBest > data.streak ? `השיא: ${data.streakBest}` : undefined },
    data.lessons > 0 && { value: totalLessons ? `${data.lessons}/${totalLessons}` : data.lessons, label: 'שיעורים שהושלמו' },
    data.problems > 0 && { value: data.problems, label: 'בעיות שנפתרו' },
    readiness !== null && readiness > 0 && { value: `${readiness}%`, label: role ? `מוכנות לתפקיד: ${role.he}` : 'מוכנות לתפקיד' },
  ].filter((s) => s !== false) as Array<{ value: string | number; label: string; hint?: string }>;
  const name = auth.status === 'authed' ? (auth.profile?.display_name || auth.profile?.username) : null;

  return (
    <div className="grid gap-10 lg:gap-12">
      <section aria-labelledby="home-title" className="grid gap-3 pt-2 lg:pt-6">
        <Eyebrow>{name ? 'ברוך שובך' : 'אטלס הדאטה'}</Eyebrow>
        <Display>
          <span id="home-title">{name ? <>שלום, <IsoNode>{name}</IsoNode></> : 'ממשיכים ללמוד'}</span>
        </Display>
        <p className="max-w-prose text-md text-t2">
          <IsoNode>כל עולם הנתונים על גבי פרויקט אמיתי: עמלות סוכני ביטוח, מהקליטה ועד הדשבורד.</IsoNode>
        </p>
        {auth.status === 'anon' && <SignInNotice />}
      </section>

      <Reveal>
        <section aria-label="המשך מאיפה שעצרת" className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-8">
          <ContinueCard />
          <div className="grid content-start gap-2 border-t-2 border-t1 pt-3">
            <h2 className="text-md font-bold">חזרות מרווחות</h2>
            {auth.status !== 'authed' ? (
              <p className="text-sm text-t2">חזרות נשמרות בחשבון: מושגים ושאלות שחוזרים בדיוק כשצריך.</p>
            ) : due > 0 ? (
              <>
                <p className="text-sm text-t2">{due === 1 ? 'חזרה אחת ממתינה' : `${due} חזרות ממתינות`}. כמה דקות עכשיו שומרות את מה שלמדתם.</p>
                <AppLink to="/progress/review" className="no-underline">
                  <Button tabIndex={-1} variant="secondary">
                    התחל חזרה
                  </Button>
                </AppLink>
              </>
            ) : (
              <p className="text-sm text-t2">אין חזרות ממתינות. שיעור שתסיימו יוסיף קלפים.</p>
            )}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <RouteAhead />
      </Reveal>

      {stats.length > 0 && (
        <Reveal>
          <section aria-label="סיכום" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map((s) => (
              <StatTile key={s.label} {...s} />
            ))}
          </section>
        </Reveal>
      )}

      <section aria-labelledby="areas-title" className="grid gap-2">
        <Rule label="לאן עוד" />
        <h2 id="areas-title" className="sr-only">
          כל האזורים
        </h2>
        <ul className="m-0 grid list-none gap-x-8 p-0 md:grid-cols-2">
          {areas.map((a) => (
            <li key={a.id} className="border-b border-bd">
              <AppLink to={a.path} className="grid min-h-touch grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 text-t1 no-underline hover:bg-s2 lg:px-2">
                <span className="grid gap-0.5">
                  <span className="text-base font-semibold">{a.label}</span>
                  <span className="text-xs text-t2">
                    <IsoNode>{a.blurb}</IsoNode>
                  </span>
                </span>
                <span className="text-sm font-semibold text-pri-ink">{counts[a.id] ?? ''}</span>
              </AppLink>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
