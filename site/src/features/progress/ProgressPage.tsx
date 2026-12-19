import { useMemo } from 'react';
import { Award, BookOpen, ChartNoAxesColumn, Clock, Flame, Gauge, Medal, RefreshCw, Star, Target, UserRound } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, SkeletonBlock } from '@/ui';
import { Panel as Card } from '@/ui/Panel';
import { CardRow } from '@/ui/IconCard';
import { useAuth } from '@/platform/auth/store';
import { Panel } from './Frame';
import { ContinueCard } from './ContinueCard';
import { ProgressFrame } from './ProgressFrame';
import { useIndex, useRoleChoice, useRoles, useTerms } from './hooks';
import { useProgressData } from './lib/data';
import { projectReadability, modulesDone } from './lib/readability';
import { averageLevel, roleReadiness } from './lib/readiness';
import { dueCards, boxCounts, BOX_NAMES_HE } from './lib/srs';
import { evaluateAchievements } from './lib/achievements';
import { lastWeeks, isSummaryTime, weekGoal } from './lib/summary';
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
  StatBox,
  StreakBadge,
  WeakCards,
  WeeklyChart,
  WEEK_GOAL_MINUTES,
} from './parts';

export default function ProgressPage() {
  const auth = useAuth();
  const data = useProgressData();
  const roles = useRoles();
  const index = useIndex();
  const mocks = useMockCount();
  const [roleId, setRoleId] = useRoleChoice();
  const [range] = useRange();
  const now = useMemo(() => new Date(), []);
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

    return (
      <>
        {auth.status === 'anon' && <SignInNotice />}

        <CardRow min="7.5rem" label="המספרים שלי">
          <StatBox icon={<BookOpen />} tone="blue" value={data.lessons} label="שיעורים" />
          <StatBox icon={<Target />} tone="red" value={data.problems} label="תרגילים" />
          <StatBox icon={<Flame />} tone="orange" value={data.streak} label="ימי רצף" />
          <StatBox icon={<Clock />} tone="teal" value={Math.round(data.minutes / 60)} label="שעות" />
          <StatBox icon={<Star />} tone="yellow" value={data.points.toLocaleString('en-US')} label="נקודות" />
        </CardRow>

        {isSummaryTime(now) && (
          <Panel className="border-pri bg-pri-s">
            <h2 className="text-lg font-semibold">סיכום השבוע</h2>
            <p className="text-sm">
              <IsoNode>
                {`למדתם ${goal.minutes} דקות, השלמתם ${goal.lessons} שיעורים ופתרתם ${goal.problems} בעיות. הרצף: ${data.streak} ימים.`}
                {spots[0] ? ` הנקודה החלשה ביותר: ${names.get(spots[0].term)?.he ?? (spots[0].term || spots[0].skill)}.` : ''}
              </IsoNode>
            </p>
          </Panel>
        )}

        <div className="grid items-start gap-4 @q-sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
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

          <div className="grid gap-4">
            <ContinueCard />
            <Card title="חזרה להיום" icon={<RefreshCw />} bodyClassName="grid gap-3">
              {data.source === 'local' ? (
                <p className="m-0 text-sm text-t2">חזרות מרווחות נשמרות בחשבון. התחברו כדי להתחיל.</p>
              ) : (
                <>
                  <div className="flex items-baseline gap-2">
                    <b className="text-2xl tabular-nums">{due.length}</b>
                    <span className="text-sm text-t2">{due.length === 0 ? 'אין חזרות ממתינות עכשיו' : `חזרות ממתינות, בערך ${Math.max(1, Math.round(due.length * 0.75))} דקות`}</span>
                  </div>
                  <ul className="m-0 grid list-none grid-cols-5 gap-1.5 p-0 text-center text-xs text-t2" aria-label="קלפים בכל קופסה">
                    {boxes.map((n, i) => (
                      <li key={BOX_NAMES_HE[i]} className="grid gap-0.5 rounded-md bg-s2 px-1 py-1.5">
                        <b className="text-base text-t1">{n}</b>
                        <span>קופסה {i + 1}</span>
                      </li>
                    ))}
                  </ul>
                  <div>
                    <AppLink to="/progress/review" className="no-underline">
                      <Button tabIndex={-1} size="sm" disabled={due.length === 0 && data.srs.length === 0}>
                        {due.length === 0 ? 'לדף החזרות' : 'להתחיל חזרה'}
                      </Button>
                    </AppLink>
                  </div>
                </>
              )}
            </Card>
          </div>
        </div>

        <Card
          title="נקודות חולשה"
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

        <div className="grid items-start gap-4 @q-sm:grid-cols-2">
          <Card title="קצב לימוד" icon={<Flame />} bodyClassName="grid gap-4">
            <StreakBadge days={data.streak} best={Math.max(data.streakBest, data.streak)} />
            <GoalLine minutes={goal.minutes} lessons={goal.lessons} problems={goal.problems} goal={WEEK_GOAL_MINUTES} />
            <WeeklyChart weeks={weeks} goalMinutes={WEEK_GOAL_MINUTES} />
          </Card>

          <Card title="התפקיד שאני מכוון אליו" icon={<UserRound />} info={role.summary} infoLabel="על התפקיד" bodyClassName="grid gap-3">
            <RolePicker roles={roleList} value={role.id} onChange={setRoleId} />
            <h3 className="m-0 text-sm font-semibold">המיומנויות שהתפקיד דורש</h3>
            <SkillBars readiness={readiness} limit={5} />
            <MissingList role={role} readiness={readiness} />
            <AppLink to="/interview" className="text-sm font-semibold text-pri-ink">
              לחדר הראיונות של התפקיד
            </AppLink>
          </Card>
        </div>

        <div className="grid items-start gap-4 @q-sm:grid-cols-2">
          <Card title="רמת השליטה לפי מיומנות" icon={<Medal />}>
            <MasteryList skills={skills} xp={data.xp} levels={data.levels} />
          </Card>
          <Card title="הישגים" icon={<Award />}>
            <AchievementGrid items={ach} />
          </Card>
        </div>
      </>
    );
  })();

  return (
    <ProgressFrame title="ההתקדמות שלי" lead="איפה אתם עומדים בפרויקט, במיומנויות ובדרך לתפקיד שבחרתם." range>
      {body}
    </ProgressFrame>
  );
}
