import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, ChevronsDownUp, ExternalLink, PanelRightClose, PanelRightOpen, Route, Search, TriangleAlert, WrapText } from 'lucide-react';
import { AppLink, BarButton, Button, EmptyState, IconButton, Ltr, PhoneActionBar, PhoneNavBar, ProgressBar, SearchField, SegmentedControl, SkeletonBlock, cn, useMediaQuery, usePhone } from '@/ui';
import { useAsync } from '@/features/library/useAsync';
import { CodeView } from './CodeView';
import { FolderList } from './FolderList';
import { InfoBody, LearnButton, TrailBody } from './Info';
import { Tree } from './Tree';
import { langOf } from './code';
import { loadProject, loadSource } from './data';
import { FILES_PATH, fileHref, trailHref } from './href';
import { useLearned } from './learned';
import { ancestorsOf, githubUrl, nameOf, subtitleOf, treeRows, type Entry, type Project, type Trail } from './model';

const PREFS = 'atlas.files.view.v1';
interface View {
  hebrew: boolean;
  wrap: boolean;
  tree: boolean;
}
const readView = (): View => {
  try {
    return { hebrew: true, wrap: false, tree: true, ...(JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<View>) };
  } catch {
    return { hebrew: true, wrap: false, tree: true };
  }
};

export default function FilesPage() {
  const project = useAsync('files', loadProject);
  if (project.status === 'loading') return <SkeletonBlock lines={8} onRetry={() => window.location.reload()} />;
  if (project.status === 'failed') return <EmptyState icon={<TriangleAlert />} title="לא הצלחנו לטעון את קבצי הפרויקט" hint="בדקו את החיבור ורעננו את הדף." />;
  return <Explorer project={project.value} />;
}

