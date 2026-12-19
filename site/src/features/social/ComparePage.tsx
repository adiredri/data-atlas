import { useMemo } from 'react';
import { ChartNoAxesColumn, Lightbulb, MessageCircle, Radar as RadarIcon, Swords, TrendingUp } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, SkeletonBlock, useDevice } from '@/ui';
import { Panel as Card } from '@/ui/Panel';
import { ListRail, type RailItem } from '@/ui/ListRail';
import type { Params } from '@/app/router';
import { useIndex, useRoleChoice, useRoles } from '@/features/progress/hooks';
import { loadTermNames } from '@/features/arena/content';
import { loadMyDetails, loadPersonData } from './api';
import { Radar, PaceChart } from './Charts';
import { Avatar, Panel, PersonLine, Section, SocialPage } from './Frame';
import { useFriends, useQuery } from './hooks';
import { buildInsights, headToHead, radarSkills, type PersonView } from './lib/compare';
import { displayName } from './lib/friends';
import { buildView } from './lib/view';
import { useProblems } from './names';

/** `/friends/compare`: pick a friend. `/friends/compare/:username`: the head-to-head screen. */
export default function ComparePage({ params }: { params: Params }) {
  const f = useFriends();
  const username = params.username?.toLowerCase();
  const friend = username ? [...f.people.values()].find((p) => p.username === username && f.lists.friends.includes(p.id)) : undefined;
  const items: RailItem[] = f.lists.friends.map((id) => {
    const p = f.people.get(id);
    return { id, label: displayName(p), sub: p ? `@${p.username}` : '', icon: <Avatar person={p} size="md" />, bareIcon: true, to: `/friends/compare/${p?.username ?? ''}` };
  });
  const rail = <ListRail id="compare-people" label="חברים להשוואה" searchable items={items} {...(friend ? { activeId: friend.id } : {})} empty="אין חברים להשוואה" />;
  return (
    <SocialPage title="השוואה" rail={rail} {...(username ? { back: '/friends/compare' } : {})} lead="שני פרופילים זה לצד זה: קריאות הפרויקט, מוכנות לתפקיד, רצף ודקות, מפת מיומנויות ושמונה שבועות של קצב. הכול מחושב מהנתונים, בלי AI.">
      {f.status === 'loading' ? (
        <SkeletonBlock lines={6} />
      ) : !username ? (
        <Picker f={f} />
      ) : !friend ? (
        <EmptyState icon={<Swords />} title="החבר הזה לא ברשימה שלך" hint="אפשר להשוות רק עם חבר שאישר את הבקשה." action={<AppLink to="/friends/compare" className="text-sm font-semibold">לבחירת חבר</AppLink>} />
      ) : (
        <Duel friendId={friend.id} />
      )}
    </SocialPage>
  );
}

