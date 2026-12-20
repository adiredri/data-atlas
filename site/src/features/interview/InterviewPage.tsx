import { useMemo } from 'react';
import { Gauge, ListChecks, Layers, Mic, Notebook, Timer } from 'lucide-react';
import { AppLink, Badge, Button, EmptyState, IsoNode, Ltr, ProgressBar, ProgressRing, SkeletonBlock, useDevice } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { FlowGrid, Panel as UiPanel } from '@/ui/Panel';
import { InterviewShell } from './InterviewShell';
import { useInterviewMeta, useQuestions, useRoleChoice, useRoles } from '@/features/progress/hooks';
import { useProgressData } from '@/features/progress/lib/data';
import { LEVEL_HE, missingToTarget, roleReadiness } from '@/features/progress/lib/readiness';
import { MissingList, RolePicker } from '@/features/progress/parts';
import { useMockCount } from '@/features/progress/lib/mock';

export const DEPTH_HE = ['לא נשאל', 'כדאי להכיר', 'חשוב', 'ליבה'] as const;

export default function InterviewPage() {
  const roles = useRoles();
  const meta = useInterviewMeta();
  const bank = useQuestions();
  const data = useProgressData();
  const mocks = useMockCount();
  const [roleId, setRoleId] = useRoleChoice();
  const phone = useDevice() === 'phone';
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    if (bank.status === 'ready') for (const q of bank.data) m.set(q.round, (m.get(q.round) ?? 0) + 1);
    return m;
  }, [bank]);

  let body;
  if (roles.status === 'error' || meta.status === 'error' || bank.status === 'error') {
    body = <EmptyState icon={<Mic />} title="לא הצלחנו לטעון את חדר הראיונות" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => location.reload()}>נסה שוב</Button>} />;
  } else if (roles.status !== 'ready' || meta.status !== 'ready' || bank.status !== 'ready') {
    body = <SkeletonBlock lines={8} />;
  } else {
    const { roles: list, skills } = roles.data;
    const role = list.find((r) => r.id === roleId) ?? list[0]!;
    const readiness = roleReadiness(role, skills, data.levels);
    const rounds = meta.data.rounds.filter((r) => (r.depth[role.id] ?? 0) > 0).sort((a, b) => (b.depth[role.id] ?? 0) - (a.depth[role.id] ?? 0));
    const total = rounds.reduce((s, r) => s + (counts.get(r.id) ?? 0), 0);
    const target = role.target ?? 80;
    const missing = readiness.percent >= target ? null : missingToTarget(role, readiness, target);
    body = (
      <div className="grid min-w-0 grid-cols-1 content-start gap-4">
        {!phone && (
          <BoxGrid cols={2} min="22rem" equal>
            <UiPanel title={`המוכנות שלך ל${role.he}`} icon={<Gauge />} tone="pink" info={<>המוכנות מחושבת מרמות השליטה שלכם במיומנויות שהתפקיד דורש, ביחס ליעד של {target}%. {role.summary}</>} infoLabel="איך מחושבת המוכנות">
              <div className="flex flex-wrap items-center gap-4">
                <ProgressRing value={readiness.percent} label={`מוכנות ל${role.he}`} />
                <div className="grid gap-0.5">
                  <span className="text-t2">
                    <b className="text-2xl font-semibold text-t1 tabular-nums">{readiness.percent}%</b> מוכנות · יעד {target}%
                  </span>
                  <span className="text-sm text-t2">{missing ? `עוד ${missing.steps.length} צעדים כדי להגיע ליעד` : 'עברתם את יעד המוכנות לתפקיד הזה'}</span>
                </div>
              </div>
            </UiPanel>
            <UiPanel title="ראיון מדומה" icon={<Timer />} tone="indigo" info="שלושה שלבים: חימום, שאלות ליבה, תכנון ואנשים. השאלות נבחרות לפי התפקיד ונקודות החולשה שלכם." infoLabel="על הראיון המדומה">
              <div className="grid gap-3">
                <p className="m-0 text-sm text-t2">45 דקות, שלושה שלבים. ראיונות שסיימתם: {mocks}</p>
                <AppLink to="/interview/mock" className="no-underline">
                  <Button tabIndex={-1} size="sm" icon={<Timer className="size-4" aria-hidden="true" />}>
                    התחלה
                  </Button>
                </AppLink>
              </div>
            </UiPanel>
          </BoxGrid>
        )}
        {!phone && missing && (
          <UiPanel title={`מה חסר כדי להגיע ל-${target}%`} icon={<ListChecks />} tone="blue">
            <BoxGrid cols={2} min="18rem" equal className="gap-2.5">
              {missing.steps.slice(0, 6).map((st) => (
                <div key={st.skill.id} className="flex items-center justify-between gap-2 rounded-md border border-bd bg-s1 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <IsoNode>{st.skill.he}</IsoNode>: מ{LEVEL_HE[st.from]} ל{LEVEL_HE[st.to]}
                  </span>
                  <Badge tone="brand" className="shrink-0 whitespace-nowrap">
                    <Ltr>+{st.gain}%</Ltr>
                  </Badge>
                </div>
              ))}
            </BoxGrid>
          </UiPanel>
        )}
      {phone && (
      <FlowGrid min="22rem">
        {phone && <UiPanel title="המוכנות שלך" icon={<Gauge />} info={<>המוכנות מחושבת מרמות השליטה שלכם במיומנויות שהתפקיד דורש, ביחס ליעד של {role.target ?? 80}%. {role.summary}</>} infoLabel="איך מחושבת המוכנות">
          <div className="grid gap-3">
            <RolePicker variant="menu" roles={list} value={role.id} onChange={setRoleId} />
            <div className="grid gap-1.5">
              <span className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold">מוכנות ל{role.he}</span>
                <span className="text-t2 tabular-nums">
                  <b className="text-base text-t1">{readiness.percent}%</b> מתוך יעד {role.target ?? 80}%
                </span>
              </span>
              <ProgressBar value={readiness.percent} label={`מוכנות ל${role.he}`} />
            </div>
            <MissingList role={role} readiness={readiness} />
          </div>
        </UiPanel>}
        {phone && <UiPanel title="ראיון מדומה" icon={<Timer />} info="שלושה שלבים: חימום, שאלות ליבה, תכנון ואנשים. השאלות נבחרות לפי התפקיד ונקודות החולשה שלכם." infoLabel="על הראיון המדומה">
          <div className="grid justify-items-start gap-3">
            <p className="m-0 text-sm text-t2">45 דקות, שלושה שלבים. ראיונות שסיימתם: {mocks}</p>
            <AppLink to="/interview/mock" className="no-underline">
              <Button tabIndex={-1}>התחל ראיון מדומה</Button>
            </AppLink>
          </div>
        </UiPanel>}
        <UiPanel title={`${rounds.length} סבבים ל${role.he}`} icon={<Layers />} info={`${total} שאלות בבנק, כולן עם תשובה לדוגמה ומחוון.`} infoLabel="על הסבבים">
          <ul className="m-0 grid list-none gap-3 p-0">
            {rounds.map((r) => (
              <li key={r.id} className="grid content-start gap-1 border-b border-bd pb-3 last:border-b-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="m-0 text-base font-semibold">
                    <IsoNode>{r.he}</IsoNode>
                  </h3>
                  <Badge tone={(r.depth[role.id] ?? 0) >= 3 ? 'brand' : 'neutral'}>{DEPTH_HE[r.depth[role.id] ?? 0]}</Badge>
                </div>
                <p className="m-0 text-sm text-t2">
                  <IsoNode>{r.asks}</IsoNode>
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <AppLink to={`/interview/bank?round=${r.id}`} className="font-semibold text-pri-ink">
                    {counts.get(r.id) ?? 0} שאלות לתרגול
                  </AppLink>
                  {r.link && (
                    <AppLink to={r.link} className="font-semibold text-pri-ink">
                      <IsoNode>{r.practice}</IsoNode>
                    </AppLink>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </UiPanel>
        <UiPanel title="הפרויקט כסיפור" icon={<Notebook />}>
          <div className="grid justify-items-start gap-3">
            <p className="m-0 text-sm text-t2">פיץ׳ של שתי דקות, ארבעה סיפורי STAR והמגבלות שכדאי להודות בהן.</p>
            <AppLink to="/interview/stories" className="no-underline">
              <Button tabIndex={-1} variant="secondary">
                לסיפורים
              </Button>
            </AppLink>
          </div>
        </UiPanel>
      </FlowGrid>
      )}
      </div>
    );
  }
  return (
    <InterviewShell title="חדר ראיונות" lead="שאלות לפי תפקיד ורמה, תשובות לדוגמה עם מחוון, וראיון מדומה." active="overview">
      {body}
    </InterviewShell>
  );
}
