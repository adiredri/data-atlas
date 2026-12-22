import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { TriangleAlert } from 'lucide-react';
import { useBarTitle } from '@/app/barTitle';
import { AppLink, Badge, BarButton, Button, Callout, Chip, EmptyState, IconBack, IconForward, IsoNode, Page, PhoneNavBar, SkeletonBlock, PhoneActionBar, SegmentedControl, TabPanel, Tabs, useDevice, usePhone } from '@/ui';
import { loadTermNames } from './content';
import { loadDesignCase, loadDesignList, type DesignCase, type ListItem } from './design';
import { HintsPanel } from './panels';
import { DifficultyPill } from './ProblemRow';
import { markSolved, unmarkSolved, useProgress } from './progress';
import { inline } from './RichText';
import { useAsync } from './useAsync';

const REPO = 'https://github.com/adiredri/data-atlas/blob/main/';
const REPO_PATH = /(course\/design_cases\/[\w/-]+\.md)/;

const roundBtn = 'motion-spring hover-lift grid size-9 place-items-center rounded-full bg-fill text-t1 no-underline shadow-1 lg:size-ctl';

/** `inline` plus a link for a case file of the repository, so the text never names a path the learner cannot open. */
function withLinks(text: string): ReactNode {
  return text.split(REPO_PATH).map((part, i) =>
    i % 2 ? (
      <a key={i} href={REPO + part} target="_blank" rel="noreferrer" className="font-semibold text-pri-ink">
        הקובץ המלא ב-GitHub
      </a>
    ) : (
      <span key={i}>{inline(part)}</span>
    ),
  );
}

/** Case text: blank lines separate blocks, and lines that start with "- " are a list. Rendered as text, never as HTML. */
function Prose({ text, className }: { text: string; className?: string }) {
  const blocks: Array<{ list: boolean; lines: string[] }> = [];
  let open = false;
  for (const raw of text.trim().split('\n')) {
    const line = raw.trim();
    if (!line) {
      open = false;
      continue;
    }
    const list = line.startsWith('- ');
    const last = blocks[blocks.length - 1];
    const value = list ? line.slice(2) : line;
    if (open && last && last.list === list) last.lines.push(value);
    else blocks.push({ list, lines: [value] });
    open = true;
  }
  return (
    <div className={className}>
      {blocks.map((b, i) =>
        b.list ? (
          <ul key={i} className="mb-2 grid list-disc gap-1 ps-5 last:mb-0">
            {b.lines.map((l, j) => (
              <li key={j}>{withLinks(l)}</li>
            ))}
          </ul>
        ) : (
          <p key={i} className="mb-2 last:mb-0">
            {withLinks(b.lines.join(' '))}
          </p>
        ),
      )}
    </div>
  );
}

export function DesignProblem({ id }: { id: string }) {
  const [tick, setTick] = useState(0);
  const load = useAsync(`design:${id}:${tick}`, () => Promise.all([loadDesignCase(id), loadDesignList()]));
  const found = load.status === 'ready' ? load.value[0] : null;
  useBarTitle(found ? id : undefined);
  const retry = () => setTick((n) => n + 1);
  if (load.status === 'loading') return <SkeletonBlock lines={5} className="py-6" onRetry={retry} />;
  if (load.status === 'failed') return <EmptyState icon={<TriangleAlert />} title="לא הצלחנו לטעון את המקרה" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={retry}>נסה שוב</Button>} />;
  if (!found)
    return (
      <EmptyState
        icon={<TriangleAlert />}
        title="השאלה לא נמצאה"
        hint="ייתכן שהקישור ישן. חזרו לרשימת השאלות."
        action={
          <AppLink to="/arena?l=design" className="no-underline">
            <Button tabIndex={-1}>לזירה</Button>
          </AppLink>
        }
      />
    );
  return <CaseView item={found} list={load.value[1]} />;
}

