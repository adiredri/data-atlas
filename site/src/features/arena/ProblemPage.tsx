import { useBarTitle } from '@/app/barTitle';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLocation } from 'react-router';
import { CheckCheck, Database, Lightbulb, Play, RotateCcw, Timer, TriangleAlert } from 'lucide-react';
import {
  AppLink,
  Badge,
  Button,
  Callout,
  Chip,
  CodePanel,
  BarButton,
  EmptyState,
  IconBack,
  IconForward,
  IsoNode,
  ProgressBar,
  ResultPanel,
  SegmentedControl,
  Page,
  PhoneNavBar,
  cn,
  Sheet,
  SkeletonBlock,
  TabPanel,
  Tabs,
  useDevice,
  usePhone,
} from '@/ui';
import { Panel } from '@/ui/Panel';
import { Splitter, useStoredSize } from '@/ui/Splitter';
import type { Params } from '@/app/router';
import { useIndex } from '@/features/progress/hooks';
import { loadArenaProblems, loadProblemDataset, loadTermNames, peekArenaProblems } from './content';
import { pythonProgressLabel } from './pythonHost';
import { usePythonRunner } from './usePythonRunner';
import { useAsync } from './useAsync';
import { progressLabel } from './engineHost';
import { INTERVIEW_MINUTES, LANG_LABEL, type ArenaProblem } from './problem';
import { DifficultyPill } from './ProblemRow';
import { HintsPanel, InterviewBar, InterviewIntro, InterviewSummary, SolutionPanel, SolvedBanner, useCountdown, type InterviewResult } from './panels';
import { loadDraft, recordAttempt, recordHint, recordInterview, saveDraft, useProgress } from './progress';
import { RichText } from './RichText';
import { emitSubmit } from '@/features/social/challenge';
import { ProblemBanner, ProblemBoxes, ProblemDiscussion } from '@/features/social/ProblemSocial';
import { ArenaWindow } from './ArenaWindow';
import { isDesignId } from './design';
import { DesignProblem } from './DesignProblem';
import { HandsetProblem } from './HandsetProblem';
import { HandsetSchema } from './HandsetSchema';
import { SchemaPanel } from './SchemaPanel';
import { SqlEditor } from './SqlEditor';
import { GitPractice } from '@/features/git/GitPractice';
import { useSqlRunner, verdict, type RunOutput } from './useSqlRunner';
import type { CheckOutcome } from '@/engines';

const CloudPractice = lazy(() => import('@/features/cloud/CloudPractice').then((m) => ({ default: m.CloudPractice })));
const TerminalPractice = lazy(() => import('@/features/terminal/TerminalPractice'));

/** the statement pane's share of the page, in percent: where it starts, and how far a drag may take it */
const STMT_DEFAULT = 40;
const STMT_MIN = 24;
const STMT_MAX = 66;
/** the editor's height in rem when someone drags it */
const EDITOR_MIN = 3;
const EDITOR_MAX = 60;
/** what the editor measures before anyone drags it (the `--spacing-editor` floor), for the splitter's accessible value */
const EDITOR_DEFAULT = 15;

const roundBtn = 'motion-spring hover-lift grid size-9 place-items-center rounded-full bg-fill text-t1 no-underline shadow-1 lg:size-ctl';

export default function ProblemPage({ params }: { params: Params }) {
  const device = useDevice();
  const id = params.id ?? '';
  const body = isDesignId(id) ? <DesignProblem key={id} id={id} /> : <ProblemLoader params={params} embedded={device !== 'phone'} />;
  // from 1024px an exercise opens inside the arena window (round 4, W3): the filters and the list stay in the side menu
  if (device === 'phone') return body;
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <ArenaWindow current={params.id ?? ''} bare>
        {body}
      </ArenaWindow>
    </Page>
  );
}

/** a modest timer: the time since the exercise opened. It writes to its own text node, so a tick does not re-render the editor. */
function ElapsedChip() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const t0 = Date.now();
    const draw = () => {
      const sec = Math.floor((Date.now() - t0) / 1000);
      if (ref.current) ref.current.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    };
    draw();
    const id = setInterval(draw, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span title="הזמן מאז שפתחתם את התרגיל" className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-fill px-2 py-0.5 text-sm text-t2">
      <Timer aria-hidden="true" className="size-3.5" />
      <span ref={ref} className="tabular-nums [direction:ltr]" />
    </span>
  );
}

