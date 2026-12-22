import { useOfflineReady } from '../offline/ready';
import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { BookOpen, Bug, Check, FileQuestion, Mic, Play, RefreshCw, SquareCode, Volume2 } from 'lucide-react';
import { useContinue } from '@/features/progress/ContinueCard';
import { useAuth } from '@/platform/auth/store';
import { AppLink, Button, PhoneNavBar, SegmentedControl, SkeletonBlock } from '@/ui';
import { PagePane } from '@/ui/Panel';
import { Actions } from './Actions';
import { buildRound, LENGTHS, lineText, summarize, toMinutes, type Game, type Kind, type Minutes } from './round';
import { loadRound, saveRound, unfinished } from './store';
import { usePools } from './usePools';

const ICON: Record<Kind, typeof Play> = { card: RefreshCw, choice: Play, term: BookOpen, bug: Bug, interview: Mic, exercise: SquareCode };

const GAMES: Array<{ game: Game; kind: Kind; icon: typeof Play; title: string; sub: string }> = [
  { game: 'quiz', kind: 'choice', icon: FileQuestion, title: 'שאלות מהירות', sub: 'בוחרים תשובה, בלי להקליד' },
  { game: 'bug', kind: 'bug', icon: Bug, title: 'איפה הבאג?', sub: 'מוצאים את השורה הבעייתית' },
  { game: 'term', kind: 'term', icon: BookOpen, title: 'מונח ופירוש', sub: 'מתאימים מילה להסבר' },
  { game: 'interview', kind: 'interview', icon: Mic, title: 'שאלת ראיון', sub: 'חושבים רגע, ואז תשובה לדוגמה' },
];

const minutesText = (n: number) => (n === 1 ? 'דקה' : `${n} דק׳`);
const tile = 'grid size-9 shrink-0 place-items-center rounded-sm border border-bd bg-s1 text-pri-ink [&_svg]:size-5';
const row = 'flex min-h-14 w-full items-center gap-3 border-0 bg-transparent px-3 py-1.5 text-start text-t1 no-underline disabled:opacity-50';

/** Choose how long, see what the round holds, or pick one game. */
export default function QuickPage() {
  const offline = useOfflineReady();
  const auth = useAuth();
  const owner = auth.status === 'authed' ? auth.userId : null;
  const [params, setParams] = useSearchParams();
  const minutes = toMinutes(params.get('min'));
  const navigate = useNavigate();
  const now = useMemo(() => new Date(), []);
  const pools = usePools(now, 0);
  const round = useMemo(() => (pools ? buildRound(pools, minutes) : null), [pools, minutes]);
  const saved = loadRound(owner);
  const resume = unfinished(saved) ? saved : null;
  // the lesson has the listen button
  const { target } = useContinue();

  const start = (game: Game | null) => {
    if (!pools) return;
    const items = game ? buildRound(pools, minutes, game) : round!;
    if (items.length === 0) return;
    saveRound({ owner, minutes, game, items, at: 0, results: [] });
    void navigate('/quick/play');
  };

  return (
    <PagePane contentClassName="lg:mx-auto lg:w-full lg:max-w-form">
      <PhoneNavBar title="כמה דקות" close heading />
      <h1 className="m-0 mb-3 hidden text-2xl font-bold lg:block">כמה דקות</h1>
      <div className="grid gap-3">
        <SegmentedControl
          label="אורך הסבב"
          value={String(minutes)}
          onValueChange={(v) => setParams({ min: v }, { replace: true })}
          items={LENGTHS.map((m: Minutes) => ({ value: String(m), label: `${m} דק׳` }))}
        />
        {resume && (
          <AppLink to="/quick/play" className="flex min-h-touch items-center justify-between gap-3 rounded-xl border border-pri bg-pri-s px-3 py-2 text-t1 no-underline">
            <b className="font-semibold">להמשיך את הסבב שהתחלתם</b>
            <span className="shrink-0 text-sm text-t2">
              {resume.at} מתוך {resume.items.length}
            </span>
          </AppLink>
        )}
        <section aria-label="הסבב שלכם" className="rounded-2xl border border-bd bg-map p-3">
          <h2 className="m-0 mb-1 text-md font-semibold">הסבב שלכם</h2>
          {!round ? (
            <SkeletonBlock lines={3} />
          ) : round.length === 0 ? (
            <p className="m-0 text-t2">עוד אין ממה להרכיב סבב. סיימו שיעור ראשון, והשאלות שלו יופיעו כאן.</p>
          ) : (
            <ul className="m-0 grid list-none gap-1 p-0">
              {summarize(round).map((l) => {
                const Icon = ICON[l.kind];
                return (
                  <li key={l.kind} className="flex min-h-touch items-center gap-3">
                    <span className={tile}>
                      <Icon aria-hidden="true" />
                    </span>
                    <span className="flex-1">{lineText(l)}</span>
                    <span className="text-sm text-t2">{minutesText(l.minutes)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <h2 className="m-0 text-md font-bold">או לבחור לבד</h2>
        <ul className="m-0 list-none divide-y divide-bd rounded-xl border border-bd bg-s1 p-0">
          {GAMES.map((g) => (
            <li key={g.game}>
              <button type="button" className={row} disabled={!pools || pools[g.kind].length === 0} onClick={() => start(g.game)}>
                <Row icon={g.icon} title={g.title} sub={pools && pools[g.kind].length === 0 ? 'ייפתח אחרי השיעור הראשון' : g.sub} />
              </button>
            </li>
          ))}
          {target && (
            <li>
              <AppLink to={`/lesson/${target.lessonId}`} className={row}>
                <Row icon={Volume2} title="להקשיב לשיעור" sub="השיעור הבא שלכם" />
              </AppLink>
            </li>
          )}
        </ul>
        <p className="m-0 flex items-center gap-2 text-sm text-t2">
          <Check aria-hidden="true" className="size-4 shrink-0 text-ok-ink" />
          {offline ? 'החומר לסבבים שמור בטלפון, אפשר גם בלי קליטה.' : 'הסבב נשמר במכשיר, ואפשר לעצור ולחזור אליו.'}
        </p>
      </div>
      <Actions>
        <Button className="flex-1" disabled={!round || round.length === 0} onClick={() => start(null)}>
          להתחיל, {minutes} דקות
        </Button>
      </Actions>
    </PagePane>
  );
}

function Row({ icon: Icon, title, sub }: { icon: typeof Play; title: string; sub: string }) {
  return (
    <>
      <span className={tile}>
        <Icon aria-hidden="true" />
      </span>
      <span className="grid min-w-0 flex-1 leading-snug">
        <strong className="font-semibold">{title}</strong>
        <span className="text-sm text-t2">{sub}</span>
      </span>
    </>
  );
}