function Explorer({ project }: { project: Project }) {
  const [params, setParams] = useSearchParams();
  const phone = usePhone();
  const wide = useMediaQuery('(min-width: 80rem)');
  const learned = useLearned();

  // the address says what is open: a trail station, a path, or nothing (the root)
  const trail = project.meta.trails.find((t) => t.id === params.get('trail'));
  const step = trail ? Math.min(Math.max(Number(params.get('step')) || 1, 1), trail.stations.length) : 0;
  const station = trail?.stations[step - 1];
  const asked = station?.path ?? params.get('p') ?? '';
  const entry = project.byPath.get(asked) ?? project.byPath.get('')!;
  const selected = entry.id;

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [opened, setOpened] = useState<string>();
  if (opened !== selected) {
    // whatever was opened (a click, a link, a search) is visible in the tree
    setOpened(selected);
    setExpanded(new Set([...expanded, ...ancestorsOf(selected), ...(entry.dir && selected ? [selected] : [])]));
  }
  const toggle = (path: string) => {
    const next = new Set(expanded);
    if (!next.delete(path)) next.add(path);
    setExpanded(next);
  };

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const rows = useMemo(() => treeRows(project, expanded, query), [project, expanded, query]);
  const open = (path: string) => setParams(path ? { p: path } : {});

  const [view, setViewState] = useState(readView);
  const setView = (patch: Partial<View>) => {
    const next = { ...view, ...patch };
    setViewState(next);
    try {
      localStorage.setItem(PREFS, JSON.stringify(next));
    } catch {
      // blocked storage: the choice lasts for this visit
    }
  };
  const [tab, setTab] = useState<string>();

  const isFile = !entry.dir;
  const load = useAsync(entry.src ?? '', () => (entry.src ? loadSource(entry.src) : Promise.resolve('')));
  const index = isFile ? project.files.indexOf(entry) : -1;
  const prev = index > 0 ? project.files[index - 1] : undefined;
  const next = index >= 0 ? project.files[index + 1] : undefined;

  // the tree counts every folder and file; only marks of things that still exist
  const done = useMemo(() => [...learned].filter((p) => p && project.byPath.has(p)).length, [learned, project]);
  const progress = (
    <>
      <span className="shrink-0 text-xs text-t2">
        למדתי {done} מתוך {project.total}
      </span>
      <ProgressBar value={project.total ? (done / project.total) * 100 : 0} label="כמה מהפרויקט למדתי" className="flex-1" />
    </>
  );

  const tree = (touch: boolean) =>
    rows.length ? (
      <Tree rows={rows} selected={selected} learned={learned} touch={touch} onSelect={open} onToggle={toggle} />
    ) : (
      <p role="status" className="m-0 px-2 py-4 text-sm text-t2">
        אין קובץ או תיקייה שמתאימים לחיפוש.
      </p>
    );
  const find = <SearchField value={query} onChange={setQuery} placeholder="חיפוש קובץ או תיקייה" label="חיפוש קובץ או תיקייה" className="max-w-none" />;

  const title = trail ? trail.title : selected ? nameOf(selected) : 'atlas-platform';
  const info = trail ? <TrailBody trail={trail} step={step} /> : <InfoBody project={project} entry={entry} />;

  const code = (wrap: boolean, className?: string) => {
    if (entry.binary) return <p className="m-0 p-4 text-t2">אין תצוגה לקובץ הזה כאן. אפשר לפתוח אותו ב-GitHub.</p>;
    if (load.status === 'loading') return <SkeletonBlock lines={10} className="p-4" />;
    if (load.status === 'failed') return <p className="m-0 p-4 text-t2">לא הצלחנו לטעון את הקוד. רעננו את הדף.</p>;
    if (!load.value) return <p className="m-0 flex-1 p-4 text-t2">הקובץ ריק. הוא קיים כדי שהתיקייה תישמר ב-Git.</p>;
    return <CodeView source={load.value} lang={langOf(selected)} hebrewComments={view.hebrew} wrap={wrap} marked={station?.lines ?? []} label={`הקוד של ${nameOf(selected)}`} className={className} />;
  };

  /* ───────── phone ───────── */
  if (phone) {
    return (
      <PhoneExplorer
        entry={entry}
        trail={trail}
        step={step}
        prev={prev}
        next={next}
        done={learned.has(selected)}
        tab={tab}
        setTab={setTab}
        info={info}
        code={() => code(true, 'overflow-x-hidden')}
        list={<FolderList project={project} dir={selected} />}
        treeScreen={
          <>
            <PhoneNavBar
              title="קבצי הפרויקט"
              to="/more"
              heading
              end={
                <BarButton label={searching ? 'סגירת החיפוש' : 'חיפוש קובץ או תיקייה'} onClick={() => (setSearching(!searching), setQuery(''))}>
                  <Search aria-hidden="true" />
                </BarButton>
              }
              below={searching ? find : undefined}
            />
            <div className="flex items-center gap-2">{progress}</div>
            {project.meta.trails.map((t) => (
              <AppLink key={t.id} to={trailHref(t.id, 1)} className="flex min-h-touch items-center gap-2 rounded-md border border-bd px-3 font-semibold text-t1 no-underline">
                <Route aria-hidden="true" className="size-4 shrink-0 text-pri-ink" />
                {t.title}
              </AppLink>
            ))}
            {tree(true)}
          </>
        }
      />
    );
  }

  /* ───────── tablet and desktop ───────── */
  const current = tab ?? 'code';
  const showInfo = !wide && current === 'info';
  const infoHead = (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-bd px-4 py-2.5">
      <div className="grid min-w-0 grow">
        <h2 className={cn('m-0 text-md font-bold [overflow-wrap:anywhere]', !trail && 'font-mono [direction:ltr] rtl:text-end')}>{title}</h2>
        <p className="m-0 text-xs text-t2">{trail ? 'מסלול בתוך הקבצים' : subtitleOf(entry)}</p>
      </div>
      {selected && <LearnButton path={selected} done={learned.has(selected)} />}
    </div>
  );

  return (
    <div
      className="window-pane grid min-h-0 min-w-0 gap-3 max-lg:h-[calc(100dvh-var(--spacing-topbar)-var(--spacing-tabbar)-var(--spacing)*16.5)] files-panes"
      data-wide={wide || undefined}
      data-tree={view.tree || undefined}
    >
      <h1 className="sr-only">קבצי הפרויקט</h1>

      {view.tree ? (
        <Pane label="עץ הקבצים">
          <div className="flex items-center gap-1 border-b border-bd py-1.5 pe-1.5 ps-3">
            <AppLink to={FILES_PATH} className="min-w-0 flex-1 truncate font-mono text-sm font-bold text-t1 no-underline">
              <Ltr mono>atlas-platform</Ltr>
            </AppLink>
            <IconButton label="כיווץ כל התיקיות" size="sm" variant="quiet" onClick={() => setExpanded(new Set())}>
              <ChevronsDownUp />
            </IconButton>
            <IconButton label="הסתרת העץ" size="sm" variant="quiet" onClick={() => setView({ tree: false })}>
              <PanelRightClose />
            </IconButton>
          </div>
          <div className="px-2 pt-2">{find}</div>
          <div className="min-h-0 flex-1 overflow-auto px-1.5 py-1">{tree(false)}</div>
          <div className="flex items-center gap-2 border-t border-bd px-3 py-2">{progress}</div>
        </Pane>
      ) : (
        <div>
          <IconButton label="הצגת העץ" variant="secondary" onClick={() => setView({ tree: true })}>
            <PanelRightOpen />
          </IconButton>
        </div>
      )}

      <Pane label={isFile ? 'הקוד' : 'תוכן התיקייה'}>
        {trail && <TrailStrip trail={trail} step={step} />}
        <div className="flex flex-wrap items-center gap-2 border-b border-bd px-3 py-1.5">
          <PathCrumbs path={selected} />
          <span className="flex-1" />
          {!wide && (
            <SegmentedControl
              label="מה להציג"
              items={[
                { value: 'code', label: isFile ? 'קוד' : 'תוכן' },
                { value: 'info', label: 'הסבר' },
              ]}
              value={current}
              onValueChange={setTab}
              className="!w-auto"
            />
          )}
          {isFile && !showInfo && (
            <>
              <Button variant={view.hebrew ? 'secondary' : 'outline'} size="sm" aria-pressed={view.hebrew} onClick={() => setView({ hebrew: !view.hebrew })}>
                הערות בעברית
              </Button>
              <Button variant={view.wrap ? 'secondary' : 'outline'} size="sm" aria-pressed={view.wrap} onClick={() => setView({ wrap: !view.wrap })} icon={<WrapText className="size-4" aria-hidden="true" />}>
                גלישת שורות
              </Button>
            </>
          )}
          <a href={githubUrl(project.meta, entry)} target="_blank" rel="noreferrer" className="inline-flex h-ctl-sm items-center gap-1.5 rounded-md border border-bd px-3 text-sm font-semibold text-t1 no-underline hover:bg-fill-2">
            <span className="max-2xl:sr-only">GitHub</span>
            <ExternalLink aria-hidden="true" className="size-3.5" />
            <span className="sr-only">(נפתח בלשונית חדשה)</span>
          </a>
        </div>
        {showInfo ? (
          <>
            {infoHead}
            <Scroll key={`${selected}:${step}`} label="ההסבר" className="px-4">
              {info}
            </Scroll>
          </>
        ) : isFile ? (
          code(view.wrap)
        ) : (
          <Scroll key={selected} label="תוכן התיקייה">
            <FolderList project={project} dir={selected} />
          </Scroll>
        )}
        {isFile && !trail && !showInfo && (
          <div className="flex items-center justify-between gap-2 border-t border-bd px-3 py-1.5">
            {prev ? <Step to={prev.id} dir="prev" /> : <span />}
            {next ? <Step to={next.id} dir="next" /> : <span />}
          </div>
        )}
      </Pane>

      {wide && (
        <Pane label="ההסבר">
          {infoHead}
          <Scroll key={`${selected}:${step}`} label="טקסט ההסבר" className="px-4">
            {info}
          </Scroll>
        </Pane>
      )}
    </div>
  );
}