function CaseView({ item, list }: { item: DesignCase; list: ListItem[] }) {
  const device = useDevice();
  const phone = device === 'phone';
  const handset = usePhone();
  const { search } = useLocation();
  const solved = Boolean(useProgress()[item.id]?.passed);
  const [tab, setTab] = useState('question');
  const [hints, setHints] = useState(0);
  // the model answer stays closed on every visit, also after the case is marked: the learner asks for it
  const [revealed, setRevealed] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    void loadTermNames().then((n) => live && setNames(n));
    return () => {
      live = false;
    };
  }, []);

  const idx = list.findIndex((p) => p.id === item.id);
  const prev = idx > 0 ? list[idx - 1] : undefined;
  const next = idx >= 0 ? list[idx + 1] : undefined;
  const keep = search || '?l=design';

  const chips = (
    <>
      <DifficultyPill difficulty={item.difficulty} />
      {item.topics.slice(0, 3).map((t) => (
        <Chip key={t}>{names[t] ?? t.replace(/-/g, ' ')}</Chip>
      ))}
      {item.interview && <Badge tone="vio">שאלת ראיון</Badge>}
      {solved && (
        <Chip tone="ok" dot>
          נפתר
        </Chip>
      )}
    </>
  );

  const lessons = item.lessons ?? [];
  const question = (
    <>
        <Prose text={item.prompt} className="max-w-read text-base leading-relaxed" />
        {lessons.length > 0 && (
          <p className="text-sm text-t2">
            רוצים להבין לפני שמנסים? השיעורים הקשורים:{' '}
            {lessons.map((l, i) => (
              <span key={l}>
                {i > 0 && ', '}
                <AppLink to={`/lesson/${l}`}>{l}</AppLink>
              </span>
            ))}
          </p>
        )}
    </>
  );
  const hintsPart = (
        <HintsPanel hints={item.hints} opened={hints} locked={false} onOpen={setHints} />
  );
  const solution = (
    <>
        {revealed ? (
          <div className="grid max-w-read gap-3">
            <section aria-label="פתרון">
              <h3 className="mb-1 text-md font-semibold">פתרון</h3>
              <Prose text={item.solution} className="text-sm" />
            </section>
            <section aria-label="הסבר">
              <h3 className="mb-1 text-md font-semibold">הסבר</h3>
              <Prose text={item.explanation} className="text-sm" />
            </section>
            {item.rubric && (
              <section aria-label="מחוון">
                <h3 className="mb-1 text-md font-semibold">מחוון לבדיקה עצמית</h3>
                <ul className="m-0 grid list-disc gap-1 ps-5 text-sm">
                  {item.rubric.map((r) => (
                    <li key={r}>{inline(r)}</li>
                  ))}
                </ul>
              </section>
            )}
            {item.interviewer_checks && (
              <Callout kind="interview" title="מה המראיין בודק">
                <Prose text={item.interviewer_checks} />
              </Callout>
            )}
          </div>
        ) : (
          <div className="grid justify-items-start gap-3">
            <p className="text-sm text-t2">נסו קודם לענות בעצמכם, בכתב או בקול. הפתרון וההסבר נפתחים רק כשמבקשים.</p>
            <Button variant="secondary" onClick={() => setRevealed(true)}>
              הצג פתרון
            </Button>
          </div>
        )}
    </>
  );
  const body = (
    <Tabs
      label="חלקי השאלה"
      value={tab}
      onValueChange={setTab}
      items={[
        { value: 'question', label: 'המקרה' },
        { value: 'hints', label: hints > 0 ? `רמזים (${hints}/${item.hints.length})` : 'רמזים' },
        { value: 'solution', label: 'פתרון' },
      ]}
    >
      <TabPanel value="question" className="grid grid-cols-[minmax(0,1fr)] gap-4 pt-4">
        {question}
      </TabPanel>
      <TabPanel value="hints" className="pt-4">
        {hintsPart}
      </TabPanel>
      <TabPanel value="solution" className="pt-4">
        {solution}
      </TabPanel>
    </Tabs>
  );

  const mark = (
    <div className="flex flex-wrap items-center gap-3 border-t border-bd pt-3">
      {solved ? (
        <Button variant="quiet" onClick={() => unmarkSolved(item.id)}>
          בטל סימון
        </Button>
      ) : (
        <Button onClick={() => markSolved(item.id, item.difficulty)}>סימנתי שפתרתי</Button>
      )}
      <span role="status" className="text-sm text-t2">
        {solved ? 'המקרה מסומן כפתור.' : ''}
      </span>
    </div>
  );

  const title = (
    <h1 className="m-0 min-w-0 text-balance text-xl font-semibold leading-snug">
      <IsoNode>{item.title_he}</IsoNode>
    </h1>
  );

  if (handset)
    return (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 pb-4">
        <PhoneNavBar
          title={<span>מקרה {idx + 1}</span>}
          to="/arena?l=design"
          backLabel="כל השאלות"
          end={
            next && (
              <BarButton label={`שאלה ${next.number}`} to={`/arena/${next.id}?l=design`}>
                <IconForward />
              </BarButton>
            )
          }
          below={
            <div className="px-2 pb-1">
              <SegmentedControl
                label="חלקי השאלה"
                value={tab}
                onValueChange={setTab}
                className="w-full"
                items={[
                  { value: 'question', label: 'המקרה' },
                  { value: 'hints', label: hints > 0 ? `רמזים (${hints}/${item.hints.length})` : 'רמזים' },
                  { value: 'solution', label: 'פתרון' },
                ]}
              />
            </div>
          }
        />
        {title}
        <div className="flex flex-wrap items-center gap-1.5">{chips}</div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">{tab === 'question' ? question : tab === 'hints' ? hintsPart : solution}</div>
        {prev && (
          <AppLink to={`/arena/${prev.id}?l=design`} className="flex min-h-touch items-center text-sm font-semibold text-pri-ink">
            למקרה הקודם
          </AppLink>
        )}
        <PhoneActionBar>
          {solved ? (
            <Button variant="secondary" className="h-touch flex-1" onClick={() => unmarkSolved(item.id)}>
              בטל סימון
            </Button>
          ) : (
            <Button className="h-touch flex-1" onClick={() => markSolved(item.id, item.difficulty)}>
              סימנתי שפתרתי
            </Button>
          )}
        </PhoneActionBar>
      </div>
    );

  if (phone)
    return (
      <Page kind="split" className="cq pb-6">
        <PhoneNavBar
          title={<span>מקרה {idx + 1}</span>}
          heading={false}
          to="/arena?l=design"
          backLabel="כל השאלות"
          end={
            next && (
              <BarButton label={`שאלה ${next.number}`} to={`/arena/${next.id}?l=design`}>
                <IconForward />
              </BarButton>
            )
          }
        />
        <header className="grid justify-items-center gap-3 rounded-xl border border-bd bg-s1 p-4 text-center shadow-1">
          {title}
          <div className="flex flex-wrap items-center justify-center gap-1.5">{chips}</div>
        </header>
        <div className="grid gap-4 rounded-xl border border-bd bg-s1 p-4 shadow-1">
          {body}
          {mark}
        </div>
        <nav aria-label="בין שאלות" className="flex justify-between gap-3">
          {prev ? (
            <AppLink to={`/arena/${prev.id}?l=design`} aria-label={`שאלה ${prev.number}`} className={roundBtn}>
              <IconBack className="size-5" />
            </AppLink>
          ) : (
            <span />
          )}
          {next && (
            <AppLink to={`/arena/${next.id}?l=design`} aria-label={`שאלה ${next.number}`} className={roundBtn}>
              <IconForward className="size-5" />
            </AppLink>
          )}
        </nav>
      </Page>
    );

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-bd bg-s1 shadow-1 scroll-start lg:h-full lg:overflow-y-auto">
      <div className="flex min-w-0 flex-col gap-4 p-3">
        <header className="grid gap-2 border-b border-bd pb-3">
          {title}
          <div className="flex flex-wrap items-center gap-1.5">
            {chips}
            <nav aria-label="בין שאלות" className="ms-auto flex items-center gap-2">
              <span className="text-sm font-semibold text-t2 [direction:ltr]">
                {idx + 1}/{list.length}
              </span>
              {prev && (
                <AppLink to={`/arena/${prev.id}${keep}`} aria-label={`שאלה ${prev.number}`} className={roundBtn}>
                  <IconBack className="size-5" />
                </AppLink>
              )}
              {next && (
                <AppLink to={`/arena/${next.id}${keep}`} aria-label={`שאלה ${next.number}`} className={roundBtn}>
                  <IconForward className="size-5" />
                </AppLink>
              )}
            </nav>
          </div>
        </header>
        {body}
        {mark}
      </div>
    </div>
  );
}
