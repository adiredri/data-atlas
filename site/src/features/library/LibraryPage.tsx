import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookOpen, Layers, LayoutGrid, SearchX, SlidersHorizontal, Sparkles, Star, Bookmark, TriangleAlert, X } from 'lucide-react';
import { loadRoles } from '@/features/progress/lib/content';
import {
  AppLink,
  Button,
  EmptyState,
  IsoNode,
  ListToolbar,
  Modal,
  Page,
  PageHeader,
  SearchField,
  SegmentedControl,
  SkeletonBlock,
  useDevice,
  usePhone,
} from '@/ui';
import { cn } from '@/ui/cn';
import { FilterBar } from '@/ui/FilterBar';
import { CardRow } from '@/ui/IconCard';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import './library.css';
import { loadDomains, loadGlossary } from './data';
import { DOMAIN_GLYPH, EntryMark } from './EntryMark';
import { EntryRow } from './EntryRow';
import { useIcons } from './icons';
import { Box, DomainCard, LibraryRail, NOTEBOOK_ROW, StatTile, type CategoryRow } from './LibraryParts';
import { useSaved } from './saved';
import { libraryMemory } from './memory';
import { PhoneLibrary } from './PhoneLibrary';
import {
  applyFilters,
  DEFAULT_FILTERS,
  domainCounts,
  filtersFromParams,
  filtersToParams,
  LETTER_RANGES,
  hasLogo,
  KIND_LABEL,
  letterCounts,
  prepare,
  roleModules,
  TIER_LABEL,
  type Filters,
} from './model';
import { TermView } from './TermPage';
import type { GlossaryTerm } from './types';
import { useAsync } from './useAsync';
import { LibraryBarFilters, LibraryFilterSheet, SORT_LABEL } from './LibraryFilters';