function Pane({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-bd bg-s1 shadow-1">
      {children}
    </section>
  );
}

/** A part of a pane that scrolls on its own, reachable with the keyboard. */
function Scroll({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} tabIndex={0} className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain', className)}>
      {children}
    </div>
  );
}

/** "src / commissions_pipeline / ...": every folder on the way is a link. */
function PathCrumbs({ path }: { path: string }) {
  if (!path) return <Ltr mono className="text-sm">/</Ltr>;
  const parts = path.split('/');
  return (
    <nav aria-label="הנתיב" dir="ltr" className="flex min-w-0 flex-wrap items-center gap-x-1 font-mono text-sm">
      {parts.map((part, i) => {
        const to = parts.slice(0, i + 1).join('/');
        return (
          <span key={to} className="flex min-w-0 items-center gap-1">
            {i > 0 && (
              <span aria-hidden="true" className="text-t3">
                /
              </span>
            )}
            {i === parts.length - 1 ? (
              <span aria-current="location" className="font-bold [overflow-wrap:anywhere]">
                {part}
              </span>
            ) : (
              <AppLink to={fileHref(to)} className="text-t2 no-underline hover:text-t1 hover:underline">
                {part}
              </AppLink>
            )}
          </span>
        );
      })}
    </nav>
  );
}

function Step({ to, dir }: { to: string; dir: 'prev' | 'next' }) {
  return (
    <AppLink to={fileHref(to)} className="inline-flex h-ctl-sm min-w-0 items-center gap-1.5 rounded-md border border-bd px-2.5 text-sm font-semibold text-t1 no-underline hover:bg-fill-2">
      {dir === 'prev' && <ChevronRight aria-hidden="true" className="size-4 shrink-0" />}
      <span className="shrink-0">{dir === 'prev' ? 'הקודם:' : 'הבא:'}</span>
      <Ltr mono className="truncate">
        {nameOf(to)}
      </Ltr>
      {dir === 'next' && <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />}
    </AppLink>
  );
}

