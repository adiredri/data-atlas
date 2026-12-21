import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAnimatedNavigate } from '@/app/transition';
import { CalendarDays, Flag, Send, Swords, Timer } from 'lucide-react';
import { AppLink, Button, Chip, EmptyState, SegmentedControl, SkeletonBlock, useDevice, useToast } from '@/ui';
import { FilterSelect } from '@/features/arena/FilterSelect';
import { DIFFICULTY_LABEL } from '@/features/arena/problem';
import { createChallenge, ensureWeekly, errorText, joinWeekly, loadSolvedIds, loadWeakOf } from './api';
import { Panel as Card } from '@/ui/Panel';
import { problemLink } from './challenge';
import { ChallengeSummary } from './ChallengeSummary';
import { ChallengesFrame, KIND_HE, titleOf, useChallengeData } from './ChallengesFrame';
import { Panel, PersonLine, Section } from './Frame';
import { useFriends, usePeople, type Friends } from './hooks';
import { displayName } from './lib/friends';
import { outcome, RACE_LIMIT_S } from './lib/race';
import { pickWeeklyProblem, sundayOf } from './lib/weekly';
import { useProblems, type ProblemInfo } from './names';
import { ProblemPicker } from './ProblemPicker';
import type { ChallengeRow, EntryRow } from './types';

export default function ChallengesPage() {
  const f = useFriends();
  const { problems } = useProblems();
  const q = useChallengeData(f);
  const device = useDevice();
  return (
    <ChallengesFrame f={f} data={q.status === 'ready' ? q.value : undefined} title="אתגרים" lead="לשלוח שאלה מהזירה לחבר, להתחרות עליה בזמן אמת, ולפתור יחד את אתגר השבוע.">
      {f.status === 'loading' || q.status === 'loading' ? (
        <SkeletonBlock lines={6} />
      ) : q.status === 'failed' ? (
        <EmptyState icon={<Swords />} title="לא הצלחנו לטעון את האתגרים" action={<Button onClick={q.reload}>נסה שוב</Button>} />
      ) : (
        <div className="grid min-w-0 content-start gap-3">
          <Weekly f={f} problems={problems} data={q.value} onChanged={q.reload} />
          <Compose f={f} problems={problems} />
          {device === 'phone' && <Lists f={f} problems={problems} data={q.value} />}
        </div>
      )}
    </ChallengesFrame>
  );
}

/* ───────── the weekly challenge ───────── */

