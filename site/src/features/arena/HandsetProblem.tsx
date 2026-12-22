import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { BookOpen, Check, Eye, Lightbulb, Mic, Play, RotateCcw, X } from 'lucide-react';
import { AppLink, Badge, BarButton, Button, Chip, IconForward, IsoNode, PhoneActionBar, PhoneNavBar, ResultPanel, SegmentedControl, Sheet } from '@/ui';
import { cn } from '@/ui/cn';
import { useIndex } from '@/features/progress/hooks';
import type { CheckOutcome } from '@/engines';
import { HandsetEditor } from './HandsetEditor';
import { HandsetList, HandsetRow } from './HandsetRow';
import { DifficultyPill } from './ProblemRow';
import { RichText } from './RichText';
import { INTERVIEW_MINUTES, LANG_LABEL, type ArenaProblem } from './problem';
import type { ProblemRecord } from './progress';
import type { RunOutput } from './useSqlRunner';

type Pane = 'question' | 'code' | 'result';

/** a wide result keeps its first column in place while the rest scrolls sideways */
const RESULT = 'rounded-lg border border-bd [&_td:first-child]:sticky [&_td:first-child]:start-0 [&_td:first-child]:bg-s1 [&_th:first-child]:sticky [&_th:first-child]:start-0 [&_th:first-child]:bg-s1';

export interface HandsetProblemProps {
  problem: ArenaProblem;
  search: string;
  prev?: ArenaProblem | undefined;
  next?: ArenaProblem | undefined;
  record: ProblemRecord | undefined;
  topicLabel: (t: string) => string;
  /** what comes under the task: the tables, or how the simulator works */
  material: ReactNode;
  /** the simulator of a Git, terminal or cloud problem, which has its own check button; null for SQL and Python */
  simulator: ReactNode;
  code: string;
  onCode: (v: string) => void;
  editorRef: RefObject<HTMLTextAreaElement | null>;
  lastRun: RunOutput | null;
  outcome: CheckOutcome | null;
  running: boolean;
  ready: boolean;
  loadingLine: ReactNode;
  onRunOnly: () => void;
  onSubmit: () => void;
  onReset: () => void;
  hintsLabel: string;
  hints: ReactNode;
  /** `close` is called when the learner copies the solution into the editor */
  solution: (close: () => void) => ReactNode;
  clock: ReactNode;
  interview: ReactNode;
  offerInterview: (() => void) | null;
  banner: ReactNode;
  discussion: ReactNode;
}