/** The stations of a trail on one line, above the code. */
function TrailStrip({ trail, step }: { trail: Trail; step: number }) {
  return (
    <nav aria-label={trail.title} className="border-b border-bd px-2 pt-2.5 pb-1">
      <ol className="m-0 flex list-none p-0">
        {trail.stations.map((s, i) => (
          <li key={s.path} className="relative min-w-0 flex-1">
            {i < trail.stations.length - 1 && <span aria-hidden="true" className="absolute top-1.5 h-0.75 w-full bg-pri-m inset-s-1/2" />}
            <AppLink to={trailHref(trail.id, i + 1)} aria-current={i + 1 === step ? 'step' : undefined} className="relative grid min-w-0 justify-items-center gap-1 px-1 text-center text-xs text-t2 no-underline">
              <span aria-hidden="true" className={cn('size-3.75 rounded-full border-3 border-pri', i < step ? 'bg-pri' : 'bg-s1', i + 1 === step && 'ring-3 ring-pri-s')} />
              <span className={cn(i + 1 === step && 'font-bold text-t1')}>{s.title}</span>
              <Ltr mono className="block max-w-full truncate max-lg:hidden">
                {nameOf(s.path)}
              </Ltr>
            </AppLink>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The phone: the tree is one screen; a folder or a file is its own screen with two tabs, and a file has its main action
 * (mark as learned, previous, next) in the bottom bar.
 */
function PhoneExplorer({
  entry,
  trail,
  step,
  prev,
  next,
  done,
  tab,
  setTab,
  info,
  code,
  list,
  treeScreen,
}: {
  entry: Entry;
  trail: Trail | undefined;
  step: number;
  prev: Entry | undefined;
  next: Entry | undefined;
  done: boolean;
  tab: string | undefined;
  setTab: (v: string) => void;
  info: ReactNode;
  code: () => ReactNode;
  list: ReactNode;
  treeScreen: ReactNode;
}) {
  const location = useLocation();
  const key = trail ? `${trail.id}:${step}` : entry.id;
  const treeAt = useRef(0);
  useEffect(() => {
    // the tree comes back where it was left; every other screen starts at its top
    window.scrollTo(0, key ? 0 : treeAt.current);
    if (key) return;
    const on = () => (treeAt.current = window.scrollY);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [key]);

  if (!key) return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 pb-2">{treeScreen}</div>;

  const current = tab ?? 'info';
  const isFile = !entry.dir;
  const before = trail ? (step > 1 ? trailHref(trail.id, step - 1) : undefined) : prev && fileHref(prev.id);
  const after = trail ? (step < trail.stations.length ? trailHref(trail.id, step + 1) : undefined) : next && fileHref(next.id);
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5 pb-16">
      <PhoneNavBar
        title={<Ltr mono>{nameOf(entry.id)}</Ltr>}
        heading
        // a link opened from outside has no page to go back to
        {...(location.key === 'default' ? { to: FILES_PATH } : {})}
        below={
          <SegmentedControl
            label="מה להציג"
            items={[
              { value: 'info', label: 'הסבר' },
              { value: 'code', label: isFile ? 'קוד' : 'תוכן' },
            ]}
            value={current}
            onValueChange={setTab}
          />
        }
      />
      {trail && (
        <p className="m-0 text-sm font-semibold text-t2">
          {trail.title} · תחנה {step} מתוך {trail.stations.length}
        </p>
      )}
      {current === 'info' ? info : isFile ? <div className="-mx-4 flex min-h-0 flex-col">{code()}</div> : <div className="-mx-4">{list}</div>}
      <PhoneActionBar label={isFile ? 'פעולות על הקובץ' : 'פעולות על התיקייה'}>
        <StepButton to={before} label={trail ? 'התחנה הקודמת' : 'הקובץ הקודם'} dir="prev" />
        <LearnButton path={entry.id} done={done} size="md" className="flex-1" />
        <StepButton to={after} label={trail ? 'התחנה הבאה' : 'הקובץ הבא'} dir="next" />
      </PhoneActionBar>
    </div>
  );
}

function StepButton({ to, label, dir }: { to: string | undefined; label: string; dir: 'prev' | 'next' }) {
  const Icon = dir === 'prev' ? ChevronRight : ChevronLeft;
  if (!to) return <span aria-hidden="true" className="size-touch shrink-0" />;
  return (
    <AppLink to={to} aria-label={label} className="grid size-touch shrink-0 place-items-center rounded-md border border-bd text-t1 no-underline">
      <Icon aria-hidden="true" className="size-5" />
    </AppLink>
  );
}
