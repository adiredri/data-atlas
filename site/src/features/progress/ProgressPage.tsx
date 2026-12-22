import { useMemo } from 'react';
import { Award, BookOpen, ChartNoAxesColumn, ChevronDown, Clock, Flame, Gauge, Map, Medal, NotebookPen, RefreshCw, CalendarDays, Star, Target, UserRound } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, ProgressRing, SkeletonBlock, usePhone } from '@/ui';
import { PhoneRows } from '@/features/org/PhoneRows';
import { BoxGrid } from '@/ui/BoxGrid';
import { KindTile } from '@/ui/kindTile';
import { areaBars } from '@/features/home/areaBars';
import { useArenaCounts } from '@/features/home/useHomeData';
import { Panel as Card } from '@/ui/Panel';
import { StatStrip } from '@/ui/IconCard';
import { useAuth } from '@/platform/auth/store';
import { ContinueCard } from './ContinueCard';
import { ResetCenter } from './ResetCenter';
import { ProgressFrame } from './ProgressFrame';
import { useIndex, useRoleChoice, useRoles, useTerms } from './hooks';
import { useProgressData } from './lib/data';
import { projectReadability, modulesDone } from './lib/readability';
import { averageLevel, roleReadiness } from './lib/readiness';
import { dueCards, boxCounts, BOX_NAMES_HE } from './lib/srs';
import { evaluateAchievements } from './lib/achievements';
import { lastWeeks, weekGoal } from './lib/summary';
import { recentDays } from './lib/activity';
import { useLearningLog } from './lib/useLearningLog';
import { KIND_HE, hrefOf, useNotes } from './lib/notes';
import { topWeakSpots } from './lib/weak';
import { useMockCount } from './lib/mock';
import { useRange } from './lib/range';
import {
  AchievementGrid,
  BarRow,
  GoalLine,
  MasteryList,
  MissingList,
  RolePicker,
  SignInNotice,
  SkillBars,
  StreakBadge,
  WeakCards,
  WeeklyChart,
  WEEK_GOAL_MINUTES,
} from './parts';

/** The last notes (round 9): up to three, newest first, each with its colour tile and two lines of text; the whole list is on the notes page. */
function RecentNotes() {
  const n = useNotes();
  const index = useIndex();
  const titles = useMemo(() => new globalThis.Map(index.status === 'ready' ? index.data.lessons.map((l) => [l.id, l.title_he]) : []), [index]);
  const rows = n.signedIn && n.status === 'ready' ? n.notes.slice(0, 3) : [];
  return (
    <Card title="הערות אחרונות" icon={<NotebookPen />} actions={<AppLink to="/progress/notes" className="text-sm font-semibold text-pri-ink no-underline">לכל ההערות</AppLink>} bodyClassName="grid content-start gap-2">
      {rows.length === 0 ? (
        <p className="m-0 text-sm text-t2">{n.signedIn ? 'הערה פרטית שתכתבו בתחתית שיעור תופיע כאן.' : 'הערות נשמרות בחשבון.'}</p>
      ) : (
        rows.map((x) => (
          <AppLink key={x.id} to={hrefOf(x.ref_kind, x.ref_id)} className="flex items-start gap-2.5 rounded-md bg-fill-2 px-3 py-2 text-t1 no-underline hover:bg-fill">
            <KindTile group="lesson" kind={x.ref_kind === 'problem' ? 'practice' : 'read'} />
            <span className="grid min-w-0 flex-1">
              <b className="truncate text-sm">
                <IsoNode>{titles.get(x.ref_id) ?? x.ref_id}</IsoNode>
              </b>
              <span className="line-clamp-2 text-xs text-t2">{x.body}</span>
              <span className="sr-only">{KIND_HE[x.ref_kind]}</span>
            </span>
          </AppLink>
        ))
      )}
    </Card>
  );
}

