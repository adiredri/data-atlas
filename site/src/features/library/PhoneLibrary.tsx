import { memo, useMemo, useState } from 'react';
import { SearchX } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, SearchField, SegmentedControl } from '@/ui';
import { FilterBar } from '@/ui/FilterBar';
import { EntryRow } from './EntryRow';
import { Fold } from './Fold';
import type { IconMap } from './icons';
import { LibraryFilterSheet, type LibraryFilterData } from './LibraryFilters';
import { NOTEBOOK_ROW } from './LibraryParts';
import { applyFilters, DEFAULT_FILTERS, domainCounts, filtersToParams, hasLogo, letterCounts, type Filters, type prepare } from './model';
import type { GlossaryDomain, GlossaryTerm } from './types';
import { useOwnTopRow } from './usePhoneBar';

const PAGE = 80;

/** Memoized: a return to the tab re-runs the page's effects, and the rows must not be rendered again for that. */
const Rows = memo(function Rows({ label, items, icons }: { label?: string; items: GlossaryTerm[]; icons: IconMap }) {
  return (
    <section aria-label={label} className="grid gap-1.5">
      {label && <h2 className="m-0 px-1 text-sm font-semibold text-t2">{label}</h2>}
      <ul className="piano-list m-0 grid list-none overflow-hidden rounded-lg border border-bd bg-s1 p-0">
        {items.map((t) => (
          <li key={t.id} className="min-w-0 border-b border-bd last:border-b-0">
            <EntryRow term={t} icons={icons} />
          </li>
        ))}
      </ul>
    </section>
  );
});

interface Props {
  items: ReturnType<typeof prepare>;
  terms: GlossaryTerm[];
  domains: GlossaryDomain[];
  roles: LibraryFilterData['roles'];
  roleMods: Set<string> | undefined;
  savedSet: Set<string>;
  icons: IconMap;
  filters: Filters;
  /** the address's query: the identity of the filters */
  paramsKey: string;
  set: (patch: Partial<Filters>) => void;
  setParams: (p: URLSearchParams | Record<string, string>) => void;
}

/**
 * The library on a phone (ADR 0038): one row with the search and the filter button, the four kinds of list, and compact rows. Every other
 * filter, the notebook of missing terms and what was added last are in the sheet.
 */
export function PhoneLibrary({ items, terms, domains, roles, roleMods, savedSet, icons, filters, paramsKey, set, setParams }: Props) {
  useOwnTopRow();
  const total = terms.length;
  const [shown, setShown] = useState({ key: '', n: PAGE });
  const limit = shown.key === paramsKey ? shown.n : PAGE;
  const modsKey = roleMods ? [...roleMods].join() : '';
  // roleMods is a new set on every render: its content is the dependency
  const visible = useMemo(() => applyFilters(items, filters, roleMods, savedSet), [items, filters, modsKey, savedSet]); // eslint-disable-line react-hooks/exhaustive-deps
  const { tools, concepts } = useMemo(() => {
    const page = visible.slice(0, limit);
    return { tools: page.filter(hasLogo), concepts: page.filter((t) => !hasLogo(t)) };
  }, [visible, limit]);

  const view = filters.saved ? 'saved' : filters.group;
  // the kinds of list are on the screen itself, so only what is set in the sheet counts on the button
  const count = [filters.letter !== '', filters.tier !== 'all', filters.kind !== 'all', filters.role !== 'all', filters.inProject, filters.domains.length > 0, filters.sort !== 'popular'].filter(Boolean).length;
  const reset = () => setParams(filtersToParams({ ...DEFAULT_FILTERS, q: filters.q, group: filters.group, saved: filters.saved }));

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2 pb-2">
      <h1 className="sr-only">מילון וספרייה</h1>
      <div className="sticky top-0 z-20 -mx-4 grid gap-2 bg-bg px-4 pt-[calc(var(--safe-top)+var(--spacing)*2)] pb-1">
        <FilterBar
          id="library"
          label="סינון המילון"
          count={count}
          onClear={reset}
          showLabel={`הצגת ${visible.length} ערכים`}
          search={<SearchField value={filters.q} onChange={(q) => set({ q })} label="חיפוש במילון" placeholder={`חיפוש ב-${total.toLocaleString('en-US')} ערכים`} />}
        >
          <LibraryFilterSheet pills filters={filters} set={set} domainOptions={domainCounts(items, filters, domains, roleMods, savedSet).map(([d, n]) => ({ value: d.id, label: d.he, count: n }))} roles={roles} letters={letterCounts(items, filters, filters.script, roleMods)} />
          <SheetExtras terms={terms} />
        </FilterBar>
        <SegmentedControl
          label="סוג ערך"
          value={view}
          onValueChange={(v) => set(v === 'saved' ? { saved: true, group: 'all' } : { saved: false, group: v as Filters['group'] })}
          className="phone:grid phone:w-full"
          items={[
            { value: 'all', label: 'הכול' },
            { value: 'tools', label: 'כלים' },
            { value: 'concepts', label: 'מושגים' },
            { value: 'saved', label: 'שמורים' },
          ]}
        />
      </div>
      <p role="status" className="sr-only">
        {visible.length === total ? `${total} ערכים` : `${visible.length} מתוך ${total} ערכים`}
      </p>
      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="לא נמצא ערך שמתאים"
          hint="נסו מילה אחרת, או הסירו חלק מהסינון. אם חסר מונח, אפשר לרשום אותו במחברת הפערים."
          action={paramsKey ? <Button onClick={() => setParams({})}>נקה סינון</Button> : undefined}
        />
      ) : (
        <>
          {tools.length > 0 && <Rows label={concepts.length > 0 ? 'כלים' : undefined} items={tools} icons={icons} />}
          {concepts.length > 0 && <Rows label={tools.length > 0 ? 'מושגים' : undefined} items={concepts} icons={icons} />}
          {visible.length > limit && (
            <Button variant="secondary" onClick={() => setShown({ key: paramsKey, n: limit + PAGE })}>
              הצג עוד ({visible.length - limit})
            </Button>
          )}
        </>
      )}
    </div>
  );
}

/** What the desktop library shows beside its filters: the notebook of missing terms and the entries checked last. */
function SheetExtras({ terms }: { terms: GlossaryTerm[] }) {
  const recent = useMemo(() => {
    const dated = terms.filter((t) => t.verified).sort((a, b) => (b.verified ?? '').localeCompare(a.verified ?? '') || a.en.localeCompare(b.en));
    return (dated.length >= 8 ? dated : [...terms].reverse()).slice(0, 14);
  }, [terms]);
  return (
    <>
      <Fold title="נוספו לאחרונה">
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {recent.map((t) => (
            <li key={t.id}>
              <AppLink to={`/term/${t.id}`} className="inline-flex min-h-touch items-center rounded-md border border-bd bg-s1 px-3 text-sm font-semibold text-t1 no-underline">
                <IsoNode>{hasLogo(t) ? t.en : t.he}</IsoNode>
              </AppLink>
            </li>
          ))}
        </ul>
      </Fold>
      <AppLink to={NOTEBOOK_ROW.to} className="flex min-h-touch items-center gap-2.5 rounded-lg border border-bd bg-s1 px-3 font-semibold text-t1 no-underline [&_svg]:size-4.5">
        {NOTEBOOK_ROW.icon}
        {NOTEBOOK_ROW.label}
      </AppLink>
    </>
  );
}
