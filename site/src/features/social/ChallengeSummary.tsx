import type { ReactNode } from 'react';
import { Check, ListChecks, Target, Trophy } from 'lucide-react';
import { AppLink, Badge, Chip, IsoNode } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { PaneHeader } from '@/ui/PaneHeader';
import { Panel } from '@/ui/Panel';
import { KindTile } from '@/ui/kindTile';
import { NavTile } from '@/ui/shell/Nav';
import { DIFFICULTY_LABEL } from '@/features/arena/problem';
import { problemLink } from './challenge';
import { KIND_HE } from './ChallengesFrame';
import { Avatar } from './Frame';
import type { usePeople } from './hooks';
import { displayName } from './lib/friends';
import { clock } from './lib/race';
import type { ProblemInfo } from './names';
import { MiniBar, RowBox } from './Parts';
import type { ChallengeRow, EntryRow } from './types';

/** How an entry is doing, as a short badge: waiting, on the way, solved (with attempts and time) or not solved. */
export function EntryBadge({ e }: { e: EntryRow }) {
  if (e.status === 'invited') return <Badge>ממתין לתשובה</Badge>;
  if (e.status === 'declined') return <Badge tone="bad">דחה</Badge>;
  if (e.status === 'accepted') return <Badge tone="level">{e.attempts > 0 ? `${e.attempts} ניסיונות` : 'בדרך'}</Badge>;
  return <Badge tone={e.passed ? 'ok' : 'neutral'}>{e.passed ? `פתר · ${e.attempts} ניסיונות${e.solve_ms !== null ? ` · ${clock(e.solve_ms)}` : ''}` : 'לא פתר'}</Badge>;
}

/** The academy a problem belongs to, for its colour tile (the ids run `sql-041`, `py-007`, `np-003`, `lib-003`, `infra-004`, `alg-003`, `git-003`, `cloud-001`, `term-012`). */
const academyOf = (id: string, lang: string | undefined) => (id.startsWith('git') || id.startsWith('term') ? 'git' : id.startsWith('cloud') ? 'cloud' : lang === 'python' || id.startsWith('py') || id.startsWith('np') || id.startsWith('lib') || id.startsWith('infra') || id.startsWith('alg') ? 'python' : 'sql');

/** Whole days until the weekly challenge closes (the week runs Sunday to Saturday). */
function daysLeft(weekStart: string | null, now: number): number | null {
  if (!weekStart) return null;
  const end = new Date(`${weekStart}T00:00:00`);
  end.setDate(end.getDate() + 7);
  return Math.max(0, Math.ceil((end.getTime() - now) / 86_400_000));
}

/**
 * One challenge in the shape of the round 7 mockup (`challenge`, `challenges`): a header row (kind tile, title, one line, days left
 * and participants, the main action) and two boxes, who leads and the exercise. Used by the list screen (this week's challenge)
 * and by the challenge screen, which adds the invitation, race clock, result and solutions under it.
 */
export function ChallengeSummary({
  ch,
  entries,
  me,
  people,
  problem,
  now,
  action,
  hideOthers,
  exerciseLabel,
}: {
  ch: ChallengeRow;
  entries: EntryRow[];
  me: string;
  people: ReturnType<typeof usePeople>;
  problem: ProblemInfo | undefined;
  now: number;
  /** the main button of the header (continue, join) */
  action?: ReactNode;
  /** weekly: other people's results stay hidden until I have finished */
  hideOthers?: boolean;
  exerciseLabel?: string;
}) {
  const mine = entries.find((e) => e.user_id === me);
  const left = ch.kind === 'weekly' ? daysLeft(ch.week_start, now) : null;
  const label = problem ? `${problem.number}. ${problem.title}` : ch.problem_id;
  const academy = academyOf(ch.problem_id, problem?.lang);
  const rows = [...entries].sort((a, b) => Number(b.passed) - Number(a.passed) || (a.solve_ms ?? Infinity) - (b.solve_ms ?? Infinity) || Number(b.user_id === me) - Number(a.user_id === me));
  const share = (e: EntryRow) => (e.status === 'finished' ? 100 : e.status === 'accepted' ? (e.attempts > 0 ? 60 : 30) : 0);
  const tone = (e: EntryRow) => (e.status === 'finished' ? (e.passed ? 'green' : 'orange') : 'blue');
  return (
    <div className="grid min-w-0 content-start gap-3">
      <PaneHeader
        tile={<KindTile group="academy" kind={academy} size="lg" />}
        title={label}
        sub={`${KIND_HE[ch.kind]}${ch.title && ch.kind !== 'weekly' ? ` · ${ch.title}` : ''}${problem ? ` · ${DIFFICULTY_LABEL[problem.difficulty]}` : ''}`}
        meta={
          <>
            {left !== null && <Chip tone="warn">{left === 0 ? 'נסגר היום' : left === 1 ? 'נשאר יום אחד' : `נשארו ${left} ימים`}</Chip>}
            <Chip tone="neutral">{entries.length === 1 ? 'משתתף אחד' : `${entries.length} משתתפים`}</Chip>
          </>
        }
        {...(action ? { action } : {})}
      />
      <BoxGrid cols={2} min="20rem">
        <Panel title="מי מוביל" icon={<Trophy />} tone="yellow" bodyClassName="grid gap-2">
          {rows.length === 0 ? (
            <p className="m-0 text-sm text-t2">עוד אין משתתפים. מי שמצטרף ראשון מוביל.</p>
          ) : (
            rows.map((e) => {
              const hidden = Boolean(hideOthers) && e.user_id !== me && mine?.status !== 'finished';
              const person = people.get(e.user_id);
              return (
                <RowBox key={e.user_id} highlight={e.user_id === me} className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2.5 gap-y-1.5">
                  <Avatar person={person} size="sm" />
                  <b className="min-w-0 truncate text-sm">
                    <IsoNode>{e.user_id === me ? `${displayName(person)} (אני)` : displayName(person)}</IsoNode>
                  </b>
                  {hidden ? <Badge>בדרך</Badge> : <EntryBadge e={e} />}
                  <MiniBar value={hidden ? 30 : share(e)} tone={hidden ? 'blue' : tone(e)} className="col-span-full" />
                </RowBox>
              );
            })
          )}
        </Panel>
        <Panel title="התרגילים" icon={<ListChecks />} tone="blue" bodyClassName="grid gap-2">
          <RowBox>
            <NavTile tone={mine?.passed ? 'green' : 'navy'} className="size-7 rounded-sm [&_svg]:size-4">
              {mine?.passed ? <Check /> : <Target />}
            </NavTile>
            <AppLink to={problemLink(ch.problem_id, ch.id)} className="min-w-0 flex-1 truncate text-sm font-semibold">
              <IsoNode>{exerciseLabel ?? label}</IsoNode>
            </AppLink>
            <span dir="ltr" className="shrink-0 text-xs text-t2">{ch.problem_id}</span>
          </RowBox>
        </Panel>
      </BoxGrid>
    </div>
  );
}
