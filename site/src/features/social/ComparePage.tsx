import { useMemo, type ReactNode } from 'react';
import { ChartNoAxesColumn, Lightbulb, MessageCircle, Radar as RadarIcon, Swords, TrendingUp } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, SkeletonBlock, useDevice } from '@/ui';
import { Panel as Card } from '@/ui/Panel';
import { BoxGrid } from '@/ui/BoxGrid';
import { ListRail, type RailItem } from '@/ui/ListRail';
import type { Params } from '@/app/router';
import { useIndex, useRoleChoice, useRoles } from '@/features/progress/hooks';
import { loadTermNames } from '@/features/arena/content';
import { loadMyDetails, loadPersonData } from './api';
import { Butterfly, PaceChart, type ButterflyRow } from './Charts';
import { RowBox } from './Parts';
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

  const myName = displayName(f.people.get(me));
  const skillRows: ButterflyRow[] = axes.map((sk) => ({
    id: sk.id,
    label: sk.he,
    a: mine.levels[sk.id] ?? 0,
    b: theirs.levels[sk.id] ?? 0,
    max: 4,
    aText: `${mine.levels[sk.id] ?? 0}/4`,
    bText: `${theirs.levels[sk.id] ?? 0}/4`,
  }));
  const metricRows: ButterflyRow[] = rows.map((r) => {
    const show = (n: number | null) => (r.fmt ? r.fmt(n) : n === null ? '—' : String(n));
    return { id: r.label, label: r.label, a: r.a, b: r.b, max: Math.max(r.a ?? 0, r.b ?? 0, 1), aText: show(r.a), bText: show(r.b) };
  });

  return (
    <div className="grid min-w-0 content-start gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <DuelCard person={f.people.get(me)} name={myName} points={mine.points} me />
        <span className="text-md font-semibold text-t2">מול</span>
        <DuelCard
          person={friend}
          name={theirs.name}
          points={theirs.points}
          actions={
            <>
              <AppLink to={`/friends/challenges?to=${friend?.username ?? ''}`} aria-label={`אתגר ל${theirs.name}`} title="לאתגר" className="grid size-8 place-items-center rounded-full bg-fill text-t1 no-underline hover:bg-fill-2">
                <Swords className="size-4" aria-hidden="true" />
              </AppLink>
              <AppLink to={`/friends/chat/${friend?.username ?? ''}`} aria-label={`צ׳אט עם ${theirs.name}`} title="צ׳אט" className="grid size-8 place-items-center rounded-full bg-pri text-on-pri no-underline">
                <MessageCircle className="size-4" aria-hidden="true" />
              </AppLink>
            </>
          }
        />
      </div>
      {tier === 'summary' && (
        <Panel role="note">
          <b>סיכום בלבד</b>
          <span className="text-sm text-t2">{theirs.name} בחר לשתף סיכום. חלק מהמדדים והשוואת השאלות מוסתרים, והמסד לא מוסר אותם.</span>
        </Panel>
      )}

      <Card title="תחום מול תחום" icon={<RadarIcon />} tone="indigo" info="רמה בכל מיומנות, מ-0 עד 4. מוצגות המיומנויות שלפחות אחד מכם התחיל." infoLabel="על ההשוואה לפי תחום">
        {skillRows.length === 0 ? <p className="m-0 text-sm text-t2">עוד אין מיומנות שאחד מכם התחיל. אחרי שיעורים ותרגילים היא תופיע כאן.</p> : <Butterfly rows={skillRows} meName={myName} themName={theirs.name} label={`השוואת מיומנויות בין ${myName} לבין ${theirs.name}`} />}
      </Card>

      <BoxGrid cols={2} min="22rem">
        <Card title="במספרים" icon={<ChartNoAxesColumn />} tone="blue">
          <Butterfly rows={metricRows} meName={myName} themName={theirs.name} label={`השוואת מדדים בין ${myName} לבין ${theirs.name}`} />
        </Card>
        <Card title="שמונה שבועות" icon={<TrendingUp />} tone="green" info="דקות לימוד בכל שבוע, והקו המקווקו הוא יעד הדקות השבועי שלך." infoLabel="על הגרף">
          <PaceChart me={mine} them={theirs} goalMinutes={q.value.goal} />
        </Card>
        <Card title="מה אפשר להבין מזה" icon={<Lightbulb />} tone="yellow" info="משפטים שנכתבים אוטומטית מהמספרים למעלה." infoLabel="איך נכתבים המשפטים" bodyClassName="grid gap-2">
          {insights.map((i) => (
            <RowBox key={i.id} className="items-start">
              <Lightbulb className={i.tone === 'warn' ? 'mt-0.5 size-4 shrink-0 text-warn' : i.tone === 'ok' ? 'mt-0.5 size-4 shrink-0 text-ok-ink' : 'mt-0.5 size-4 shrink-0 text-t2'} aria-hidden="true" />
              <span className="min-w-0 text-base">
                <IsoNode>{i.text}</IsoNode>
              </span>
            </RowBox>
          ))}
        </Card>
        <Card title="אותה שאלה בזירה" icon={<Swords />} tone="red" info="שאלות ששניכם ניסיתם: מי פתר, בכמה ניסיונות ובכמה זמן." infoLabel="על ההשוואה בזירה" bodyClassName="grid gap-2">
          {h2h === null ? (
            <p className="m-0 text-sm text-t2">פירוט השאלות מוצג רק כשהחבר משתף הכול.</p>
          ) : h2h.length === 0 ? (
            <p className="m-0 text-sm text-t2">עוד אין שאלה ששניכם ניסיתם. שלחו אתגר כדי להתחיל.</p>
          ) : (
            h2h.slice(0, 12).map((r) => (
              <Panel key={r.problem}>
                <AppLink to={`/arena/${r.problem}`} className="font-semibold">
                  <IsoNode>{title(r.problem)}</IsoNode>
                </AppLink>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <Attempt label="אני" a={r.me} win={r.winner === 'me'} />
                  <Attempt label={theirs.name} a={r.them} win={r.winner === 'them'} />
                </div>
              </Panel>
            ))
          )}
        </Card>
      </BoxGrid>
    </div>
  );
}

/** One of the two people at the top of the duel: the picture, the name, the points (and, for the friend, the quick actions). */
function DuelCard({ person, name, points, me, actions }: { person: Parameters<typeof Avatar>[0]['person']; name: string; points: number; me?: boolean; actions?: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-3 rounded-lg border bg-s1 px-4 py-3 shadow-1 ${me ? 'border-pri' : 'border-bd'}`}>
      <Avatar person={person} size="lg" />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <b className="truncate text-md">
          <IsoNode>{name}</IsoNode>
          {me && <span className="ms-1.5 text-sm font-normal text-t2">(אני)</span>}
        </b>
        <span className="text-sm text-t2">
          <b className="tabular-nums text-t1">{points.toLocaleString('en-US')}</b> נקודות
        </span>
      </span>
      {actions && <span className="flex shrink-0 flex-wrap gap-1.5">{actions}</span>}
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