function ProblemLoader({ params, embedded }: { params: Params; embedded: boolean }) {
  const id = params.id ?? '';
  const [tick, setTick] = useState(0);
  const data = useAsync(`${id}:${tick}`, loadArenaProblems, peekArenaProblems);
  const retry = () => setTick((n) => n + 1);

  // the problem's id goes to the top bar (round 9: "זירה › sql-007"); its name is the heading of the question column
  useBarTitle(data.status === 'ready' && data.value.some((p) => p.id === id) ? id : undefined);
  if (data.status === 'loading') return <SkeletonBlock lines={5} className="py-6" onRetry={retry} />;
  if (data.status === 'failed') return <EmptyState icon={<TriangleAlert />} title="לא הצלחנו לטעון את השאלה" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={retry}>נסה שוב</Button>} />;
  const problem = data.value.find((p) => p.id === id);
  if (!problem)
    return (
      <EmptyState
        icon={<TriangleAlert />}
        title="השאלה לא נמצאה"
        hint="ייתכן שהקישור ישן. חזרו לרשימת השאלות."
        action={
          <AppLink to="/arena" className="no-underline">
            <Button tabIndex={-1}>לזירה</Button>
          </AppLink>
        }
      />
    );
  return <ProblemView key={problem.id} problem={problem} list={data.value} embedded={embedded} />;
}

