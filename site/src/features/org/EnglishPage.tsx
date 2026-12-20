import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Check, ClipboardCheck, Copy, Headphones, MessagesSquare, TriangleAlert } from 'lucide-react';
import { Badge, Button, Callout, IsoNode, Ltr, QuizOption, SegmentedControl, TabPanel, Tabs, cn, useDevice, type QuizState } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { buildRoleplayPrompt, LEVEL_LABEL, type RoleplayLevel } from '@/platform/tutor/scenarios/roleplay';
import { Frame, Section } from './OrgFrame';
import { Box, ShellData } from './OrgWindow';
import { useEnglish } from './data';
import { levelForScore } from './lib';
import { SpeakButton } from './speech';
import type { EnglishLevelCheck, FalseFriendsFile, LevelQuestion, PronunciationFile, ScenariosFile } from './types';

const LEVEL_KEY = 'atlas.english.level.v1';
const LETTERS = ['א', 'ב', 'ג', 'ד'];

function savedLevel(): RoleplayLevel | undefined {
  try {
    const v = localStorage.getItem(LEVEL_KEY);
    return v === 'simple' || v === 'normal' || v === 'advanced' ? v : undefined;
  } catch {
    return undefined;
  }
}

export default function EnglishPage() {
  const [tab, setTab] = useState('level');
  const check = useEnglish<EnglishLevelCheck>('level-check');
  const device = useDevice();
  if (device !== 'phone') return <EnglishWindow check={check} />;
  return (
    <Frame title="אנגלית עסקית" lead="אנגלית לפגישות ולעבודה: מבחן רמה קצר, הגייה של מונחים מקצועיים, חברים מטעים ותרגול שיחה. הביטויים של כל פגישה נמצאים בדף הפגישה." state={check}>
      {(lc) => (
        <Tabs
          label="חלקי האנגלית"
          value={tab}
          onValueChange={setTab}
          items={[
            { value: 'level', label: 'מבחן רמה' },
            { value: 'pron', label: 'הגייה' },
            { value: 'friends', label: 'חברים מטעים' },
            { value: 'scenarios', label: 'תרגול שיחה' },
          ]}
        >
          <TabPanel value="level" className="pt-4"><LevelCheck lc={lc} /></TabPanel>
          <TabPanel value="pron" className="pt-4">{tab === 'pron' && <Pronunciation />}</TabPanel>
          <TabPanel value="friends" className="pt-4">{tab === 'friends' && <FalseFriends />}</TabPanel>
          <TabPanel value="scenarios" className="pt-4">{tab === 'scenarios' && <Scenarios />}</TabPanel>
        </Tabs>
      )}
    </Frame>
  );
}