/** An exercise on a phone (ADR 0038): the task, the code and the result are three screens, and the action sits at the thumb. */
export function HandsetProblem(p: HandsetProblemProps) {
  const { problem } = p;
  const [pane, setPane] = useState<Pane>('question');
  const [sheet, setSheet] = useState<'hints' | 'solution' | null>(null);
  const head = useRef<HTMLDivElement>(null);
  const index = useIndex();
  const simulated = p.simulator !== null;
  const lessonTitle = (id: string) => (index.status === 'ready' ? (index.data.lessons.find((l) => l.id === id)?.title_he ?? id) : id);
  const submit = () => {
    setPane('result');
    p.onSubmit();
  };
  const copied = () => {
    setSheet(null);
    setPane('code');
  };
  const nextTo = p.next ? `/arena/${p.next.id}${p.search}` : null;
  const solved = Boolean(p.record?.passed);
  const big = 'grid h-touch min-w-0 flex-1 place-items-center rounded-md bg-pri px-3 text-md font-semibold text-on-pri no-underline';

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 pb-4">
      <PhoneNavBar
        title={
          <span className="[direction:ltr]">
            {LANG_LABEL[problem.lang]} · {String(problem.number).padStart(3, '0')}
          </span>
        }
        to={`/arena${p.search}`}
        backLabel="כל השאלות"
        end={
          p.next && (
            <BarButton label={`שאלה ${p.next.number}`} to={`/arena/${p.next.id}${p.search}`}>
              <IconForward />
            </BarButton>
          )
        }
        below={
          <div ref={head} className="px-2 pb-1">
            <SegmentedControl
              label="חלקי התרגיל"
              value={pane}
              onValueChange={(v) => setPane(v as Pane)}
              className="w-full"
              items={[{ value: 'question', label: 'שאלה' }, { value: 'code', label: 'קוד' }, ...(simulated ? [] : [{ value: 'result', label: 'תוצאה' }])]}
            />
          </div>
        }
      />

      {/* the panes stay mounted: a simulator keeps its terminal and its verdict while the learner reads the task again */}
      <section aria-label="השאלה" hidden={pane !== 'question'} className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {p.interview}
        {p.banner}
        <div className="flex items-start gap-3">
          <h1 className="m-0 min-w-0 flex-1 text-xl leading-snug font-semibold">
            <IsoNode>{problem.title}</IsoNode>
          </h1>
          <DifficultyPill difficulty={problem.difficulty} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {problem.topics.map((t) => (
            <Chip key={t}>{p.topicLabel(t)}</Chip>
          ))}
          {problem.interview && <Badge tone="vio">שאלת ראיון</Badge>}
          {solved && (
            <Chip tone="ok" dot>
              {p.record?.assisted ? 'נפתר עם עזרה' : 'נפתר'}
            </Chip>
          )}
          <span className="ms-auto">{p.clock}</span>
        </div>
        <RichText text={problem.prompt} className="text-base leading-relaxed" />
        {p.material}
        <HandsetList>
          {problem.lessons.map((l) => (
            <HandsetRow key={l} icon={<BookOpen />} title="השיעור שמסביר את זה" sub={<IsoNode>{lessonTitle(l)}</IsoNode>} to={`/lesson/${l}`} />
          ))}
          {p.offerInterview && <HandsetRow icon={<Mic />} title="מצב ראיון" sub={`${INTERVIEW_MINUTES[problem.difficulty]} דקות, בלי רמזים ובלי פתרון`} onClick={p.offerInterview} />}
          <HandsetRow icon={<Eye />} title="פתרון לדוגמה והסבר" onClick={() => setSheet('solution')} />
          {p.prev && <HandsetRow title="לתרגיל הקודם" sub={<IsoNode>{p.prev.title}</IsoNode>} to={`/arena/${p.prev.id}${p.search}`} />}
        </HandsetList>
        {p.discussion}
      </section>

      {simulated && (
        <div hidden={pane !== 'code'} className="min-w-0 [&_input]:scroll-mb-32 [&_textarea]:scroll-mb-32">
          {p.interview}
          {p.simulator}
        </div>
      )}

      {!simulated && pane === 'code' && (
        <HandsetEditor
          head={head}
          value={p.code}
          onChange={p.onCode}
          onRun={p.onRunOnly}
          editorRef={p.editorRef}
          language={problem.lang === 'python' ? 'python' : 'sql'}
          top={
            <>
              {p.interview}
              {p.loadingLine}
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setPane('question')} className="h-touch min-w-0 flex-1 truncate border-0 bg-transparent p-0 text-start text-sm text-t2">
                  <IsoNode>{problem.title}</IsoNode>
                </button>
                <button type="button" aria-label="אפס" onClick={p.onReset} className="grid size-touch shrink-0 place-items-center rounded-md border-0 bg-transparent text-t2">
                  <RotateCcw aria-hidden="true" className="size-4.5" />
                </button>
                <button
                  type="button"
                  aria-label="הרצה בלי בדיקה"
                  disabled={!p.ready}
                  onClick={() => {
                    setPane('result');
                    p.onRunOnly();
                  }}
                  className="grid size-touch shrink-0 place-items-center rounded-md border-0 bg-transparent text-t2 disabled:opacity-40"
                >
                  <Play aria-hidden="true" className="size-4.5" />
                </button>
              </div>
            </>
          }
        />
      )}

      {!simulated && pane === 'result' && (
        <section aria-label="התוצאה" className="grid grid-cols-[minmax(0,1fr)] gap-3">
          {p.interview}
          {p.loadingLine}
          {p.outcome && (
            <div role="status" className={cn('flex items-center gap-3 rounded-xl border p-3', p.outcome.ok ? 'border-ok bg-ok-s' : 'border-bad bg-bad-s')}>
              {p.outcome.ok ? <Check aria-hidden="true" className="size-6 shrink-0 text-ok-ink" /> : <X aria-hidden="true" className="size-6 shrink-0 text-bad-ink" />}
              <span className="grid min-w-0">
                <b className="text-md">
                  <IsoNode>{p.outcome.message_he}</IsoNode>
                </b>
                {p.outcome.ok && p.record?.attempts === 1 && <span className="text-sm text-t2">פתרתם בניסיון הראשון</span>}
              </span>
            </div>
          )}
          {p.running || p.lastRun ? (
            <ResultPanel
              className={RESULT}
              loading={p.running}
              {...(p.lastRun
                ? {
                    columns: p.lastRun.columns,
                    rows: p.lastRun.rows,
                    totalRows: p.lastRun.rowCount,
                    ...(p.lastRun.error_he ? { errorHe: p.lastRun.error_he } : {}),
                    ...(p.lastRun.error_raw ? { raw: p.lastRun.error_raw } : {}),
                  }
                : {})}
            />
          ) : (
            <p className="m-0 text-sm text-t2">עוד לא הרצתם. כתבו פתרון ולחצו "הרצה ובדיקה".</p>
          )}
          {p.lastRun?.stdout && (
            <pre dir="ltr" aria-label="פלט ההדפסות" tabIndex={0} className="m-0 max-h-48 overflow-auto rounded-lg bg-code-bg p-3 text-sm whitespace-pre-wrap text-code-t">
              {p.lastRun.stdout}
            </pre>
          )}
          <HandsetList>
            <HandsetRow icon={<Eye />} title="פתרון לדוגמה והסבר" onClick={() => setSheet('solution')} />
          </HandsetList>
        </section>
      )}

      <PhoneActionBar>
        <span data-handset-bar className="contents">
          {pane !== 'result' && (
            <Button variant="secondary" className="h-touch shrink-0" onClick={() => setSheet('hints')} icon={<Lightbulb className="size-4" aria-hidden="true" />}>
              {p.hintsLabel}
            </Button>
          )}
          {pane === 'question' && (
            <Button className="h-touch min-w-0 flex-1" onClick={() => setPane('code')}>
              לכתוב פתרון
            </Button>
          )}
          {pane === 'code' && !simulated && (
            <Button className="h-touch min-w-0 flex-1" onClick={submit} loading={p.running} disabled={!p.ready} icon={<Play className="size-4" aria-hidden="true" />}>
              הרצה ובדיקה
            </Button>
          )}
          {pane === 'result' &&
            (solved && nextTo && p.next ? (
              <AppLink to={nextTo} className={big}>
                <span className="max-w-full truncate">
                  לתרגיל הבא: <IsoNode>{p.next.title}</IsoNode>
                </span>
              </AppLink>
            ) : (
              <Button className="h-touch min-w-0 flex-1" onClick={() => setPane('code')}>
                חזרה לקוד
              </Button>
            ))}
        </span>
      </PhoneActionBar>

      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)} title={sheet === 'solution' ? 'פתרון' : 'רמזים'} detents={['half', 'full']}>
        {sheet === 'solution' ? p.solution(copied) : p.hints}
      </Sheet>
    </div>
  );
}
