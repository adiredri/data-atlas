import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookOpen, Briefcase, Layers, SearchX, SlidersHorizontal, TriangleAlert, X } from 'lucide-react';
import { loadRoles } from '@/features/progress/lib/content';
import {
  Button,
  EmptyState,
  IconButton,
  IconExpand,
  ListToolbar,
  Modal,
  Page,
  PageHeader,
  SearchField,
  SegmentedControl,
  SkeletonBlock,
  useDevice,
} from '@/ui';
import { cn } from '@/ui/cn';
import { FilterGroup, InnerSideMenu } from '@/ui/InnerSideMenu';
import { WindowPane } from '@/ui/Panel';
import { SwitchRow } from '@/ui/SwitchRow';
import './library.css';
import { loadDomains, loadGlossary } from './data';
import { EntryRow } from './EntryRow';
import { useIcons } from './icons';
import { libraryMemory } from './memory';
import {
  applyFilters,
  DEFAULT_FILTERS,
  domainCounts,
  EN_LETTERS,
  filtersFromParams,
  filtersToParams,
  HE_LETTERS,
  hasLogo,
  letterCounts,
  prepare,
  roleModules,
  TIER_LABEL,
  type Filters,
  type Script,
} from './model';
import { TermView } from './TermPage';
import type { GlossaryTerm } from './types';
import { useAsync } from './useAsync';

const PAGE = 80;
const NO_ROLES = { id: 'roles' as const, skills: [], roles: [] };
function Pill({ pressed, onClick, children, disabled }: { pressed: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'min-h-touch shrink-0 rounded-full border px-3 text-sm font-semibold lg:min-h-ctl-sm',
        'motion-spring transition-colors disabled:opacity-40',
        pressed ? 'border-transparent bg-pri-s text-pri-ink' : 'border-bd bg-s1 text-t2 hover:text-t1',
      )}
    >
      {children}
    </button>
  );
}

const triggerCls =
  'motion-spring hover-lift flex h-touch min-w-0 flex-1 items-center gap-2 rounded-full border-0 bg-fill px-4 text-sm font-semibold text-t1 lg:h-ctl lg:max-w-48';