const PAGE = 80;
const NO_ROLES = { id: 'roles' as const, skills: [], roles: [] };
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
  const phone = usePhone();
  const split = device !== 'phone';
  const [live, setParams] = useSearchParams();
  const behindSheet = sheetId !== undefined;
  const liveKey = live.toString();
  const params = useMemo(() => (behindSheet ? new URLSearchParams(libraryMemory.search) : live), [behindSheet, liveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const [shown, setShown] = useState({ key: '', n: PAGE });
  const [sheet, setSheet] = useState(false);
  const [pick, setPick] = useState<{ key: string; id: string } | null>(libraryMemory.pick);
  const entryPane = useRef<HTMLDivElement>(null);
  const savedIds = useSaved();
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  // "browse all": the first screen of the library is a home; any filter, a search or a pick leaves it, and this button does too
  const [browse, setBrowse] = useState(false);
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
  const source = glossary.status === 'ready' ? glossary.value.terms : undefined;
  const items = useMemo(() => (source ? prepare(source) : []), [source]);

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

  if (phone)
    return (
      <PhoneLibrary
        items={items}
        terms={terms}
        domains={domains}
        roles={roles.roles}
        roleMods={roleMods}
        savedSet={savedSet}
        icons={icons}
        filters={filters}
        paramsKey={params.toString()}
        set={set}
        setParams={(p) => setParams(p, { replace: true })}
      />
    );

  const base = applyFilters(items, { ...filters, domains: [] }, roleMods, savedSet);
  const visible = filters.domains.length ? base.filter((t) => filters.domains.some((d) => t.domains.includes(d))) : base;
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

  const activeCategory = filters.domains.length === 1 ? (filters.domains[0] ?? 'all') : 'all';
  const dcounts = new Map<string, number>();
  for (const t of base) for (const d of t.domains) dcounts.set(d, (dcounts.get(d) ?? 0) + 1);
  const categories: CategoryRow[] = [
    {
      id: 'all',
      label: 'כל המונחים',
      count: base.length,
      icon: <LayoutGrid />,
      tone: 'navy',
    },
    ...domains.map((d) => ({
      id: d.id,
      label: d.he,
      count: dcounts.get(d.id) ?? 0,
      glyph: d.id,
    })),
  ];
  const pickCategory = (id: string) => {
    setBrowse(id === 'all' ? false : true);
    set({ domains: id === 'all' ? [] : [id] });
  };
  // what the sheet and the bar's badge count: every filter that is set (the search text is one on the bar; the sheet has none)
  const setCount = [filters.letter !== '', filters.tier !== 'all', filters.kind !== 'all', filters.role !== 'all', filters.saved, filters.inProject, filters.group === 'tools', filters.domains.length > 0, filters.sort !== 'popular'].filter(Boolean).length;
  const activeCount = setCount + (filters.q.trim() !== '' ? 1 : 0);
  const domainOptions = domainCounts(items, filters, domains, roleMods, savedSet).map(([d, n]) => ({ value: d.id, label: d.he, count: n }));
  const summary = [
    filters.domains.length ? filters.domains.map(domLabel).join(', ') : '',
    filters.letter && (LETTER_RANGES.find((r) => r.id === filters.letter)?.label ?? filters.letter),
    filters.tier !== 'all' ? TIER_LABEL[filters.tier] : '',
    filters.kind !== 'all' ? KIND_LABEL[filters.kind] : '',
    roleDef?.he ?? '',
    filters.sort !== 'popular' ? `מיון: ${SORT_LABEL[filters.sort]}` : '',
    filters.saved ? 'שמורים' : '',
    filters.inProject ? 'בפרויקט' : '',
    filters.group === 'tools' ? 'עם לוגו' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const home = split && !sheetId && !browse && !(pick?.key === key) && activeCount === 0;
  const railItems: RailItem[] = page.map((t) => ({
    id: t.id,
    label: hasLogo(t) ? t.en : t.he,
    sub: t.short,
    bareIcon: true,
    icon: <EntryMark term={t} icon={t.icon ? icons[t.icon] : undefined} size="sm" solid className="rounded-sm" />,
  }));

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
      <Button variant="secondary" aria-haspopup="dialog" onClick={() => setSheet(true)} icon={<SlidersHorizontal className="size-4.5" aria-hidden="true" />} className="max-sm:w-full">
        {setCount > 0 ? `סינון (${setCount})` : 'סינון'}
      </Button>
    </>
  );
  const chips = (roleDef || filters.domains.length > 0) && (
    <div className="flex flex-wrap items-center gap-2">
      {roleDef && (
        <button
          type="button"
          aria-label={`הסר את התפקיד ${roleDef.he}`}
          onClick={() => set({ role: 'all' })}
          className="motion-spring inline-flex min-h-8 items-center gap-1 rounded-md border-0 bg-pri-s px-3 text-sm font-semibold text-pri-ink"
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
          className="motion-spring inline-flex min-h-8 items-center gap-1 rounded-md border-0 bg-pri-s px-3 text-sm font-semibold text-pri-ink"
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
          <RailPane
            {...(home ? { contentRef: entryPane } : {})}
            contentLabel="המילון"
            bare={!home}
            contentClassName={home ? 'cq' : 'lg:overflow-hidden'}
            menu={<LibraryRail categories={categories} activeId={activeCategory} onPick={pickCategory} extra={[NOTEBOOK_ROW]} />}
            filters={
              <FilterBar
                id="library"
                layout="wrap"
                label="סינון המילון"
                count={activeCount}
                summary={summary || undefined}
                onClear={() => (setBrowse(false), setParams({}, { replace: true }))}
                end={<span role="status" className="px-1 text-sm text-t2 tabular-nums">{count}</span>}
              >
                <LibraryBarFilters filters={filters} set={set} domainOptions={domainOptions} roles={roles.roles} />
              </FilterBar>
            }
          >
            {home ? (
              <LibraryHome terms={terms} domains={domains} savedCount={savedIds.length} onBrowse={() => setBrowse(true)} />
            ) : (
              <div className="flex h-full min-h-0 min-w-0 gap-3">
                <ListRail
                  id="library-terms"
                  label="רשימת ערכים"
                  width="17.5rem"
                  wrapLabels
                  className="lib-terms"
                  items={railItems}
                  activeId={selected ?? undefined}
                  onSelect={setSel}
                  empty={
                    <span className="grid justify-items-center gap-2">
                      <SearchX aria-hidden="true" className="size-6" />
                      לא נמצא ערך שמתאים
                    </span>
                  }
                  footer={
                    visible.length > limit ? (
                      <Button variant="outline" size="sm" onClick={() => setShown({ key, n: limit + PAGE })} className="justify-self-center">
                        הצג עוד ({visible.length - limit})
                      </Button>
                    ) : undefined
                  }
                />
                <div
                  ref={entryPane}
                  role="region"
                  aria-label="פרטי הערך"
                  className="cq entry-pane scroll-start min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain rounded-lg border border-bd bg-s1 p-3 shadow-1 [--entry-bg:var(--s1)]"
                >
                  {selected ? (
                    <TermView id={selected} />
                  ) : (
                    <EmptyState icon={<SearchX />} title="לא נמצא ערך שמתאים" hint="נסו מילה אחרת, או הסירו חלק מהסינון." />
                  )}
                </div>
              </div>
            )}
          </RailPane>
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

      <Modal open={sheet} onOpenChange={setSheet} title="סינון" hideClose fit>
        <div className="grid gap-4">
          <SheetTop onReset={() => setParams(filters.q ? filtersToParams({ ...DEFAULT_FILTERS, q: filters.q }) : {}, { replace: true })} />
          <LibraryFilterSheet
            filters={filters}
            set={set}
            domainOptions={domainOptions}
            roles={roles.roles}
            letters={letterCounts(items, filters, filters.script, roleMods)}
          />
          <DoneButton count={visible.length} onDone={() => setSheet(false)} />
        </div>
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
        className="min-h-touch rounded-md border-0 bg-transparent px-2 text-base font-semibold text-pri-ink lg:min-h-ctl"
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
      className="motion-spring hover-lift h-touch w-full rounded-lg border-0 bg-pri text-base font-semibold text-on-pri shadow-brand hover:bg-pri-2"
    >
      הצגת {count} ערכים
    </button>
  );
}

const HOME_TONES = ['orange', 'yellow', 'teal', 'blue', 'purple', 'indigo', 'pink', 'green', 'red'] as const;

/** The library before a category is chosen (round 8): a row of numbers, the domains as cards, and what was added last. */
function LibraryHome({ terms, domains, savedCount, onBrowse }: { terms: GlossaryTerm[]; domains: Array<{ id: string; he: string }>; savedCount: number; onBrowse: () => void }) {
  const counts = new Map<string, number>();
  for (const t of terms) for (const d of t.domains) counts.set(d, (counts.get(d) ?? 0) + 1);
  const recent = useMemo(() => {
    const dated = terms.filter((t) => t.verified).sort((a, b) => (b.verified ?? '').localeCompare(a.verified ?? '') || a.en.localeCompare(b.en));
    return (dated.length >= 8 ? dated : [...terms].reverse()).slice(0, 14);
  }, [terms]);
  return (
    <div className="grid min-w-0 content-start gap-3">
      <CardRow min="9rem" label="המילון במספרים">
        <StatTile value={terms.length.toLocaleString('en-US')} label="מונחים" icon={<LayoutGrid />} tone="gray" />
        <StatTile value={terms.filter(hasLogo).length} label="עם לוגו" icon={<Star />} tone="yellow" />
        <StatTile value={terms.filter((t) => t.in_project).length} label="בפרויקט שלנו" icon={<Layers />} tone="teal" />
        <StatTile value={savedCount} label="שמרתי" icon={<Bookmark />} tone="blue" />
      </CardRow>
      <Box
        title="לפי תחום"
        icon={<LayoutGrid />}
        actions={
          <Button size="sm" variant="outline" onClick={onBrowse}>
            לכל המונחים
          </Button>
        }
      >
        <div className="flex flex-wrap gap-3">
          {domains.map((d, i) => {
            const Glyph = DOMAIN_GLYPH[d.id];
            return (
              <DomainCard
                key={d.id}
                to={`/library?d=${d.id}`}
                tone={HOME_TONES[i % HOME_TONES.length] ?? 'orange'}
                icon={Glyph ? <Glyph /> : <BookOpen />}
                title={d.he}
                count={counts.get(d.id) ?? 0}
              />
            );
          })}
        </div>
      </Box>
      <Box title="נוספו לאחרונה" icon={<Sparkles />}>
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {recent.map((t) => (
            <li key={t.id}>
              <AppLink to={`/term/${t.id}`} className="inline-flex min-h-ctl-sm items-center rounded-sm border border-bd bg-s1 px-2.5 text-sm font-medium text-t1 no-underline transition-colors hover:bg-fill-2">
                <IsoNode>{hasLogo(t) ? t.en : t.he}</IsoNode>
              </AppLink>
            </li>
          ))}
        </ul>
      </Box>
    </div>
  );
}
