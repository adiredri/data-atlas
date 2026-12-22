import { useState } from 'react';
import { Database, FileCode2, Mic, Route, ShieldCheck, Table2, Users, type LucideIcon } from 'lucide-react';
import { AppLink, IsoNode, Ltr, ProgressRing } from '@/ui';
import { InfoTip } from '@/ui/InfoTip';
import { MapPanel } from '@/ui/MapPanel';
import { HandsetList, HandsetRow } from '@/features/arena/HandsetRow';
import { LEVEL_HE, type Readiness, missingToTarget } from '@/features/progress/lib/readiness';
import type { RoleDef, Round } from '@/features/progress/lib/types';
import { RolePicker } from '@/features/progress/parts';

const DEPTH_HE = ['לא נשאל', 'כדאי להכיר', 'חשוב', 'ליבה'] as const;
const SHORT = 5;

function roundIcon(id: string): LucideIcon {
  if (/sql/.test(id)) return Database;
  if (/python|coding/.test(id)) return FileCode2;
  if (/model/.test(id)) return Table2;
  if (/pipeline|system|design/.test(id)) return Route;
  if (/quality|governance/.test(id)) return ShieldCheck;
  return Users;
}

const Heading = ({ children, action }: { children: string; action?: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3">
    <h2 className="m-0 text-lg font-bold">{children}</h2>
    {action}
  </div>
);

/** The interview room's front page on a phone: how ready, what would move it most, and the rounds. */
export function HandsetOverview({
  roles,
  role,
  onRole,
  readiness,
  rounds,
  counts,
  mocks,
}: {
  roles: RoleDef[];
  role: RoleDef;
  onRole: (id: string) => void;
  readiness: Readiness;
  rounds: Round[];
  counts: Map<string, number>;
  mocks: number;
}) {
  const [allRounds, setAllRounds] = useState(false);
  const [allSteps, setAllSteps] = useState(false);
  const target = role.target ?? 80;
  const missing = readiness.percent >= target ? null : missingToTarget(role, readiness, target);
  const more = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className="min-h-touch border-0 bg-transparent px-1 text-sm font-semibold text-pri-ink">
      {label}
    </button>
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <MapPanel label={`המוכנות שלך ל${role.he}`} className="grid gap-3 p-4">
        <RolePicker variant="menu" roles={roles} value={role.id} onChange={onRole} />
        <div className="flex items-center gap-3">
          <div className="grid min-w-0 flex-1">
            <b className="text-lg">
              <IsoNode>{`מוכנות ל${role.he}`}</IsoNode>
            </b>
            <span className="flex items-center gap-1 text-sm text-t2">
              {missing ? `היעד ${target}%, חסרים ${missing.steps.length} צעדים` : `עברתם את היעד, ${target}%`}
              <InfoTip label="איך מחושבת המוכנות">
                המוכנות מחושבת מרמות השליטה שלכם במיומנויות שהתפקיד דורש, ביחס ליעד של {target}%. {role.summary}
              </InfoTip>
            </span>
          </div>
          <ProgressRing value={readiness.percent} label={`מוכנות ל${role.he}`} />
        </div>
        <AppLink to="/interview/mock" className="flex h-touch items-center justify-center gap-2 rounded-md bg-pri text-md font-semibold text-on-pri no-underline">
          <Mic aria-hidden="true" className="size-4.5" />
          ראיון מדומה, 45 דקות
        </AppLink>
        {mocks > 0 && <p className="m-0 text-sm text-t2">ראיונות שסיימתם: {mocks}</p>}
      </MapPanel>

      {missing && (
        <>
          <Heading action={missing.steps.length > 3 && !allSteps ? more(`לכל ה-${missing.steps.length}`, () => setAllSteps(true)) : undefined}>מה יקדם אתכם הכי הרבה</Heading>
          <HandsetList>
            {missing.steps.slice(0, allSteps ? undefined : 3).map((s) => (
              <HandsetRow
                key={s.skill.id}
                title={<IsoNode>{s.skill.he}</IsoNode>}
                sub={`מ${LEVEL_HE[s.from]} ל${LEVEL_HE[s.to]}`}
                end={
                  <span className="rounded-sm bg-pri-s px-2 py-0.5 text-sm font-semibold text-pri-ink">
                    <Ltr>+{s.gain}%</Ltr>
                  </span>
                }
              />
            ))}
          </HandsetList>
        </>
      )}

      <Heading action={rounds.length > SHORT && !allRounds ? more(`לכל ה-${rounds.length}`, () => setAllRounds(true)) : undefined}>סבבים</Heading>
      <HandsetList>
        {rounds.slice(0, allRounds ? undefined : SHORT).map((r) => {
          const Icon = roundIcon(r.id);
          return (
            <HandsetRow
              key={r.id}
              icon={<Icon aria-hidden="true" />}
              title={<IsoNode>{r.he}</IsoNode>}
              sub={`${counts.get(r.id) ?? 0} שאלות · ${DEPTH_HE[r.depth[role.id] ?? 0]}`}
              to={`/interview/bank?round=${r.id}`}
            />
          );
        })}
      </HandsetList>
    </div>
  );
}