/** This week's challenge as the summary of the mockups (who leads, the exercise), or the button that opens it. */
function Weekly({ f, problems, data, onChanged }: { f: Friends; problems: ProblemInfo[]; data: { challenges: ChallengeRow[]; entries: EntryRow[] }; onChanged: () => void }) {
  const { show } = useToast();
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const week = sundayOf(new Date());
  const current = data.challenges.find((c) => c.kind === 'weekly' && c.week_start === week);
  const entries = current ? data.entries.filter((e) => e.challenge_id === current.id) : [];
  const mine = entries.find((e) => e.user_id === f.me);
  const people = usePeople(entries.map((e) => e.user_id));
  const open = async () => {
    if (!f.me) return;
    setBusy(true);
    try {
      const ids = [f.me, ...f.lists.friends];
      const [weak, solved] = await Promise.all([loadWeakOf(ids), loadSolvedIds(f.me)]);
      const pick = pickWeeklyProblem(problems, weak, solved);
      if (!pick.problem) {
        show({ title: 'אין עדיין שאלה מתאימה בזירה.' });
        return;
      }
      const id = await ensureWeekly(pick.problem.id);
      await joinWeekly(id).catch(() => undefined);
      onChanged();
    } catch (e) {
      show({ title: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const join = async () => {
    if (!current) return;
    setBusy(true);
    try {
      await joinWeekly(current.id);
      onChanged();
    } catch (e) {
      show({ title: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  if (!current)
    return (
      <Card title="אתגר השבוע" icon={<CalendarDays />} tone="orange" info="כל יום ראשון נפתחת שאלה אחת לכולם, מהנושא שבו לרוב הקבוצה יש חולשה. התוצאות בסוף השבוע." infoLabel="על אתגר השבוע" bodyClassName="flex flex-wrap items-center justify-between gap-3">
        <span className="text-base text-t2">עוד לא נפתח השבוע.</span>
        <Button size="sm" loading={busy} onClick={() => void open()} icon={<Flag className="size-4" aria-hidden="true" />}>
          פתיחת אתגר השבוע
        </Button>
      </Card>
    );
  return (
    <ChallengeSummary
      ch={current}
      entries={entries}
      me={f.me ?? ''}
      people={people}
      problem={problems.find((p) => p.id === current.problem_id)}
      now={now}
      hideOthers
      action={
        mine ? (
          <>
            {mine.status !== 'finished' && (
              <AppLink to={problemLink(current.problem_id, current.id)} className="no-underline">
                <Button size="sm" tabIndex={-1}>
                  להמשיך
                </Button>
              </AppLink>
            )}
            <AppLink to={`/friends/challenges/${current.id}`} className="no-underline">
              <Button size="sm" variant="secondary" tabIndex={-1}>
                לתוצאות
              </Button>
            </AppLink>
          </>
        ) : (
          <Button size="sm" loading={busy} onClick={() => void join()}>
            מצטרפים
          </Button>
        )
      }
    />
  );
}

/* ───────── send a challenge ───────── */

const control = 'h-7 min-w-0 rounded-sm border border-bd bg-s1 px-2 text-sm text-t1';

/** "שליחת אתגר": one row of compact controls (friend, kind) and the problem picker under it. */
function Compose({ f, problems }: { f: Friends; problems: ProblemInfo[] }) {
  const { show } = useToast();
  const navigate = useAnimatedNavigate();
  const [params] = useSearchParams();
  const wanted = params.get('to')?.toLowerCase();
  const start = [...f.people.values()].find((p) => p.username === wanted && f.lists.friends.includes(p.id))?.id ?? f.lists.friends[0] ?? '';
  const [friend, setFriend] = useState(start);
  const [problem, setProblem] = useState(params.get('problem') ?? '');
  const [kind, setKind] = useState<'send' | 'race'>('send');
  const [busy, setBusy] = useState(false);
  const chosen = problems.find((p) => p.id === problem);
  const friendId = friend && f.lists.friends.includes(friend) ? friend : start;

  if (f.lists.friends.length === 0) {
    return (
      <Card title="שליחת אתגר" icon={<Send />} tone="blue">
        <EmptyState icon={<Send />} title="צריך חבר כדי לשלוח אתגר" action={<AppLink to="/friends" className="text-sm font-semibold">להוספת חבר</AppLink>} />
      </Card>
    );
  }
  const submit = async () => {
    if (!problem || !friendId) return;
    setBusy(true);
    try {
      const id = await createChallenge(friendId, problem, kind, kind === 'race' ? RACE_LIMIT_S[chosen?.difficulty ?? 'medium'] : undefined);
      show({ title: 'האתגר נשלח' });
      navigate(`/friends/challenges/${id}`);
    } catch (e) {
      show({ title: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="שליחת אתגר" icon={<Send />} tone="blue" info="אתגר לחבר: כל אחד פותר לבד, ואחרי ששניכם סיימתם נפתחים הפתרונות זה לצד זה. מרוץ: אותה שאלה לשניכם ברגע אחד, עם שעון, ומי שעובר ראשון את כל הבדיקות מנצח." infoLabel="סוגי האתגרים" bodyClassName="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="החבר" value={friendId} onChange={setFriend} options={f.lists.friends.map((id) => ({ value: id, label: `ל${displayName(f.people.get(id))}` }))} className={control} />
        <SegmentedControl
          label="סוג האתגר"
          value={kind}
          onValueChange={(v) => setKind(v as 'send' | 'race')}
          items={[
            { value: 'send', label: 'אתגר לחבר' },
            { value: 'race', label: 'מרוץ' },
          ]}
        />
        {kind === 'race' && chosen && (
          <span className="inline-flex items-center gap-1.5 text-sm text-t2">
            <Timer className="size-4" aria-hidden="true" />
            הזמן במרוץ: {Math.round(RACE_LIMIT_S[chosen.difficulty] / 60)} דקות ({DIFFICULTY_LABEL[chosen.difficulty]})
          </span>
        )}
        <Button className="ms-auto" size="sm" disabled={!problem || !friendId} loading={busy} icon={<Send className="size-4" aria-hidden="true" />} onClick={() => void submit()}>
          שליחה
        </Button>
      </div>
      <ProblemPicker problems={problems} value={problem} onChange={setProblem} />
    </Card>
  );
}

/* ───────── lists (a phone has no rail, so the list sits in the page) ───────── */

function Lists({ f, problems, data }: { f: Friends; problems: ProblemInfo[]; data: { challenges: ChallengeRow[]; entries: EntryRow[] } }) {
  const [now] = useState(() => Date.now());
  const rows = data.challenges
    .filter((c) => c.kind !== 'weekly')
    .map((c) => {
      const entries = data.entries.filter((e) => e.challenge_id === c.id);
      const mine = entries.find((e) => e.user_id === f.me);
      const other = entries.find((e) => e.user_id !== f.me);
      return { c, entries, mine, other, out: outcome(c, entries, now) };
    });
  const waiting = rows.filter((r) => r.mine?.status === 'invited');
  const active = rows.filter((r) => r.mine?.status !== 'invited' && !r.out.decided);
  const done = rows.filter((r) => r.mine?.status !== 'invited' && r.out.decided);
  const Row = ({ r }: { r: (typeof rows)[number] }) => (
    <li>
      <AppLink to={`/friends/challenges/${r.c.id}`} className="block no-underline">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PersonLine person={f.people.get(r.other?.user_id ?? '')} />
            <Chip tone={r.c.kind === 'race' ? 'warn' : 'level'}>{KIND_HE[r.c.kind]}</Chip>
          </div>
          <span className="text-sm text-t1">{titleOf(problems, r.c.problem_id)}</span>
          {r.out.decided && <span className="text-sm font-semibold text-t2">{r.out.winner ? (r.out.winner === f.me ? 'ניצחת' : 'הוא ניצח') : 'ללא מנצח'}</span>}
        </Panel>
      </AppLink>
    </li>
  );
  if (rows.length === 0) return null;
  return (
    <>
      {waiting.length > 0 && (
        <Section id="waiting" title="מחכים לתשובה שלך">
          <ul className="m-0 grid list-none gap-2 p-0">{waiting.map((r) => <Row key={r.c.id} r={r} />)}</ul>
        </Section>
      )}
      {active.length > 0 && (
        <Section id="active" title="בעיצומם">
          <ul className="m-0 grid list-none gap-2 p-0">{active.map((r) => <Row key={r.c.id} r={r} />)}</ul>
        </Section>
      )}
      {done.length > 0 && (
        <Section id="done" title="הסתיימו">
          <ul className="m-0 grid list-none gap-2 p-0">{done.slice(0, 10).map((r) => <Row key={r.c.id} r={r} />)}</ul>
        </Section>
      )}
    </>
  );
}