function LevelCheck({ lc, stepper = false, onLevel }: { lc: EnglishLevelCheck; stepper?: boolean; onLevel?: (l: RoleplayLevel) => void }) {
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [level, setLevel] = useState<RoleplayLevel | undefined>(savedLevel);
  const closed = lc.questions.filter((q) => q.options && q.skill !== 'writing');
  const writing = lc.questions.filter((q) => q.skill === 'writing');
  const done = closed.every((q) => answers[q.id] !== undefined);
  const right = closed.filter((q) => q.options?.[answers[q.id] ?? -1]?.correct).length;

  const finish = () => {
    const l = levelForScore(right);
    setLevel(l);
    onLevel?.(l);
    try {
      localStorage.setItem(LEVEL_KEY, l);
    } catch {
      /* private mode: the result is still shown */
    }
  };

  return (
    <div className="grid min-w-0 max-w-page gap-5">
      <p className="max-w-prose text-md"><IsoNode>{lc.intro_he}</IsoNode></p>
      {level && (
        <Callout kind="tip" title={`הרמה שלך: ${LEVEL_LABEL[level]}`}>
          <IsoNode>{`${lc.levels[level]} תשובות נכונות. תרחישי התרגול ייפתחו ברמה הזו.`}</IsoNode>
        </Callout>
      )}
      {stepper ? (
        at < closed.length ? (
          <div className="grid min-w-0 gap-3">
            <p className="m-0 text-sm font-semibold text-t2 tabular-nums">{`שאלה ${at + 1} מתוך ${closed.length}`}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-fill" aria-hidden="true"><div className="h-full rounded-full bg-pri" style={{ width: `${((at + 1) / (closed.length + 1)) * 100}%` }} /></div>
            <div className="max-w-prose rounded-lg border border-bd bg-s1 p-4 shadow-1">
              {closed[at] && <Question key={closed[at].id} q={closed[at]} n={at + 1} chosen={answers[closed[at].id]} onPick={(k) => setAnswers((a) => ({ ...a, [closed[at]!.id]: k }))} />}
            </div>
          </div>
        ) : (
          <div className="grid min-w-0 gap-3">
            <p className="m-0 text-sm font-semibold text-t2">השלב האחרון: כתיבה</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-fill" aria-hidden="true"><div className="h-full w-full rounded-full bg-pri" /></div>
            <div className="grid min-w-0 gap-3 lg:grid-cols-2 lg:items-start">
              {writing.map((q) => (
                <WritingTask key={q.id} q={q} />
              ))}
            </div>
          </div>
        )
      ) : (
        <>
      {/* two columns from 1024px: a question never stretches into a 1000px stripe, and the answer states stay inside their own card */}
      <div className="grid min-w-0 gap-x-8 gap-y-6 lg:grid-cols-2 lg:items-start">
        {closed.map((q, i) => (
          <Question key={q.id} q={q} n={i + 1} chosen={answers[q.id]} onPick={(k) => setAnswers((a) => ({ ...a, [q.id]: k }))} />
        ))}
      </div>
      <div data-spy="lv-writing" className="scroll-mt-4">
      <Section id="writing" title="כתיבה" hint="שתי משימות כתיבה. הן לא נספרות בציון, ואפשר לבדוק את עצמכם מול המחוון.">
        <div className="grid min-w-0 gap-3 lg:grid-cols-2 lg:items-start">
          {writing.map((q) => (
            <WritingTask key={q.id} q={q} />
          ))}
        </div>
      </Section>
      </div>
        </>
      )}
      {stepper && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" disabled={at === 0} onClick={() => setAt((n) => n - 1)}>הקודמת</Button>
          {at < closed.length && <Button variant="secondary" disabled={answers[closed[at]?.id ?? ''] === undefined} onClick={() => setAt((n) => n + 1)}>{at === closed.length - 1 ? 'לשלב הכתיבה' : 'הבאה'}</Button>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={!done} onClick={finish}>חשב את הרמה שלי</Button>
        <p role="status" className="text-sm text-t2">{done ? `${right} מתוך ${closed.length} נכונות` : `נותרו ${closed.filter((q) => answers[q.id] === undefined).length} שאלות`}</p>
      </div>
    </div>
  );
}

function Question({ q, n, chosen, onPick }: { q: LevelQuestion; n: number; chosen: number | undefined; onPick: (i: number) => void }) {
  const state = (i: number): QuizState => {
    if (chosen === undefined) return 'idle';
    const right = q.options?.[i]?.correct === true;
    return i === chosen ? (right ? 'correct' : 'wrong') : right ? 'correct' : 'idle';
  };
  return (
    <fieldset data-spy={`lv-${q.id}`} className="m-0 grid min-w-0 content-start gap-2 border-0 p-0 scroll-mt-4">
      <legend className="mb-1 text-md font-semibold [overflow-wrap:anywhere]"><span className="text-t2">{n}. </span><IsoNode>{q.q}</IsoNode></legend>
      {q.passage && <blockquote className="m-0 rounded-md border border-bd bg-s2 p-3 text-sm" dir="ltr"><Ltr>{q.passage}</Ltr></blockquote>}
      {q.say && (
        <p className="flex items-center gap-2 text-sm text-t2">
          <SpeakButton text={q.say} label="השמעת הקטע" />
          <span>הקטע נשמע מהדפדפן.</span>
          {chosen !== undefined && <Ltr className="text-t1">{q.say}</Ltr>}
        </p>
      )}
      <div role="radiogroup" aria-label={`שאלה ${n}`} className="grid gap-2">
        {q.options?.map((o, i) => (
          <QuizOption key={o.text} letter={LETTERS[i] ?? String(i + 1)} state={state(i)} disabled={chosen !== undefined} explanation={chosen !== undefined && (i === chosen || o.correct) ? o.explain : undefined} onSelect={() => onPick(i)}>
            {o.text}
          </QuizOption>
        ))}
      </div>
    </fieldset>
  );
}

function WritingTask({ q }: { q: LevelQuestion }) {
  const [text, setText] = useState('');
  return (
    <div className="grid gap-2 rounded-lg border border-bd bg-s1 p-3">
      <p className="font-semibold"><IsoNode>{q.q}</IsoNode></p>
      <label className="grid gap-1 text-sm">
        <span className="sr-only">התשובה שלך באנגלית</span>
        <textarea dir="ltr" value={text} onChange={(e) => setText(e.target.value)} rows={5} className="w-full rounded-md border border-t3 bg-s1 p-2.5 text-md text-t1" />
      </label>
      <details>
        <summary className="cursor-pointer text-sm font-semibold">מחוון לבדיקה עצמית</summary>
        <ul className="m-0 mt-1.5 grid list-disc gap-1 ps-5 text-sm">
          {q.rubric?.map((r) => (
            <li key={r}><IsoNode>{r}</IsoNode></li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Pronunciation({ rows = false }: { rows?: boolean }) {
  const state = useEnglish<PronunciationFile>('pronunciation');
  return (
    <Frameless state={state}>
      {(p) => (
        <div className="grid min-w-0 max-w-page gap-3">
          <p className="m-0 text-md"><IsoNode>{p.intro_he}</IsoNode></p>
          <ul className={cn('m-0 grid list-none gap-2 p-0', !rows && 'sm:grid-cols-2 lg:grid-cols-3')}>
            {p.items.map((it) => (
              <li key={it.id} className={cn('flex gap-3 rounded-md border border-bd bg-s1', rows ? 'items-center px-3 py-2' : 'items-start justify-between p-2.5')}>
                {rows && <SpeakButton text={it.word} />}
                <span className="grid min-w-0 flex-1 gap-0.5 text-sm">
                  <Ltr className={cn('justify-self-start font-semibold', rows && 'text-md')}>{it.word}</Ltr>
                  <span><IsoNode>{it.say_he}</IsoNode></span>
                  <span className="text-t2"><IsoNode>{it.note}</IsoNode></span>
                </span>
                {!rows && <SpeakButton text={it.word} />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Frameless>
  );
}

function FalseFriends({ rows = false }: { rows?: boolean }) {
  const state = useEnglish<FalseFriendsFile>('false-friends');
  return (
    <Frameless state={state}>
      {(f) => (
        <div className="grid min-w-0 max-w-page gap-3">
          <p className="text-md"><IsoNode>{f.intro_he}</IsoNode></p>
          <ul className={cn('m-0 grid list-none gap-2 p-0', !rows && 'lg:grid-cols-2 lg:items-start')}>
            {f.items.map((it) => (
              <li key={it.id} className={cn('rounded-md border border-bd bg-s1 text-sm', rows ? 'flex items-center gap-3 px-3 py-2' : 'grid gap-1 p-3')}>
                {rows && <SpeakButton text={it.en} />}
                <div className="grid min-w-0 flex-1 gap-1">
                  <p className="m-0 flex flex-wrap items-center gap-2"><Ltr className="text-md font-semibold">{it.en}</Ltr><Badge tone="warn">{`לא: ${it.trap}`}</Badge>{!rows && <SpeakButton text={it.en} />}</p>
                  <p className="m-0"><IsoNode>{`משמעות: ${it.meaning}`}</IsoNode></p>
                  <p className="m-0 flex items-center gap-2 text-t2"><Ltr>{it.example}</Ltr>{!rows && <SpeakButton text={it.example} label="השמעת המשפט" />}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Frameless>
  );
}

function Scenarios({ level: given, onLevel }: { level?: RoleplayLevel; onLevel?: (l: RoleplayLevel) => void } = {}) {
  const state = useEnglish<ScenariosFile>('scenarios');
  const [own, setOwn] = useState<RoleplayLevel>(savedLevel() ?? 'normal');
  // with `level` the filter bar owns the choice and no selector is drawn here
  const level = given ?? own;
  const setLevel = (l: RoleplayLevel) => (onLevel ? onLevel(l) : setOwn(l));
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  };
  return (
    <Frameless state={state}>
      {(s) => (
        <div className="grid min-w-0 max-w-page gap-4">
          <p className="text-md"><IsoNode>{s.intro_he}</IsoNode></p>
          {given === undefined && (
            <SegmentedControl
              label="רמת קושי"
              value={level}
              onValueChange={(v) => setLevel(v as RoleplayLevel)}
              items={(['simple', 'normal', 'advanced'] as const).map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
            />
          )}
          <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2 lg:items-start">
            {s.items.map((sc) => (
              <li key={sc.id} className="grid gap-2 rounded-lg border border-bd bg-s1 p-4 text-sm">
                <h3 className="text-md font-semibold"><IsoNode>{sc.title_he}</IsoNode></h3>
                <p><IsoNode>{sc.setup_he}</IsoNode></p>
                <p className="text-t2">פותח השיחה: <Ltr>{sc.opener}</Ltr> <SpeakButton text={sc.opener} label="השמעת משפט הפתיחה" /></p>
                <ul className="m-0 grid list-disc gap-1 ps-5">
                  {sc.goals.map((g) => (
                    <li key={g}><IsoNode>{g}</IsoNode></li>
                  ))}
                </ul>
                <div>
                  <Button size="sm" variant="secondary" icon={copied === sc.id ? <Check /> : <Copy />} onClick={() => copy(sc.id, buildRoleplayPrompt(sc, level))}>
                    {copied === sc.id ? 'ההנחיה הועתקה' : 'העתקת הנחיה לתרגול'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-sm text-t2">ההנחיה מוכנה להדבקה בשיחה חדשה עם Claude. המאמן שבתוך האתר יתחבר לאותם תרחישים בשלב מאוחר יותר.</p>
        </div>
      )}
    </Frameless>
  );
}

/** Loading and error states for a tab body (the page frame is already on screen). */
function Frameless<T>({ state, children }: { state: ReturnType<typeof useEnglish<T & { id: string }>>; children: (d: T) => React.ReactNode }) {
  if (state.status === 'loading') return <p className="text-sm text-t2" role="status">טוענים…</p>;
  if (state.status === 'error') return <p className="text-sm text-bad-ink">לא הצלחנו לטעון את התוכן. רעננו את הדף.</p>;
  return <>{children(state.data)}</>;
}


/** From 1024px (round 8, T5): one pane of boxes; rail 2 lists the four parts under "אנגלית עסקית" and follows the scroll. The level is a filter. */
function EnglishWindow({ check }: { check: ReturnType<typeof useEnglish<EnglishLevelCheck>> }) {
  const root = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  const [level, setLevel] = useState<RoleplayLevel>(savedLevel() ?? 'normal');
  const ready = check.status === 'ready';
  // a link such as /org/english#en-pron from another org page: wait for the boxes (the word lists load after the page), keep the part
  // at the top while they grow, and stop as soon as the reader scrolls on their own or after two seconds
  useEffect(() => {
    const box = root.current;
    if (!ready || !hash || !box) return;
    const target = () => box.querySelector<HTMLElement>(`[data-spy="${CSS.escape(hash.slice(1))}"]`);
    const place = () => target()?.scrollIntoView({ block: 'start' });
    place();
    const ro = new ResizeObserver(place);
    for (const child of Array.from(box.children)) ro.observe(child);
    const stop = () => ro.disconnect();
    const timer = window.setTimeout(stop, 2000);
    box.addEventListener('wheel', stop, { once: true, passive: true });
    box.addEventListener('touchstart', stop, { once: true, passive: true });
    box.addEventListener('keydown', stop, { once: true });
    return () => {
      stop();
      window.clearTimeout(timer);
      box.removeEventListener('wheel', stop);
      box.removeEventListener('touchstart', stop);
      box.removeEventListener('keydown', stop);
    };
  }, [ready, hash]);
  // the side menu reads the scroll position; once the boxes exist it must read it once without a scroll, so the English row opens
  useEffect(() => {
    if (ready) root.current?.dispatchEvent(new Event('scroll'));
  }, [ready]);
  const filters = (
    <FilterBar id="english" label="רמת תרגול" count={level === 'normal' ? 0 : 1} summary={LEVEL_LABEL[level]} onClear={() => setLevel('normal')}>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
        <FilterField label="רמה">
          <SegmentedControl
            label="רמת תרגול"
            value={level}
            onValueChange={(v) => setLevel(v as RoleplayLevel)}
            items={(['simple', 'normal', 'advanced'] as const).map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
          />
        </FilterField>
      </div>
    </FilterBar>
  );
  return (
    <ShellData state={check} section="english" title="אנגלית עסקית" contentRef={root} contentLabel="אנגלית עסקית" scrollSpy={root}>
      {(lc) => ({
        filters,
        content: (
          <div className="grid min-w-0 content-start gap-3">
            <Box title="הגייה" icon={<Headphones />} tone="teal" spy="en-pron"><Pronunciation rows /></Box>
            <Box title="חברים מטעים" icon={<TriangleAlert />} tone="orange" spy="en-friends"><FalseFriends rows /></Box>
            <Box title="תרגול שיחה" icon={<MessagesSquare />} tone="pink" spy="en-scen"><Scenarios level={level} onLevel={setLevel} /></Box>
            <Box title="מבחן רמה" icon={<ClipboardCheck />} tone="blue" spy="en-level"><LevelCheck lc={lc} stepper onLevel={setLevel} /></Box>
          </div>
        ),
      })}
    </ShellData>
  );
}