function Picker({ f }: { f: ReturnType<typeof useFriends> }) {
  const device = useDevice();
  if (f.lists.friends.length === 0) return <EmptyState icon={<Swords />} title="ההשוואה דורשת חבר" hint="הוסיפו חבר, ואחרי שיאשר תוכלו לראות את הקצב שלכם זה לצד זה." action={<AppLink to="/friends" className="text-sm font-semibold">להוספת חבר</AppLink>} />;
  // from 1024px the friends are the list rail; a phone has no rail, so the choice is in the page
  if (device !== 'phone') return <EmptyState icon={<Swords />} title="מול מי משווים?" hint="בחרו חבר מהרשימה, ותראו את הקצב שלכם זה לצד זה." />;
  return (
    <Section id="pick" title="מול מי משווים?">
      <ul className="m-0 grid list-none gap-2 p-0">
        {f.lists.friends.map((id) => {
          const p = f.people.get(id);
          return (
            <li key={id}>
              <AppLink to={`/friends/compare/${p?.username ?? ''}`} className="block no-underline">
                <Panel>
                  <PersonLine person={p} />
                </Panel>
              </AppLink>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

function Duel({ friendId }: { friendId: string }) {
  const f = useFriends();
  const roles = useRoles();
  const index = useIndex();
  const [roleId] = useRoleChoice();
  const { problems } = useProblems();
  const friend = f.people.get(friendId);
  const tier = f.visibility.get(friendId);
  const me = f.me ?? '';
  const q = useQuery(`duel:${me}:${friendId}`, async () => {
    const [mine, theirs, details, names] = await Promise.all([loadPersonData(me), loadPersonData(friendId), loadMyDetails(me), loadTermNames().catch(() => ({}) as Record<string, string>)]);
    return { mine, theirs, goal: details?.weekly_goal_minutes ?? 90, names };
  });

  const ready = q.status === 'ready' && roles.status === 'ready' && index.status === 'ready';
  const views = useMemo(() => {
    if (!(q.status === 'ready' && roles.status === 'ready' && index.status === 'ready')) return null;
    const now = new Date();
    const role = roles.data.roles.find((r) => r.id === roleId) ?? roles.data.roles[0] ?? null;
    const common = { lessons: index.data.lessons, skills: roles.data.skills, role, now };
    const mine = buildView({ id: me, name: 'אני', isMe: true, data: q.value.mine, tier: 'all', ...common });
    const theirs = buildView({ id: friendId, name: displayName(friend), isMe: false, data: q.value.theirs, tier: tier === 'all' ? 'all' : 'summary', ...common });
    return { mine, theirs, role, now };
  }, [q, roles, index, roleId, me, friendId, friend, tier]);

  if (!tier) return <EmptyState icon={<Swords />} title={`${displayName(friend)} בחר פרטיות ״פרטי״`} hint="אי אפשר להשוות עם מי שלא משתף. אם תרצו, בקשו ממנו לשנות את הפרטיות בדף ״אני״ לסיכום או להכול." />;
  if (q.status === 'failed' || roles.status === 'error' || index.status === 'error') return <EmptyState icon={<Swords />} title="לא הצלחנו לטעון את ההשוואה" action={<Button onClick={q.status === 'failed' ? q.reload : undefined}>נסה שוב</Button>} />;
  if (!ready || !views || q.status !== 'ready' || roles.status !== 'ready') return <SkeletonBlock lines={8} />;

  const { mine, theirs, role, now } = views;
  const axes = radarSkills(mine, theirs, roles.data.skills);
  const insights = buildInsights(mine, theirs, { skills: roles.data.skills, goalMinutes: q.value.goal, now, termNames: q.value.names });
  const h2h = mine.attempts && theirs.attempts ? headToHead(mine.attempts, theirs.attempts) : null;
  const title = (id: string) => problems.find((p) => p.id === id)?.title ?? id;
  const weekMinutes = (v: PersonView) => v.weeks[v.weeks.length - 1]?.minutes ?? 0;
  const rows: Array<{ label: string; a: number | null; b: number | null; fmt?: (n: number | null) => string }> = [
    { label: 'קריאות הפרויקט', a: mine.readability, b: theirs.readability, fmt: pct },
    { label: `מוכנות: ${role?.he ?? 'לתפקיד'}`, a: mine.readiness, b: theirs.readiness, fmt: pct },
    { label: 'ימים ברצף', a: mine.streak, b: theirs.streak },
    { label: 'דקות השבוע', a: weekMinutes(mine), b: weekMinutes(theirs) },
    { label: 'שיעורים', a: mine.lessons, b: theirs.lessons },
    { label: 'שאלות שנפתרו', a: mine.problems, b: theirs.problems },
    { label: 'נקודות', a: mine.points, b: theirs.points },
  ];

  return (
    <div className="grid min-w-0 content-start gap-4">
      <Card bodyClassName="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <span className="flex min-w-0 items-center justify-center gap-2">
          <Avatar person={undefined} />
          <b>אני</b>
        </span>
        <Swords className="size-5 text-t2" aria-label="מול" role="img" />
        <span className="flex min-w-0 items-center justify-center gap-2">
          <Avatar person={friend} />
          <b className="truncate">
            <IsoNode>{theirs.name}</IsoNode>
          </b>
        </span>
      </Card>
      {tier === 'summary' && (
        <Panel role="note">
          <b>סיכום בלבד</b>
          <span className="text-sm text-t2">{theirs.name} בחר לשתף סיכום. חלק מהמדדים והשוואת השאלות מוסתרים, והמסד לא מוסר אותם.</span>
        </Panel>
      )}

      <Card title="במספרים" icon={<ChartNoAxesColumn />}>
        <ul className="m-0 grid list-none gap-2 p-0" aria-label={`השוואת מדדים בין אני לבין ${theirs.name}`}>
          {rows.map((r) => {
            const lead = r.a !== null && r.b !== null && r.a !== r.b ? (r.a > r.b ? 'a' : 'b') : null;
            const show = (n: number | null) => (r.fmt ? r.fmt(n) : n === null ? '—' : String(n));
            const max = Math.max(r.a ?? 0, r.b ?? 0, 1);
            const pct = (n: number | null) => Math.round(((n ?? 0) / max) * 100);
            return (
              <li key={r.label} className="grid gap-2 rounded-2xl bg-s1 p-3.5 shadow-1">
                <span className="text-sm font-semibold text-t2">{r.label}</span>
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5">
                  <b className={lead === 'a' ? 'text-ok-ink' : ''}>
                    {show(r.a)}
                    {lead === 'a' && <span className="sr-only"> מוביל</span>}
                  </b>
                  <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-fill-2">
                    <i className="block h-full rounded-full bg-pri" style={{ width: `${pct(r.a)}%` }} />
                  </span>
                  <b className={lead === 'b' ? 'text-ok-ink' : ''}>
                    {show(r.b)}
                    {lead === 'b' && <span className="sr-only"> מוביל</span>}
                  </b>
                  <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-fill-2">
                    <i className="block h-full rounded-full bg-sys-teal" style={{ width: `${pct(r.b)}%` }} />
                  </span>
                </div>
                <span className="sr-only">אני: {show(r.a)}. {theirs.name}: {show(r.b)}.</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="מה אפשר להבין מזה" icon={<Lightbulb />} info="משפטים שנכתבים אוטומטית מהמספרים למעלה." infoLabel="איך נכתבים המשפטים">
        <ul className="m-0 grid list-none gap-2 p-0">
          {insights.map((i) => (
            <li key={i.id}>
              <Panel className="grid-cols-[auto_minmax(0,1fr)] items-start">
                <Lightbulb className={i.tone === 'warn' ? 'size-5 text-warn' : i.tone === 'ok' ? 'size-5 text-ok-ink' : 'size-5 text-t2'} aria-hidden="true" />
                <span className="text-base">
                  <IsoNode>{i.text}</IsoNode>
                </span>
              </Panel>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid items-start gap-4 @q-sm:grid-cols-2">
        <Card title="מפת מיומנויות" icon={<RadarIcon />}>
          <Radar axes={axes} me={mine} them={theirs} />
        </Card>
        <Card title="שמונה שבועות" icon={<TrendingUp />} info="דקות לימוד בכל שבוע, והקו המקווקו הוא יעד הדקות השבועי שלך." infoLabel="על הגרף">
          <PaceChart me={mine} them={theirs} goalMinutes={q.value.goal} />
        </Card>
      </div>

      <Card title="אותה שאלה בזירה" icon={<Swords />} info="שאלות ששניכם ניסיתם: מי פתר, בכמה ניסיונות ובכמה זמן." infoLabel="על ההשוואה בזירה">
        {h2h === null ? (
          <p className="text-sm text-t2">פירוט השאלות מוצג רק כשהחבר משתף הכול.</p>
        ) : h2h.length === 0 ? (
          <p className="text-sm text-t2">עוד אין שאלה ששניכם ניסיתם. שלחו אתגר כדי להתחיל.</p>
        ) : (
          <ul className="m-0 grid list-none gap-2 p-0">
            {h2h.slice(0, 12).map((r) => (
              <li key={r.problem}>
                <Panel>
                  <AppLink to={`/arena/${r.problem}`} className="font-semibold">
                    <IsoNode>{title(r.problem)}</IsoNode>
                  </AppLink>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <Attempt label="אני" a={r.me} win={r.winner === 'me'} />
                    <Attempt label={theirs.name} a={r.them} win={r.winner === 'them'} />
                  </div>
                </Panel>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex flex-wrap gap-2">
        <AppLink to={`/friends/challenges?to=${friend?.username ?? ''}`} className="no-underline">
          <Button tabIndex={-1} icon={<Swords className="size-4" aria-hidden="true" />}>
            שלחו לו אתגר
          </Button>
        </AppLink>
        <AppLink to={`/friends/chat/${friend?.username ?? ''}`} className="no-underline">
          <Button variant="secondary" tabIndex={-1} icon={<MessageCircle className="size-4" aria-hidden="true" />}>
            צ׳אט
          </Button>
        </AppLink>
      </div>
    </div>
  );
}

function Attempt({ label, a, win }: { label: string; a: { attempts: number; passed: boolean; bestMs: number | null }; win: boolean }) {
  return (
    <span className="grid gap-0.5 rounded-md bg-s2 p-2">
      <b className="truncate">
        <IsoNode>{label}</IsoNode>
        {win && <span className="ms-1.5 text-ok-ink">✓ ניצח</span>}
      </b>
      <span>{a.passed ? 'פתר' : 'לא פתר'}</span>
      <span className="text-t2">
        {a.attempts} ניסיונות{a.bestMs !== null && a.passed ? ` · ${(a.bestMs / 1000).toFixed(a.bestMs < 10_000 ? 1 : 0)} שנ׳` : ''}
      </span>
    </span>
  );
}
