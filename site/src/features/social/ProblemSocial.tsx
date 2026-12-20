import { Suspense, lazy, type ReactNode } from 'react';
import { MessagesSquare, Swords } from 'lucide-react';
import { AppLink, Button } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { Panel } from '@/ui/Panel';
import { useAuth } from '@/platform/auth/store';
import { loadChallenges } from './api';
import { useQuery } from './hooks';

const Discussion = lazy(() => import('./Discussion'));

/**
 * What the social layer adds to an arena problem: a banner when one of my challenges is on this problem, and, at the bottom, the friends-only
 * discussion with the button that sends a challenge from it. Signed-out visitors see nothing and cost no request.
 */
export function ProblemBanner({ problemId }: { problemId: string }) {
  const auth = useAuth();
  const me = auth.status === 'authed' ? auth.userId : null;
  if (!me) return null;
  return <Banner problemId={problemId} me={me} />;
}

function Banner({ problemId, me }: { problemId: string; me: string }) {
  const q = useQuery(`problem-challenges:${me}`, loadChallenges);
  if (q.status !== 'ready') return null;
  const active = q.value.challenges.filter((c) => c.problem_id === problemId && c.status === 'open' && q.value.entries.some((e) => e.challenge_id === c.id && e.user_id === me && e.status === 'accepted'));
  if (active.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {active.map((c) => (
        <AppLink key={c.id} to={`/friends/challenges/${c.id}`} className="inline-flex items-center gap-2 rounded-md border border-pri bg-pri-s px-3 py-2 text-sm font-semibold text-pri-ink no-underline">
          <Swords className="size-4" aria-hidden="true" />
          {c.kind === 'race' ? 'מרוץ פעיל על השאלה הזו' : c.kind === 'weekly' ? 'זה אתגר השבוע' : 'אתגר מחבר על השאלה הזו'}
        </AppLink>
      ))}
    </div>
  );
}

/** The button that starts a challenge from this problem. It lives next to the discussion at the bottom of the page, where it does not push the title around. */
function ChallengeButton({ problemId, label = 'אתגר חבר בשאלה' }: { problemId: string; label?: string }) {
  const auth = useAuth();
  if (auth.status !== 'authed') return null;
  return (
    <AppLink to={`/friends/challenges?problem=${problemId}`} className="no-underline">
      <Button variant="secondary" tabIndex={-1} icon={<Swords className="size-4" aria-hidden="true" />}>
        {label}
      </Button>
    </AppLink>
  );
}

export function ProblemDiscussion({ problemId }: { problemId: string }) {
  return (
    <Suspense fallback={<ChallengeButton problemId={problemId} />}>
      <Discussion refKind="problem" refId={problemId} actions={<ChallengeButton problemId={problemId} />} />
    </Suspense>
  );
}

export function LessonDiscussion({ lessonId }: { lessonId: string }) {
  return (
    <Suspense fallback={null}>
      <Discussion refKind="lesson" refId={lessonId} />
    </Suspense>
  );
}

/**
 * The two containers under the editor (round 8, T3): the friends discussion and the challenge, side by side. An open
 * discussion takes the whole row, so the thread has room. Signed-out visitors get only the discussion box (its button says
 * to sign in).
 */
export function ProblemBoxes({ problemId, lead }: { problemId: string; lead?: ReactNode }) {
  const auth = useAuth();
  const authed = auth.status === 'authed';
  // round 9 (F3): the interview offer, the discussion and the challenge are equal boxes in one row under the editor
  const cols = 1 + (authed ? 1 : 0) + (lead ? 1 : 0);
  return (
    <BoxGrid cols={cols} min="13rem" equal className="shrink-0 gap-3">
      {lead}
      <Panel title="דיון עם חברים" icon={<MessagesSquare />} tone="blue" className="has-[[id^='discussion-']:not([hidden])]:col-span-full">
        <Suspense fallback={null}>
          <Discussion refKind="problem" refId={problemId} />
        </Suspense>
      </Panel>
      {authed && (
        <Panel title="אתגר חבר" icon={<Swords />} tone="orange" bodyClassName="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-t2">מי פותר מהר יותר?</span>
          <ChallengeButton problemId={problemId} label="לאתגר" />
        </Panel>
      )}
    </BoxGrid>
  );
}