/** A list of entries as one inset group, with the keys-of-a-piano hover on its rows. */
function Group({
  label,
  items,
  ...rest
}: {
  label?: string;
  items: GlossaryTerm[];
  icons: Parameters<typeof EntryRow>[0]['icons'];
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <section aria-label={label} className="grid gap-1.5">
      {label && <h2 className="px-2 text-sm font-semibold text-t2">{label}</h2>}
      <ul className="piano-list m-0 grid list-none overflow-hidden rounded-lg border border-bd bg-s1 p-0.5 shadow-1">
        {items.map((t) => (
          <li key={t.id} className="min-w-0 border-b border-bd last:border-b-0">
            <EntryRow term={t} icons={rest.icons} {...(rest.onSelect ? { onSelect: rest.onSelect, selected: rest.selected === t.id } : {})} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function LibraryPage() {
  return <LibraryView />;
}

/**
 * The library. `sheetId` is set while an entry sheet floats over it: the list then stays exactly as it was (the filters and the
 * pick come from `libraryMemory`, not from the address of the sheet), and the pane shows the pick, or the sheet's entry when
 * the library was never open before.
 */
export function LibraryView({ sheetId }: { sheetId?: string }) {
  const [tick, setTick] = useState(0);
  // the loads run side by side; roles only matter once a role filter is picked, so the list never waits for them
  const glossary = useAsync(`glossary:${tick}`, async () => {
    const [terms, domains] = await Promise.all([loadGlossary(), loadDomains()]);
    return { terms, domains };
  });
  const rolesRes = useAsync(`roles:${tick}`, () => loadRoles().catch(() => NO_ROLES));
  const icons = useIcons(glossary.status !== 'loading');
  const device = useDevice();
  const split = device !== 'phone';
  const [live, setParams] = useSearchParams();
  const behindSheet = sheetId !== undefined;
  const liveKey = live.toString();
  const params = useMemo(() => (behindSheet ? new URLSearchParams(libraryMemory.search) : live), [behindSheet, liveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const [shown, setShown] = useState({ key: '', n: PAGE });
  const [sheet, setSheet] = useState<'domain' | 'role' | 'more' | null>(null);
  const [pick, setPick] = useState<{ key: string; id: string } | null>(libraryMemory.pick);
  const entryPane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!behindSheet) libraryMemory.search = liveKey;
  }, [behindSheet, liveKey]);
  useEffect(() => {
    libraryMemory.pick = pick;
  }, [pick]);
  const shownId = pick?.id;
  // a new entry starts at its top instead of at the scroll position of the last one
  useEffect(() => {
    if (entryPane.current) entryPane.current.scrollTop = 0;
  }, [shownId, sheetId]);
  const items = useMemo(() => (glossary.status === 'ready' ? prepare(glossary.value.terms) : []), [glossary]);

  const set = (patch: Partial<Filters>) => {
    setParams(filtersToParams({ ...filters, ...patch }), { replace: true });
  };

  if (glossary.status === 'loading') return <SkeletonBlock lines={8} className="py-6" onRetry={() => setTick((n) => n + 1)} />;
  if (glossary.status === 'failed')
    return (
      <EmptyState
        icon={<TriangleAlert />}
        title="לא הצלחנו לטעון את המילון"
        hint="בדקו את החיבור ונסו שוב."
        action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>}
      />
    );

  const { terms, domains } = glossary.value;
  const roles = rolesRes.status === 'ready' ? rolesRes.value : NO_ROLES;
  const roleDef = roles.roles.find((r) => r.id === filters.role);
  const roleMods = filters.role === 'all' ? undefined : roleModules(roleDef, roles.skills);
  if (terms.length === 0) return <EmptyState icon={<BookOpen />} title="המילון עדיין ריק" hint="המונחים מתווספים עם כל שיעור." />;

  const visible = applyFilters(items, filters, roleMods);
  const key = params.toString();
  const limit = shown.key === key ? shown.n : PAGE;
  const dirty = key !== '' && JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);
  const page = visible.slice(0, limit);
  const tools = page.filter(hasLogo);
  const concepts = page.filter((t) => !hasLogo(t));
  // a pick belongs to the filters it was made under: changing them goes back to the first entry
  const selected = (pick?.key === key ? pick.id : null) ?? sheetId ?? tools[0]?.id ?? concepts[0]?.id ?? null;
  const setSel = (id: string) => setPick({ key, id });
  const domLabel = (id: string) => domains.find((d) => d.id === id)?.he ?? id;
  const moreCount = (filters.tier !== 'all' ? 1 : 0) + (filters.inProject ? 1 : 0) + (filters.letter ? 1 : 0) + (filters.sort !== 'popular' ? 1 : 0);

  const list = (
    <div className="grid min-w-0 content-start gap-3">
      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="לא נמצא ערך שמתאים"
          hint="נסו מילה אחרת, או הסירו חלק מהסינון. אם חסר מונח, אפשר לרשום אותו במחברת הפערים."
          action={dirty ? <Button onClick={() => setParams({}, { replace: true })}>נקה סינון</Button> : undefined}
        />
      ) : (
        <>
          {tools.length > 0 && (
            <Group
              label={concepts.length > 0 ? 'כלים' : undefined}
              items={tools}
              icons={icons}
              selected={selected ?? ''}
              {...(split ? { onSelect: setSel } : {})}
            />
          )}
          {concepts.length > 0 && (
            <Group
              label={tools.length > 0 ? 'מושגים' : undefined}
              items={concepts}
              icons={icons}
              selected={selected ?? ''}
              {...(split ? { onSelect: setSel } : {})}
            />
          )}
          {visible.length > limit && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => setShown({ key, n: limit + PAGE })}>
                הצג עוד ({visible.length - limit})
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );

  const count = visible.length === terms.length ? `${terms.length} ערכים` : `${visible.length} מתוך ${terms.length} ערכים`;
  const controls = (
    <>
      <SegmentedControl
        label="סוג ערך"
        value={filters.group}
        onValueChange={(v) => set({ group: v as Filters['group'] })}
        className="max-sm:w-full"
        items={[
          { value: 'all', label: 'הכול' },
          { value: 'tools', label: 'כלים' },
          { value: 'concepts', label: 'מושגים' },
        ]}
      />
      <button type="button" aria-haspopup="dialog" onClick={() => setSheet('domain')} className={triggerCls}>
        <Layers className="size-4.5 shrink-0" aria-hidden="true" />
        <span className="truncate">
          תחום
          {filters.domains.length > 0 ? ` · ${filters.domains.length}` : ''}
        </span>
        <IconExpand open={false} className="ms-auto size-4 text-t3" />
      </button>
      <button type="button" aria-haspopup="dialog" onClick={() => setSheet('role')} className={triggerCls}>
        <Briefcase className="size-4.5 shrink-0" aria-hidden="true" />
        <span className="truncate">תפקיד{filters.role !== 'all' ? ' · 1' : ''}</span>
        <IconExpand open={false} className="ms-auto size-4 text-t3" />
      </button>
      <IconButton
        label={moreCount > 0 ? `עוד סינון (${moreCount})` : 'עוד סינון'}
        aria-haspopup="dialog"
        variant="quiet"
        onClick={() => setSheet('more')}
        className="shrink-0 bg-fill"
      >
        <SlidersHorizontal />
      </IconButton>
    </>
  );
  const chips = (roleDef || filters.domains.length > 0) && (
    <div className="flex flex-wrap items-center gap-2">
      {roleDef && (
        <button
          type="button"
          aria-label={`הסר את התפקיד ${roleDef.he}`}
          onClick={() => set({ role: 'all' })}
          className="motion-spring inline-flex min-h-8 items-center gap-1 rounded-full border-0 bg-pri-s px-3 text-sm font-semibold text-pri-ink"
        >
          {roleDef.he}
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
      {filters.domains.map((d) => (
        <button
          key={d}
          type="button"
          aria-label={`הסר את התחום ${domLabel(d)}`}
          onClick={() => set({ domains: filters.domains.filter((x) => x !== d) })}
          className="motion-spring inline-flex min-h-8 items-center gap-1 rounded-full border-0 bg-pri-s px-3 text-sm font-semibold text-pri-ink"
        >
          {domLabel(d)}
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
  return (
    // from 1024px (round 4): the title is in the top bar; the filters and the list are the inner side menu, the entry is the content, and the page is exactly the window tall
    <Page kind="split" className={cn('pb-6', split && 'lg:pb-0')}>
      {split ? (
        <>
          <h1 className="sr-only">מילון וספרייה</h1>
          <WindowPane
            contentRef={entryPane}
            contentLabel="פרטי הערך"
            contentClassName="cq entry-pane"
            menu={
              <InnerSideMenu
                id="library"
                label="סינון ורשימה"
                width="25rem"
                filters={
                  <>
                    <div className="p-1">
                      <SearchField value={filters.q} onChange={(q) => set({ q })} label="חיפוש במילון" placeholder="חיפוש מושג או כלי" className="max-w-none" />
                    </div>
                    <FilterGroup title="סוג ערך" icon={<BookOpen />} count={filters.group !== 'all' ? 1 : 0} defaultOpen>
                      <SegmentedControl
                        label="סוג ערך"
                        value={filters.group}
                        onValueChange={(v) => set({ group: v as Filters['group'] })}
                        items={[
                          { value: 'all', label: 'הכול' },
                          { value: 'tools', label: 'כלים' },
                          { value: 'concepts', label: 'מושגים' },
                        ]}
                      />
                    </FilterGroup>
                    <FilterGroup title="תחום" icon={<Layers />} count={filters.domains.length}>
                      <DomainPicker filters={filters} set={set} counts={domainCounts(items, filters, domains, roleMods)} count={visible.length} onDone={() => undefined} embedded />
                    </FilterGroup>
                    <FilterGroup title="תפקיד" icon={<Briefcase />} count={filters.role !== 'all' ? 1 : 0}>
                      <div role="group" aria-label="תפקידים" className="flex flex-wrap gap-2">
                        {roles.roles.map((r) => (
                          <Pill key={r.id} pressed={filters.role === r.id} onClick={() => set({ role: filters.role === r.id ? 'all' : r.id })}>
                            {r.he}
                          </Pill>
                        ))}
                      </div>
                    </FilterGroup>
                    <FilterGroup title="רמה, מיון ואותיות" icon={<SlidersHorizontal />} count={moreCount}>
                      <MorePicker
                        filters={filters}
                        set={set}
                        letters={letterCounts(items, filters, filters.script, roleMods)}
                        count={visible.length}
                        onDone={() => undefined}
                        reset={() => setParams({}, { replace: true })}
                        embedded
                      />
                    </FilterGroup>
                    {dirty && (
                      <button type="button" onClick={() => setParams({}, { replace: true })} className="mx-2.5 mt-1 min-h-ctl-sm justify-self-start rounded-full border-0 bg-transparent px-2 text-sm font-semibold text-pri-ink hover:bg-fill-2">
                        נקה סינון
                      </button>
                    )}
                  </>
                }
              >
                <p role="status" className="m-0 border-b border-bd px-4 py-2 text-sm text-t2 tabular-nums">
                  {count}
                </p>
                <div className="p-2">{list}</div>
              </InnerSideMenu>
            }
          >
            {selected ? <TermView id={selected} /> : null}
          </WindowPane>
        </>
      ) : (
        <>
          <PageHeader
            hideTitleOnPhone
            title="מילון וספרייה"
            lead={`${terms.length} מונחים, כלים, שפות ופורמטים, בעברית ובאנגלית.`}
            actions={<SearchField value={filters.q} onChange={(q) => set({ q })} label="חיפוש במילון" placeholder="חיפוש מושג או כלי" />}
          />
          <ListToolbar>{controls}</ListToolbar>
          <p role="status" className="text-sm text-t2 tabular-nums">
            {count}
          </p>
          {chips}
          {list}
        </>
      )}

      <Modal open={sheet === 'domain'} onOpenChange={(o) => !o && setSheet(null)} title="תחום" hideClose fit>
        <DomainPicker
          filters={filters}
          set={set}
          counts={domainCounts(items, filters, domains, roleMods)}
          count={visible.length}
          onDone={() => setSheet(null)}
        />
      </Modal>
      <Modal open={sheet === 'role'} onOpenChange={(o) => !o && setSheet(null)} title="תפקיד" hideClose fit>
        <div className="grid gap-4 pb-1">
          <SheetTop onReset={() => set({ role: 'all' })} />
          <p className="px-1 text-sm text-t2">מראה את הערכים שמופיעים בשיעורים החשובים למסלול התפקיד.</p>
          <div role="group" aria-label="תפקידים" className="flex flex-wrap gap-2">
            {roles.roles.map((r) => (
              <Pill key={r.id} pressed={filters.role === r.id} onClick={() => set({ role: filters.role === r.id ? 'all' : r.id })}>
                {r.he}
              </Pill>
            ))}
          </div>
          <DoneButton count={visible.length} onDone={() => setSheet(null)} />
        </div>
      </Modal>
      <Modal open={sheet === 'more'} onOpenChange={(o) => !o && setSheet(null)} title="עוד סינון" hideClose fit>
        <MorePicker
          filters={filters}
          set={set}
          letters={letterCounts(items, filters, filters.script, roleMods)}
          count={visible.length}
          onDone={() => setSheet(null)}
          reset={() => setParams({}, { replace: true })}
        />
      </Modal>
    </Page>
  );
}

function SheetTop({ onReset, label }: { onReset: () => void; label?: string }) {
  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={onReset}
        className="min-h-touch rounded-full border-0 bg-transparent px-2 text-base font-semibold text-pri-ink lg:min-h-ctl"
      >
        {label ?? 'איפוס'}
      </button>
    </div>
  );
}

function DoneButton({ count, onDone }: { count: number; onDone: () => void }) {
  return (
    <button
      type="button"
      onClick={onDone}
      className="motion-spring hover-lift h-touch w-full rounded-full border-0 bg-pri text-base font-semibold text-on-pri shadow-brand hover:bg-pri-2"
    >
      הצגת {count} ערכים
    </button>
  );
}

/** Several domains at once (board P-17, D-07): any entry in any chosen domain shows. */
function DomainPicker({
  filters,
  set,
  counts,
  count,
  onDone,
  embedded,
}: {
  filters: Filters;
  set: (p: Partial<Filters>) => void;
  counts: ReturnType<typeof domainCounts>;
  count: number;
  onDone: () => void;
  /** inside the desktop side menu: no reset row and no done button */
  embedded?: boolean;
}) {
  const toggle = (id: string) =>
    set({
      domains: filters.domains.includes(id) ? filters.domains.filter((d) => d !== id) : [...filters.domains, id],
    });
  return (
    <div className="grid gap-4 pb-1">
      {!embedded && <SheetTop onReset={() => set({ domains: [] })} />}
      <div role="group" aria-label="תחומים" className="flex max-h-72 flex-wrap gap-2 overflow-y-auto">
        {counts.map(([d, n]) => (
          <Pill key={d.id} pressed={filters.domains.includes(d.id)} disabled={n === 0 && !filters.domains.includes(d.id)} onClick={() => toggle(d.id)}>
            {d.he} ({n})
          </Pill>
        ))}
      </div>
      {!embedded && <DoneButton count={count} onDone={onDone} />}
    </div>
  );
}

function MorePicker({
  filters,
  set,
  letters,
  count,
  onDone,
  reset,
  embedded,
}: {
  filters: Filters;
  set: (p: Partial<Filters>) => void;
  letters: Map<string, number>;
  count: number;
  onDone: () => void;
  reset: () => void;
  embedded?: boolean;
}) {
  const list: string[] = filters.script === 'he' ? HE_LETTERS : EN_LETTERS;
  return (
    <div className="grid gap-5 pb-1">
      {!embedded && <SheetTop onReset={reset} />}
      <section className="grid gap-2">
        <h3 className="px-1 text-sm font-semibold text-t2">מיון</h3>
        <SegmentedControl
          label="מיון"
          value={filters.sort}
          onValueChange={(v) => set({ sort: v as Filters['sort'] })}
          items={[
            { value: 'popular', label: 'פופולריות' },
            { value: 'he', label: 'א-ב' },
            { value: 'en', label: 'A-Z' },
          ]}
        />
      </section>
      <section className="grid gap-2">
        <h3 className="px-1 text-sm font-semibold text-t2">רמה</h3>
        <div role="group" aria-label="רמת ערך" className="flex flex-wrap gap-2">
          {([1, 2, 3] as const).map((n) => (
            <Pill key={n} pressed={filters.tier === n} onClick={() => set({ tier: filters.tier === n ? 'all' : n })}>
              {TIER_LABEL[n]}
            </Pill>
          ))}
        </div>
      </section>
      <div className="rounded-lg bg-fill-2 px-3 font-semibold">
        <SwitchRow id="lib-in-project" label="רק מה שהפרויקט שלנו משתמש בו" checked={filters.inProject} onCheckedChange={(v) => set({ inProject: v })} />
      </div>
      <section className="grid gap-2">
        <h3 className="px-1 text-sm font-semibold text-t2">אות</h3>
        <SegmentedControl
          label="אלפבית"
          value={filters.script}
          onValueChange={(v) => set({ script: v as Script, letter: '' })}
          items={[
            { value: 'he', label: 'עברית' },
            { value: 'en', label: 'English' },
          ]}
        />
        <div role="group" aria-label={filters.script === 'he' ? 'אותיות בעברית' : 'אותיות באנגלית'} className="flex flex-wrap gap-1.5">
          {list.map((l) => {
            const n = letters.get(l) ?? 0;
            const on = filters.letter === l;
            return (
              <button
                key={l}
                type="button"
                aria-pressed={on}
                aria-label={`${l}, ${n} ערכים`}
                disabled={n === 0 && !on}
                onClick={() => set({ letter: on ? '' : l })}
                className={cn(
                  'grid min-h-touch min-w-touch place-items-center rounded-md border text-sm font-semibold lg:min-h-ctl-sm lg:min-w-ctl-sm',
                  'motion-state transition-colors disabled:opacity-35',
                  filters.script === 'en' && 'font-latin',
                  on ? 'border-transparent bg-pri-s text-pri-ink' : 'border-bd bg-s1 text-t2 hover:text-t1',
                )}
              >
                {l}
              </button>
            );
          })}
        </div>
      </section>
      {!embedded && <DoneButton count={count} onDone={onDone} />}
    </div>
  );
}