function ProblemView({ problem, list, embedded = false }: { problem: ArenaProblem; list: ArenaProblem[]; embedded?: boolean }) {
  const device = useDevice();
  const handset = usePhone();
  const { search } = useLocation();
  const records = useProgress();
  const index = useIndex();
  const lessonTitle = (id: string) => (index.status === 'ready' ? (index.data.lessons.find((l) => l.id === id)?.title_he ?? id) : id);
  const rec = records[problem.id];
  const meta = useMemo(
    () => ({
      difficulty: problem.difficulty,
      ...(problem.topics[0] ? { topic: problem.topics[0] } : {}),
    }),
    [problem],
  );

  const getDataset = useCallback(() => loadProblemDataset(problem), [problem]);
  const isPy = problem.lang === 'python';
  const isCloud = problem.lang === 'cloud';
  // git and cloud problems run on their own simulator instead of the SQL or Python runner
  const isGit = problem.lang === 'git' || isCloud;
  const sqlEngine = problem.engine === 'spark' ? 'sqlite' : problem.engine;
  const sqlRunner = useSqlRunner(sqlEngine, problem.id, getDataset, problem.lang === 'sql');
  const pyRunner = usePythonRunner(problem, isPy);
  const runner = isPy ? pyRunner : sqlRunner;

  const [code, setCode] = useState(() => loadDraft(problem.id) ?? problem.starter);
  const [lastRun, setLastRun] = useState<RunOutput | null>(null);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [tab, setTab] = useState('question');
  // phone: the help sheet (hints and solution) and whether the editor has focus (the statement folds away while typing)
  const [gitView, setGitView] = useState<'question' | 'code'>('question');
  const [helpOpen, setHelpOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  // Unfold the statement a moment after blur: a tap on a button blurs the editor first, and a layout shift
  // before the click lands would make the tap miss.
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onEditorFocus = useCallback((on: boolean) => {
    clearTimeout(blurTimer.current);
    if (on) setEditing(true);
    else blurTimer.current = setTimeout(() => setEditing(false), 400);
  }, []);
  useEffect(() => () => clearTimeout(blurTimer.current), []);
  const [hintsOpen, setHintsOpen] = useState(rec?.hints ?? 0);
  const [revealed, setRevealed] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const editor = useRef<HTMLTextAreaElement | null>(null);
  // desktop: the statement's share of the page (%) and the editor's height (rem) are the user's to drag, and are remembered
  const splitBox = useRef<HTMLDivElement | null>(null);
  const editorBody = useRef<HTMLDivElement | null>(null);
  const [stmtPct, setStmtPct] = useStoredSize('atlas.arena.split.statement', STMT_MIN, STMT_MAX);
  const [editorRem, setEditorRem] = useStoredSize('atlas.arena.split.editor', EDITOR_MIN, EDITOR_MAX);
  const openedAt = useRef<number | null>(null);

  // interview mode
  const total = INTERVIEW_MINUTES[problem.difficulty] * 60;
  const [mode, setMode] = useState<'off' | 'running' | 'done'>('off');
  const [result, setResult] = useState<InterviewResult | null>(null);
  const [interviewStart, setInterviewStart] = useState<number | null>(null);
  const interviewing = mode === 'running';
  const elapsed = () => Date.now() - (openedAt.current ?? Date.now());

  useEffect(() => {
    openedAt.current = Date.now();
    void loadTermNames().then(setNames);
  }, []);
  useEffect(() => saveDraft(problem.id, code, problem.starter), [problem.id, problem.starter, code]);

  const solved = Boolean(rec?.passed);
  const sameLang = useMemo(() => list.filter((p) => p.lang === problem.lang), [list, problem.lang]);
  const idx = sameLang.findIndex((p) => p.id === problem.id);
  const prev = idx > 0 ? sameLang[idx - 1] : undefined;
  const next = idx >= 0 ? sameLang[idx + 1] : undefined;

  const finishInterview = useCallback(
    (reason: InterviewResult['reason'], passed: boolean) => {
      const ms = Date.now() - (interviewStart ?? Date.now());
      setMode('done');
      setInterviewStart(null);
      setResult({ passed, ms, reason });
      recordInterview(problem.id, passed, ms);
    },
    [problem.id, interviewStart],
  );
  const left = useCountdown(total, interviewing ? interviewStart : null, () => finishInterview('time', false));

  // a run asked for while the engine is still loading waits for it (the runners queue it), so the click is never lost
  const run = useCallback(async () => {
    if (runner.phase === 'failed') return null;
    const r = await runner.run(code);
    setLastRun(r);
    setOutcome(null);
    return r;
  }, [runner, code]);

  const submit = useCallback(async () => {
    if (runner.phase !== 'ready') return;
    const r = await runner.run(code);
    setLastRun(r);
    const o = verdict(problem.check, r, problem.lang === 'python' ? 'python' : 'sql');
    setOutcome(o);
    if (!r.error_he) {
      recordAttempt(problem.id, meta, o.ok, elapsed(), revealed);
      if (problem.lang === 'sql' || problem.lang === 'python')
        emitSubmit({
          id: problem.id,
          passed: o.ok,
          code,
          lang: problem.lang,
          ms: elapsed(),
        });
      if (o.ok && interviewing) finishInterview('solved', true);
    }
  }, [runner, code, problem, meta, revealed, interviewing, finishInterview]);

  const submitGit = useCallback(
    (passed: boolean) => {
      recordAttempt(problem.id, meta, passed, elapsed(), revealed);
      if (passed && interviewing) finishInterview('solved', true);
    },
    [problem.id, meta, revealed, interviewing, finishInterview],
  );

  const reset = useCallback(() => {
    setCode(problem.starter);
    setLastRun(null);
    setOutcome(null);
    void runner.reset();
  }, [problem.starter, runner]);

  const startInterview = () => {
    setMode('running');
    setResult(null);
    setTab('question');
    setInterviewStart(Date.now());
  };

  const locked = interviewing;
  const topicLabel = (t: string) => names[t] ?? t.replace(/-/g, ' ');

  // One card for the problem: its title in the middle, the chips under it, and the offer to take it as an interview under
  // those (round 2: the title card and the interview card used to be two boxes with a button squeezed to the side).
  const showIntro = mode === 'off' && !solved;
  const header = (
    <header className="grid justify-items-center gap-3 rounded-xl border border-bd bg-s1 p-4 text-center shadow-1 lg:p-5">
      <h1 className="text-balance text-xl font-semibold leading-snug lg:text-2xl">
        <IsoNode>{problem.title}</IsoNode>
      </h1>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <DifficultyPill difficulty={problem.difficulty} />
        {problem.topics.map((t) => (
          <Chip key={t}>{topicLabel(t)}</Chip>
        ))}
        {problem.interview && <Badge tone="vio">שאלת ראיון</Badge>}
        {solved && (
          <Chip tone="ok" dot>
            {rec?.assisted ? 'נפתר עם עזרה' : 'נפתר'}
          </Chip>
        )}
      </div>
      {showIntro && (
        <div className="w-full">
          <InterviewIntro embedded minutes={INTERVIEW_MINUTES[problem.difficulty]} onStart={startInterview} />
        </div>
      )}
    </header>
  );

  const material = (
    <>
      {isCloud ? (
        <Callout kind="tip" title="איך זה עובד">
          זו הדמיה בדפדפן, בלי חשבון ובלי עלות. עורכים את הקבצים, והטבלה והממצאים מתחת לעורך מתעדכנים תוך כדי. כשזה נראה נכון לוחצים "בדוק תשובה": הבדיקה בוחנת את הקבצים הסופיים, לא את הדרך שבה הגעתם אליהם.
        </Callout>
      ) : problem.raw.terminal_checks ? (
        <Callout kind="tip" title="איך זה עובד">
          זה מסוף מדומה בדפדפן, על תיקיית פרויקט לדוגמה. מקלידים פקודות שורת פקודה, ואז לוחצים "בדוק תשובה". הבדיקה בוחנת את הקבצים והפלט שהתקבלו, לא את הפקודות שכתבתם, אז כל דרך נכונה מתקבלת.
          אפשר לטעות ולהתחיל מחדש בלי נזק.
        </Callout>
      ) : isGit ? (
        <Callout kind="tip" title="איך זה עובד">
          מתחילים מריפו במצב שמתואר בשאלה. מקלידים פקודות Git בטרמינל (אפשר גם <code>echo "טקסט" &gt; קובץ</code> כדי לערוך קבצים), ואז לוחצים "בדוק תשובה". הבדיקה בוחנת את הריפו שיצא, לא את הפקודות
          שכתבתם, אז כל דרך נכונה מתקבלת. אפשר לטעות ולהתחיל מחדש בלי נזק.
        </Callout>
      ) : isPy ? (
        <>
          {problem.pythonPrelude && (
            <Panel title="הנתונים" icon={<Database />} bodyClassName="grid gap-2">
              <p className="text-sm text-t2">הקוד הזה רץ לפני הקוד שלכם, והמשתנים שבו כבר מוגדרים:</p>
              <CodePanel filename="data.py" value={problem.pythonPrelude} lang="python" readOnly />
            </Panel>
          )}
          {problem.pythonEpilogue && (
            <Panel title="איך הקוד שלכם נבדק" icon={<CheckCheck />} bodyClassName="grid gap-2">
              <p className="text-sm text-t2">אחרי הקוד שלכם ירוץ הקוד הזה, והוא קורא למה שהגדרתם:</p>
              <CodePanel filename="check.py" value={problem.pythonEpilogue} lang="python" readOnly />
            </Panel>
          )}
          <Callout kind="tip" title="איך בודקים">
            התשובה שלכם צריכה להישמר במשתנה בשם <code>result</code>. אפשר להדפיס עם print כדי לבדוק את עצמכם, אבל רק <code>result</code> נבדק.
          </Callout>
        </>
      ) : (
        handset ? (
          <HandsetSchema dataset={runner.dataset} />
        ) : (
          <Panel title="הטבלאות" icon={<Database />}>
            <SchemaPanel dataset={runner.dataset} />
          </Panel>
        )
      )}
      {!handset && problem.lessons.length > 0 && (
        <p className="text-sm text-t2">
          רוצים להבין לפני שמנסים? השיעורים הקשורים:{' '}
          {problem.lessons.map((l, i) => (
            <span key={l}>
              {i > 0 && ', '}
              <AppLink to={`/lesson/${l}`}>
                <IsoNode>{lessonTitle(l)}</IsoNode>
              </AppLink>
            </span>
          ))}
        </p>
      )}
    </>
  );
  const questionBody = (
    <>
      <RichText text={problem.prompt} className="text-base leading-relaxed @ultra:text-md" />
      {material}
    </>
  );

  const hintsPanel = (
    <HintsPanel
      hints={problem.hints}
      opened={hintsOpen}
      locked={locked}
      onOpen={(n) => {
        setHintsOpen(n);
        recordHint(problem.id, meta, n);
      }}
    />
  );

  const solutionPanel = (
    <SolutionPanel
      lang={problem.lang}
      solution={problem.solution}
      explanation={problem.explanation}
      interviewerChecks={problem.interviewerChecks}
      sparkNote={problem.sparkNote}
      canCopy={!isGit}
      revealed={revealed}
      solved={solved}
      locked={locked}
      onReveal={() => setRevealed(true)}
      onCopy={(c) => {
        setCode(c);
        setHelpOpen(false);
      }}
    />
  );

  const statement = (
    <Tabs
      label="חלקי השאלה"
      value={tab}
      onValueChange={setTab}
      items={[
        { value: 'question', label: 'השאלה' },
        {
          value: 'hints',
          label: hintsOpen > 0 ? `רמזים (${hintsOpen}/${problem.hints.length})` : 'רמזים',
        },
        { value: 'solution', label: 'פתרון' },
      ]}
    >
      <TabPanel value="question" className="grid grid-cols-[minmax(0,1fr)] gap-4 pt-4">
        {questionBody}
      </TabPanel>
      <TabPanel value="hints" className="pt-4">
        {hintsPanel}
      </TabPanel>
      <TabPanel value="solution" className="pt-4">
        {solutionPanel}
      </TabPanel>
    </Tabs>
  );

  const loadingLine = isGit ? null : runner.phase === 'loading' ? (
    <div role="status" className="grid gap-1.5 rounded-md border border-bd bg-s2 p-2.5 text-sm text-t2">
      <span>{isPy ? pythonProgressLabel(runner.progress) : progressLabel(sqlEngine, runner.progress)}</span>
      {runner.progress?.phase === 'download' && runner.progress.total ? <ProgressBar value={Math.round(((runner.progress.loaded ?? 0) / runner.progress.total) * 100)} label="הורדת המנוע" /> : null}
    </div>
  ) : runner.phase === 'failed' ? (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-bad bg-bad-s p-2.5 text-sm text-bad-ink">
      <span className="min-w-0 [overflow-wrap:anywhere]" title={runner.error ?? undefined}>
        {isPy ? 'המנוע של Python לא נטען.' : 'המנוע או הטבלאות לא נטענו.'} בדוק את החיבור לאינטרנט ונסה שוב.
      </span>
      <Button size="sm" variant="secondary" onClick={runner.retry}>
        נסה שוב
      </Button>
    </div>
  ) : null;

  // the draggable splitters are for a desktop page; the phone keeps its stacked layout
  const resizable = device !== 'phone' && !isGit;
  const rootPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const editorSection = isCloud ? (
    <Suspense fallback={<SkeletonBlock lines={6} />}>
      <CloudPractice key={problem.id} problem={problem} code={code} onCode={setCode} onSubmitted={submitGit} />
    </Suspense>
  ) : problem.raw.terminal_checks ? (
    <Suspense fallback={<SkeletonBlock lines={8} />}>
      <TerminalPractice key={problem.id} problem={problem} code={code} onCode={setCode} onSubmitted={submitGit} />
    </Suspense>
  ) : isGit ? (
    <GitPractice key={problem.id} problem={problem} code={code} onCode={setCode} onSubmitted={submitGit} />
  ) : (
    <section aria-label="עורך ותוצאה" className={cn('flex min-w-0 flex-col gap-3', embedded ? '@q-sm:min-h-0 @q-sm:flex-1' : '@pane:sticky @pane:top-sticky @pane:h-pane-h')}>
      {loadingLine}
      <SqlEditor
        filename={isPy ? 'solution.py' : 'query.sql'}
        language={isPy ? 'python' : 'sql'}
        value={code}
        onChange={setCode}
        onRun={() => void run()}
        running={runner.running}
        editorRef={editor}
        symbols={device === 'phone'}
        onFocusChange={onEditorFocus}
        bodyRef={editorBody}
        bodyHeight={resizable ? editorRem : null}
        {...(resizable && editorRem === null
          ? {
              bodyClassName: embedded ? '@q-sm:min-h-24 @q-sm:grow-[3] @q-sm:basis-0' : '@pane:min-h-editor',
            }
          : {})}
        className={cn('flex flex-col', embedded ? '@q-sm:min-h-0 @q-sm:flex-1' : '@pane:min-h-0 @pane:flex-1')}
      >
        {resizable && (
          <Splitter
            orientation="rows"
            label="שינוי גובה העורך והתוצאה"
            min={EDITOR_MIN}
            max={EDITOR_MAX}
            value={editorRem ?? EDITOR_DEFAULT}
            getBase={() => (editorBody.current ? editorBody.current.getBoundingClientRect().height / rootPx() : EDITOR_MIN * 2)}
            onChange={setEditorRem}
            onReset={() => setEditorRem(null)}
            className="bg-code-bg"
          />
        )}
        <div className={cn('bg-s1', embedded ? (lastRun || runner.running ? '@q-sm:min-h-0 @q-sm:flex-[2] @q-sm:overflow-auto scroll-start' : '@q-sm:flex-none') : '@pane:min-h-0 @pane:flex-1 @pane:overflow-auto')}>
          <ResultPanel
            {...(lastRun
              ? {
                  columns: lastRun.columns,
                  rows: lastRun.rows,
                  totalRows: lastRun.rowCount,
                  ...(lastRun.error_he ? { errorHe: lastRun.error_he } : {}),
                  ...(lastRun.error_raw ? { raw: lastRun.error_raw } : {}),
                }
              : {})}
            {...(outcome ? { check: { ok: outcome.ok, messageHe: outcome.message_he } } : {})}
            loading={runner.running}
          />
          {lastRun?.stdout && (
            <pre dir="ltr" aria-label="פלט ההדפסות" className="m-0 max-h-48 overflow-auto whitespace-pre-wrap border-t border-code-line bg-code-bg p-3 text-sm text-code-t" tabIndex={0}>
              {lastRun.stdout}
            </pre>
          )}
          {!lastRun && !runner.running && (
            <p className="border-t border-code-line bg-s1 p-3 text-sm text-t2" dir="rtl">
              {isPy ? 'כתבו קוד והריצו (Ctrl+Enter), ואז לחצו "בדוק תשובה".' : 'כתבו שאילתה והריצו (Ctrl+Enter), ואז לחצו "בדוק תשובה".'}
            </p>
          )}
        </div>
      </SqlEditor>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-bd bg-s1 px-3 py-2 shadow-1 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none">
        <Button className="max-sm:flex-1" onClick={() => void submit()} loading={runner.running} disabled={runner.phase !== 'ready'} icon={<CheckCheck className="size-4" aria-hidden="true" />}>
          בדוק תשובה
        </Button>
        <Button className="max-sm:flex-1" variant="secondary" onClick={reset} icon={<RotateCcw className="size-4" aria-hidden="true" />}>
          אפס
        </Button>
        <span className="ms-auto text-sm whitespace-nowrap text-t2 max-sm:hidden">Ctrl+Enter להרצה</span>
      </div>
    </section>
  );

  if (handset) {
    const simulated = isGit || Boolean(problem.raw.terminal_checks);
    return (
      <HandsetProblem
        problem={problem}
        search={search}
        prev={prev}
        next={next}
        record={rec}
        topicLabel={topicLabel}
        material={material}
        simulator={simulated ? editorSection : null}
        code={code}
        onCode={setCode}
        editorRef={editor}
        lastRun={lastRun}
        outcome={outcome}
        running={runner.running}
        ready={runner.phase === 'ready'}
        loadingLine={loadingLine}
        onRunOnly={() => void run()}
        onSubmit={() => void submit()}
        onReset={reset}
        hintsLabel={hintsOpen > 0 ? `רמז (${hintsOpen}/${problem.hints.length})` : 'רמז'}
        hints={hintsPanel}
        solution={(close) => (
          <SolutionPanel
            lang={problem.lang}
            solution={problem.solution}
            explanation={problem.explanation}
            interviewerChecks={problem.interviewerChecks}
            sparkNote={problem.sparkNote}
            canCopy={!simulated}
            revealed={revealed}
            solved={solved}
            locked={locked}
            onReveal={() => setRevealed(true)}
            onCopy={(c) => {
              setCode(c);
              close();
            }}
          />
        )}
        clock={interviewing ? null : <ElapsedChip />}
        interview={
          interviewing ? (
            <InterviewBar left={left} total={total} onGiveUp={() => finishInterview('gave_up', false)} />
          ) : mode === 'done' && result ? (
            <InterviewSummary result={result} minutes={INTERVIEW_MINUTES[problem.difficulty]} onClose={() => setMode('off')} />
          ) : null
        }
        offerInterview={showIntro ? startInterview : null}
        banner={<ProblemBanner problemId={problem.id} />}
        discussion={<ProblemDiscussion problemId={problem.id} />}
      />
    );
  }

  if (embedded) {
    // the exercise inside the arena window (round 8, T3): the question column on the start side (title, tags, tabs, tables, the
    // interview offer pinned to its foot) and the editor column on the other (the editor takes the height, then the check bar and
    // the discussion and challenge boxes). Each column scrolls on its own, like a code site.
    const crumb = `${LANG_LABEL[problem.lang]} · ${String(problem.number).padStart(3, '0')}`;
    return (
      <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-bd bg-s1 shadow-1 scroll-start lg:h-full lg:overflow-y-auto">
        <div className="cq flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-3 lg:h-full">
          {interviewing && <InterviewBar left={left} total={total} onGiveUp={() => finishInterview('gave_up', false)} />}
          <div ref={splitBox} style={{ '--stmt': `${stmtPct ?? STMT_DEFAULT}%` } as CSSProperties} className="grid min-h-0 flex-1 gap-3 @q-sm:grid-cols-[var(--stmt)_auto_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4 @q-sm:min-h-0 @q-sm:overflow-y-auto @q-sm:pe-2 @q-sm:scroll-start">
              <header className="grid gap-2 border-b border-bd pb-3">
                <div className="flex items-start justify-between gap-3">
                  <h1 className="m-0 min-w-0 text-balance text-xl font-semibold leading-snug">
                    <IsoNode>{problem.title}</IsoNode>
                  </h1>
                  {!interviewing && <ElapsedChip />}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <DifficultyPill difficulty={problem.difficulty} />
                  {problem.topics.slice(0, 3).map((t) => (
                    <Chip key={t}>{topicLabel(t)}</Chip>
                  ))}
                  {problem.interview && <Badge tone="vio">שאלת ראיון</Badge>}
                  {solved && (
                    <Chip tone="ok" dot>
                      {rec?.assisted ? 'נפתר עם עזרה' : 'נפתר'}
                    </Chip>
                  )}
                  <nav aria-label="בין שאלות" className="ms-auto flex items-center gap-2">
                    <span className="text-sm font-semibold text-t2 [direction:ltr]">{crumb}</span>
                    {prev ? (
                      <AppLink to={`/arena/${prev.id}${search}`} aria-label={`שאלה ${prev.number}`} className={roundBtn}>
                        <IconBack className="size-5" />
                      </AppLink>
                    ) : null}
                    {next ? (
                      <AppLink to={`/arena/${next.id}${search}`} aria-label={`שאלה ${next.number}`} className={roundBtn}>
                        <IconForward className="size-5" />
                      </AppLink>
                    ) : null}
                  </nav>
                </div>
              </header>
              <ProblemBanner problemId={problem.id} />
              {mode === 'done' && result && <InterviewSummary result={result} minutes={INTERVIEW_MINUTES[problem.difficulty]} onClose={() => setMode('off')} />}
              {solved && mode !== 'running' && (
                <SolvedBanner
                  assisted={Boolean(rec?.assisted)}
                  nextTo={next ? `/arena/${next.id}${search}` : null}
                  onExplain={() => {
                    setTab('solution');
                    setHelpOpen(true);
                  }}
                />
              )}
              {statement}
            </div>
            <div className="hidden @q-sm:flex @q-sm:min-h-0">
              <Splitter
                orientation="columns"
                label="שינוי הרוחב בין השאלה לעורך"
                min={STMT_MIN}
                max={STMT_MAX}
                basis={splitBox}
                value={stmtPct ?? STMT_DEFAULT}
                getBase={() => stmtPct ?? STMT_DEFAULT}
                onChange={setStmtPct}
                onReset={() => setStmtPct(null)}
              />
            </div>
            <div className={cn('flex min-h-0 min-w-0 flex-col gap-3', isGit && '@q-sm:overflow-y-auto scroll-start')}>
              {editorSection}
            </div>
          </div>
          <div className="max-h-1/2 shrink-0 overflow-y-auto scroll-start">
            <ProblemBoxes
              problemId={problem.id}
              lead={showIntro ? <InterviewIntro embedded minutes={INTERVIEW_MINUTES[problem.difficulty]} onStart={startInterview} /> : undefined}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <Page kind="split" className="cq pb-6">
      {device === 'phone' ? (
        <PhoneNavBar
          title={
            <span className="[direction:ltr]">
              {LANG_LABEL[problem.lang]} · {String(problem.number).padStart(3, '0')}
            </span>
          }
          heading={false}
          to="/arena"
          backLabel="כל השאלות"
          end={
            next && (
              <BarButton label={`שאלה ${next.number}`} to={`/arena/${next.id}`}>
                <IconForward />
              </BarButton>
            )
          }
        />
      ) : (
        <nav aria-label="בין שאלות" className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <AppLink to="/arena" aria-label="כל השאלות" className={roundBtn}>
            <IconBack className="size-5" />
          </AppLink>
          <span className="truncate text-center text-base font-semibold [direction:ltr]">
            {LANG_LABEL[problem.lang]} · {String(problem.number).padStart(3, '0')}
          </span>
          <span className="flex items-center gap-2">
            {prev && (
              <AppLink to={`/arena/${prev.id}`} aria-label={`שאלה ${prev.number}`} className={roundBtn}>
                <IconBack className="size-5" />
              </AppLink>
            )}
            {next && (
              <AppLink to={`/arena/${next.id}`} aria-label={`שאלה ${next.number}`} className={roundBtn}>
                <IconForward className="size-5" />
              </AppLink>
            )}
          </span>
        </nav>
      )}

      {header}
      <ProblemBanner problemId={problem.id} />

      {interviewing && <InterviewBar left={left} total={total} onGiveUp={() => finishInterview('gave_up', false)} />}
      {mode === 'done' && result && <InterviewSummary result={result} minutes={INTERVIEW_MINUTES[problem.difficulty]} onClose={() => setMode('off')} />}
      {solved && mode !== 'running' && (
        <SolvedBanner
          assisted={Boolean(rec?.assisted)}
          nextTo={next ? `/arena/${next.id}` : null}
          onExplain={() => {
            setTab('solution');
            setHelpOpen(true);
          }}
        />
      )}

      {device === 'phone' && !isGit ? (
        <>
          <section aria-label="השאלה" hidden={editing} className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-xl border border-bd bg-s1 p-4 shadow-1">
            {questionBody}
          </section>
          {editorSection}
          <div className="sticky bottom-[calc(var(--spacing-tabbar)+var(--safe-bottom))] z-10 -mx-1 flex gap-3 bg-bg/90 px-1 pb-3 pt-2.5 backdrop-blur-glass">
            <Button
              className="flex-1"
              variant="secondary"
              icon={<Lightbulb className="size-4" aria-hidden="true" />}
              onClick={() => {
                if (tab === 'question') setTab('hints');
                setHelpOpen(true);
              }}
            >
              {hintsOpen > 0 ? `רמז (${hintsOpen}/${problem.hints.length})` : 'רמז'}
            </Button>
            <Button className="flex-1" onClick={() => void run()} loading={runner.running} disabled={runner.phase !== 'ready'} icon={<Play className="size-4" aria-hidden="true" />}>
              הרצה
            </Button>
          </div>
          <Sheet open={helpOpen} onOpenChange={setHelpOpen} title="עזרה" hideTitle hideClose detents={['half', 'full']}>
            <Tabs
              label="עזרה"
              value={tab === 'solution' ? 'solution' : 'hints'}
              onValueChange={setTab}
              items={[
                {
                  value: 'hints',
                  label: hintsOpen > 0 ? `רמזים (${hintsOpen}/${problem.hints.length})` : 'רמזים',
                },
                { value: 'solution', label: 'פתרון' },
              ]}
            >
              <TabPanel value="hints" className="pt-4">
                {hintsPanel}
              </TabPanel>
              <TabPanel value="solution" className="pt-4">
                {solutionPanel}
              </TabPanel>
            </Tabs>
          </Sheet>
        </>
      ) : device === 'phone' ? (
        <>
          <SegmentedControl
            label="תצוגה"
            value={gitView}
            onValueChange={(v) => setGitView(v as 'question' | 'code')}
            items={[
              { value: 'question', label: 'השאלה' },
              { value: 'code', label: 'העורך' },
            ]}
            className="w-full"
          />
          {gitView === 'question' ? statement : editorSection}
        </>
      ) : (
        // LeetCode-style split (ADR 0027): the statement on the start side keeps its own scroll while the editor and the
        // result take the wider side. The columns follow the page's width, not the window's, so a dragged window adapts,
        // and the bar between them is the user's to drag (the share is kept in the browser).
        <div ref={splitBox} style={{ '--stmt': `${stmtPct ?? STMT_DEFAULT}%` } as CSSProperties} className="grid items-start gap-y-5 @pane:grid-cols-[var(--stmt)_auto_minmax(0,1fr)]">
          <div className="min-w-0 @pane:sticky @pane:top-sticky @pane:max-h-pane-h @pane:overflow-y-auto @pane:pe-1">{statement}</div>
          <div className="hidden @pane:sticky @pane:top-sticky @pane:flex @pane:h-pane-h">
            <Splitter
              orientation="columns"
              label="שינוי הרוחב בין השאלה לעורך"
              min={STMT_MIN}
              max={STMT_MAX}
              basis={splitBox}
              value={stmtPct ?? STMT_DEFAULT}
              getBase={() => stmtPct ?? STMT_DEFAULT}
              onChange={setStmtPct}
              onReset={() => setStmtPct(null)}
            />
          </div>
          {editorSection}
        </div>
      )}
      <ProblemDiscussion problemId={problem.id} />
    </Page>
  );
}