/** The last days that have anything in them, one line each (the same lines as the journal page). */
function RecentJournal() {
  const { events } = useLearningLog();
  const now = useMemo(() => new Date(), []);
  const days = useMemo(() => recentDays(events, now).slice(0, 4), [events, now]);
  return (
    <Card title="יומן למידה" icon={<CalendarDays />} actions={<AppLink to="/progress/journal" className="text-sm font-semibold text-pri-ink no-underline">ליומן המלא</AppLink>} bodyClassName="grid content-start gap-2">
      {days.length === 0 ? (
        <p className="m-0 text-sm text-t2">עוד אין פעילות בשבוע האחרון. שיעור, תרגיל או חזרה יופיעו כאן.</p>
      ) : (
        days.map((d) => (
          <div key={d.day} className="flex items-baseline gap-3 rounded-md bg-fill-2 px-3 py-2 text-sm">
            <b className="w-14 shrink-0">{d.label}</b>
            <span className="min-w-0 text-t2">{d.text}</span>
          </div>
        ))
      )}
    </Card>
  );
}

export default function ProgressPage() {
  const auth = useAuth();
  const phone = usePhone();
  const data = useProgressData();
  const roles = useRoles();
  const index = useIndex();
  const mocks = useMockCount();
  const [roleId, setRoleId] = useRoleChoice();
  const [range] = useRange();
  const now = useMemo(() => new Date(), []);
  const arenaCounts = useArenaCounts();
  const spots = useMemo(() => topWeakSpots(data.weak, 5), [data.weak]);
  const names = useTerms(spots.map((s) => s.term).filter(Boolean));

  const ready = roles.status === 'ready' && index.status === 'ready' && data.status !== 'loading';
  const body = (() => {
    if (roles.status === 'error' || index.status === 'error' || data.status === 'error') {
      return (
        <EmptyState
          icon={<ChartNoAxesColumn />}
          title="לא הצלחנו לטעון את ההתקדמות"
          hint="בדקו את החיבור ונסו שוב."
          action={<Button onClick={() => data.refresh()} icon={<RefreshCw className="size-4" aria-hidden="true" />}>נסה שוב</Button>}
        />
      );
    }
    if (!ready || roles.status !== 'ready' || index.status !== 'ready') return <SkeletonBlock lines={8} />;

    const { skills, roles: roleList } = roles.data;
    const role = roleList.find((r) => r.id === roleId) ?? roleList[0]!;
    const readiness = roleReadiness(role, skills, data.levels);
    const readable = projectReadability(index.data.lessons, data.results);
    const due = dueCards(data.srs, now);
    const boxes = boxCounts(data.srs);
    const goal = weekGoal(data.weekly, WEEK_GOAL_MINUTES, now);
    const weeks = lastWeeks(data.weekly, now, range);
    const done = modulesDone(index.data.lessons, data.results);
    const ach = evaluateAchievements({
      lessons: data.lessons,
      problems: data.problems,
      minutes: data.minutes,
      streakBest: Math.max(data.streakBest, data.streak),
      modulesDone: done.length,
      box5Cards: data.srs.filter((c) => c.box === 5).length,
      reviews: data.srs.reduce((s, c) => s + c.reviews, 0),
      weakClosed: data.weak.filter((w) => w.status === 'closed').length,
      maxSkillLevel: Math.max(0, ...Object.values(data.levels)),
      roleReady: readiness.percent >= (role.target ?? 80),
      mockDone: mocks,
    });
    const mastery = averageLevel(data.levels, skills.filter((s) => (data.xp[s.id] ?? 0) > 0));
    const masteryPercent = Math.round((mastery / 4) * 100);

    const pathPct = index.data.lessons.length ? Math.round((data.lessons / index.data.lessons.length) * 100) : 0;
    const bars = areaBars(pathPct, arenaCounts.percent('sql'), arenaCounts.percent('python'), arenaCounts.percent('git'));
    const areasCard = (
      <Card title="התקדמות לפי תחום" icon={<Map />} bodyClassName="grid content-start gap-3">
            {bars.map((b) => (
              <BarRow key={b.label} line={b.line} label={b.label} value={b.percent} ariaLabel={`${b.label}: ${b.percent}%`} />
            ))}
          </Card>
    );
    const reviewCard = (
      <Card title="חזרה להיום" icon={<RefreshCw />} bodyClassName="grid content-start gap-3">
            {data.source === 'local' ? (
              <p className="m-0 text-sm text-t2">חזרות מרווחות נשמרות בחשבון. התחברו כדי להתחיל.</p>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="grid flex-1 gap-0.5">
                    <b className="text-xl tabular-nums">{due.length} כרטיסים</b>
                    <span className="text-sm text-t2">{due.length === 0 ? 'אין חזרות ממתינות עכשיו' : `בערך ${Math.max(1, Math.round(due.length * 0.75))} דקות`}</span>
                  </div>
                  <ProgressRing small value={data.srs.length ? Math.round((boxes[boxes.length - 1]! / data.srs.length) * 100) : 0} label="כרטיסים בקופסה האחרונה" />
                </div>
                <ul className="m-0 grid list-none grid-cols-5 gap-1.5 p-0 text-center text-xs text-t2" aria-label="קלפים בכל קופסה">
                  {boxes.map((n, i) => (
                    <li key={BOX_NAMES_HE[i]} className="grid gap-0.5 rounded-md bg-s2 px-1 py-1.5">
                      <b className="text-base text-t1">{n}</b>
                      <span>קופסה {i + 1}</span>
                    </li>
                  ))}
                </ul>
                <AppLink to="/progress/review" className="no-underline">
                  <Button tabIndex={-1} size="sm" className="w-full" disabled={due.length === 0 && data.srs.length === 0}>
                    {due.length === 0 ? 'לדף החזרות' : 'להתחיל חזרה'}
                  </Button>
                </AppLink>
              </>
            )}
          </Card>
    );
    const weakCard = (
      <Card
          title={spots.length > 0 ? `${spots.length} נושאים שכדאי לחזק` : 'נקודות חולשה'}
          icon={<Target />}
          info="עד חמש הנקודות שהכי כדאי לתרגל עכשיו. כל אחת נסגרת אחרי 3 תשובות נכונות בימים שונים."
          infoLabel="איך נסגרת נקודת חולשה"
          actions={
            spots.length > 0 && (
              <AppLink to="/progress/weak" className="text-sm font-semibold text-pri-ink no-underline">
                לכולן ולתרגול
              </AppLink>
            )
          }
        >
          <WeakCards spots={spots.slice(0, 3)} names={names} />
        </Card>
    );
    const measuresCard = (
      <Card
            title="המדדים שלי"
            icon={<Gauge />}
            info="קריאות הפרויקט: קובץ נספר כשסיימתם שיעור שקושר אליו וענית נכון על רוב החידון. שליטה: ממוצע הרמות במיומנויות שהתחלתם, מ-נחשפתי עד מלמד. מוכנות: לפי חשיבות המודולים לתפקיד שבחרתם."
            infoLabel="מה נספר בכל מדד"
            bodyClassName="grid gap-3"
          >
            <BarRow label="קריאוּת הפרויקט" value={readable.percent} ariaLabel={`קריאות הפרויקט: ${readable.percent}%`} caption={`${readable.filesDone} מתוך ${readable.filesTotal} קבצים`} />
            <BarRow label="שליטה במיומנויות" value={masteryPercent} ariaLabel={`שליטה ממוצעת: ${masteryPercent}%`} />
            <BarRow label={`מוכנות: ${role.he}`} value={readiness.percent} ariaLabel={`מוכנות לתפקיד ${role.he}: ${readiness.percent}%`} caption={`היעד הוא ${role.target ?? 80}%`} />
          </Card>
    );
    const paceCard = (
      <Card title="קצב לימוד" icon={<Flame />} bodyClassName="grid gap-4">
            <StreakBadge days={data.streak} best={Math.max(data.streakBest, data.streak)} />
            <GoalLine minutes={goal.minutes} lessons={goal.lessons} problems={goal.problems} goal={WEEK_GOAL_MINUTES} />
            <WeeklyChart weeks={weeks} goalMinutes={WEEK_GOAL_MINUTES} />
          </Card>
    );
    const roleCard = (
      <Card title="התפקיד שאני מכוון אליו" icon={<UserRound />} info={role.summary} infoLabel="על התפקיד" bodyClassName="grid gap-3">
            <RolePicker roles={roleList} value={role.id} onChange={setRoleId} />
            <h3 className="m-0 text-sm font-semibold">המיומנויות שהתפקיד דורש</h3>
            <SkillBars readiness={readiness} limit={5} />
            <MissingList role={role} readiness={readiness} />
            <AppLink to="/interview" className="text-sm font-semibold text-pri-ink">
              לחדר הראיונות של התפקיד
            </AppLink>
          </Card>
    );
    const masteryCard = (
      <Card title="רמת השליטה לפי מיומנות" icon={<Medal />}>
            <MasteryList skills={skills} xp={data.xp} levels={data.levels} />
          </Card>
    );
    const achievementsCard = (
      <Card title="הישגים" icon={<Award />}>
            <AchievementGrid items={ach} />
          </Card>
    );

    // a phone (ADR 0038): the numbers in a small grid, the week, the areas and what waits; everything else is folded under one tap
    if (phone)
      return (
        <>
          {auth.status === 'anon' && <SignInNotice />}
          <dl aria-label="המספרים שלי" className="m-0 grid grid-cols-4 divide-x divide-bd rounded-lg border border-bd bg-s1 py-2.5 text-center">
            {[
              ['שיעורים', data.lessons],
              ['תרגילים', data.problems],
              ['ימי רצף', data.streak],
              ['שעות', Math.round(data.minutes / 60)],
            ].map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col-reverse gap-0.5">
                <dt className="text-xs text-t2">{label}</dt>
                <dd dir="ltr" className="m-0 text-xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <Card title="השבוע" icon={<Flame />} bodyClassName="grid gap-3">
            <GoalLine minutes={goal.minutes} lessons={goal.lessons} problems={goal.problems} goal={WEEK_GOAL_MINUTES} />
          </Card>
          {areasCard}
          <PhoneRows
            label="מה מחכה"
            rows={[
              { key: 'review', title: `${due.length} כרטיסיות לחזרה`, sub: due.length === 0 ? 'אין חזרות ממתינות עכשיו' : `בערך ${Math.max(1, Math.round(due.length * 0.75))} דקות`, lead: <RefreshCw aria-hidden="true" className="size-5 text-pri-ink" />, to: '/progress/review' },
              { key: 'weak', title: `${spots.length} נקודות חולשה`, sub: spots.map((w) => names.get(w.term)?.he ?? w.term).filter(Boolean).join(', ') || 'אין כרגע מה לחזק', lead: <Target aria-hidden="true" className="size-5 text-pri-ink" />, to: '/progress/weak' },
            ]}
          />
          <details className="group min-w-0">
            <summary className="flex h-touch cursor-pointer list-none items-center justify-center gap-2 rounded-md border border-bd bg-s1 text-md font-semibold text-pri-ink [&::-webkit-details-marker]:hidden">
              כל שאר הנתונים
              <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
              <p className="m-0 flex items-center gap-2 text-md">
                <Star aria-hidden="true" className="size-4.5 text-t2" />
                <b dir="ltr" className="tabular-nums">{data.points.toLocaleString('en-US')}</b> נקודות
              </p>
              <ContinueCard compact />
              {reviewCard}
              {weakCard}
              <RecentNotes />
              <RecentJournal />
              {measuresCard}
              {paceCard}
              {roleCard}
              {masteryCard}
              {achievementsCard}
              <ResetCenter />
            </div>
          </details>
        </>
      );

    return (
      <>
        {auth.status === 'anon' && <SignInNotice />}

        <StatStrip
          label="המספרים שלי"
          items={[
            { icon: <BookOpen />, value: data.lessons, label: 'שיעורים' },
            { icon: <Target />, value: data.problems, label: 'תרגילים' },
            { icon: <Flame />, value: data.streak, label: 'ימי רצף' },
            { icon: <Clock />, value: Math.round(data.minutes / 60), label: 'שעות' },
            { icon: <Star />, value: data.points.toLocaleString('en-US'), label: 'נקודות' },
          ]}
        />

        <div className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-3 cq-wide:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          {areasCard}
          {reviewCard}
        </div>

        {weakCard}

        <BoxGrid cols={2} min="20rem" equal>
          <RecentNotes />
          <RecentJournal />
        </BoxGrid>

        <BoxGrid cols={2} min="20rem" equal>
          {measuresCard}
          <ContinueCard compact />
          {paceCard}
          {roleCard}
          {masteryCard}
          {achievementsCard}
        </BoxGrid>

        <ResetCenter />
      </>
    );
  })();

  return (
    <ProgressFrame title="ההתקדמות שלי" lead="איפה אתם עומדים בפרויקט, במיומנויות ובדרך לתפקיד שבחרתם." range>
      {body}
    </ProgressFrame>
  );
}
