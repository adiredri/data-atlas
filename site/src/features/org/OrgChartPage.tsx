import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronsDownUp, ChevronsUpDown, Hand, LayoutGrid, X } from 'lucide-react';
import { Button, Chip, IconButton, IsoNode, ListToolbar, Ltr, NavTile, SearchField, SegmentedControl, Sheet, cn, useDevice, usePhone, type NavTone } from '@/ui';
import { PhoneOrg } from './PhoneOrg';
import { FilterBar } from '@/ui/FilterBar';
import { Avatar } from './Avatar';
import { OrgPage } from './OrgFrame';
import { DIVISION_SHORT, OrgLayout, ShellData, divisionUi } from './OrgWindow';
import { PersonPane } from './PersonPane';
import { useOrg } from './data';
import { OrgTree } from './OrgTree';
import { PersonDetails } from './RoleCard';
import { usePanZoom } from './usePanZoom';
import { ZoomBar } from './ZoomBar';
import { chainUp, childMap, defaultExpanded, divisionDomain, expandToShow, filterPeople, visibleOrder } from './lib';
import type { OrgData, Person } from './types';

type View = 'chart' | 'list' | 'table';

const MIN_FIT = 0.8;
/** the desktop window keeps the whole chart in view down to this size; cards stay readable */
const MIN_FIT_WIN = 0.6;
/** a chart card plus its gap, in px (see OrgTree) */
const CARD_SLOT = 172;

const LEAD = 'חברת ביטוח מדומה עם עשרות דמויות. לחצו על אדם כדי לראות מה התפקיד שלו עושה ואיפה הדאטה פוגש אותו. אתם המנכ״ל, רק לחוויה.';

export default function OrgChartPage() {
  const device = useDevice();
  const phone = usePhone();
  const state = useOrg();
  // from 1024px (round 4, W5) the chart lives in a window: filters in the side menu, the chart and the person beside it
  if (device !== 'phone') {
    return state.status === 'ready' ? (
      <Chart org={state.data} win />
    ) : (
      <ShellData state={state} section="chart" title="מבנה ארגוני">
        {() => ({ content: null })}
      </ShellData>
    );
  }
  if (phone) return <PhoneOrg full={(org) => <Chart org={org} initialView="chart" />} />;
  return (
    <OrgPage wide title="תרשים הארגון" lead={LEAD}>
      {(org) => <Chart org={org} />}
    </OrgPage>
  );
}

function Chart({ org, win = false, initialView }: { org: OrgData; win?: boolean; initialView?: View }) {
  const device = useDevice();
  const [view, setView] = useState<View>(initialView ?? (device === 'phone' ? 'list' : 'chart'));
  // the desktop window opens on the data department (round 9: a 3-level tree, not a wall of small cards); the phone shows everyone
  const [divisions, setDivisions] = useState<Set<string>>(() => (device === 'phone' ? new Set() : new Set(['data'])));
  const [query, setQuery] = useState('');
  // the window shows a department as its own tree: its head is the top, whoever they report to outside the chosen departments is left out
  const scoped = useMemo<Person[]>(() => {
    if (!win || divisions.size === 0) return org.people;
    const inside = new Set(org.people.filter((p) => divisions.has(org.roles.get(p.role)?.division ?? '')).map((p) => p.id));
    const tops = org.people.filter((p) => inside.has(p.id) && (!p.reports_to || !inside.has(p.reports_to)));
    // one department: its head is the top; people embedded from elsewhere (analysts who sit in a product team) hang under the head
    const head = divisions.size === 1 ? tops.reduce<Person | undefined>((best, p) => (!best || chainUp(org.personById, p.id).length < chainUp(org.personById, best.id).length ? p : best), undefined) : undefined;
    return org.people
      .filter((p) => inside.has(p.id))
      .map((p) => (p.reports_to && !inside.has(p.reports_to) ? { ...p, reports_to: head && head.id !== p.id ? head.id : null } : p));
  }, [win, divisions, org.people, org.roles, org.personById]);
  const kids = useMemo(() => childMap(scoped), [scoped]);
  const [open, setOpen] = useState<Set<string>>(() => defaultExpanded(kids, win ? 2 : 1));
  const [selected, setSelected] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string>(() => kids.get(null)?.[0]?.id ?? '');

  const roleDivision = (role: string) => org.roles.get(role)?.division;
  const roleText = (role: string) => {
    const r = org.roles.get(role);
    return r ? `${r.he} ${r.en} ${org.divisionById.get(r.division)?.he ?? ''}` : role;
  };
  const filter = useMemo(
    () => filterPeople(org.people, org.personById, (r) => org.roles.get(r)?.division, roleText, win ? new Set() : divisions, query),
    // roleText only reads org
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [org, divisions, query, win],
  );
  const expanded = useMemo(() => {
    if (!filter) return open;
    return new Set([...open, ...expandToShow(org.personById, filter.match)]);
  }, [open, filter, org.personById]);
  const order = useMemo(() => visibleOrder(kids, expanded, filter?.show ?? null), [kids, expanded, filter]);
  const person = selected ? org.personById.get(selected) : undefined;
  const chart = view === 'chart';
  const { setBox, setContent, sizerStyle, contentStyle, ready, layout, scale, zoomIn, zoomOut, actualSize, fit, onKeyDown, reveal, keepInPlace } = usePanZoom({ enabled: chart, minAuto: win ? MIN_FIT_WIN : MIN_FIT, grow: win, resetKey: `${view}:${[...divisions].sort().join()}` });
  const scroller = useRef<HTMLDivElement | null>(null);
  const boxRef = useCallback(
    (el: HTMLDivElement | null) => {
      scroller.current = el;
      setBox(el);
    },
    [setBox],
  );
  const chipRow = useRef<HTMLDivElement>(null);
  // the window opens on as many levels as stay readable: 3 when the third row fits the box, else 2
  useEffect(() => {
    if (!win) return;
    const box = scroller.current?.clientWidth ?? 0;
    // the chart's width in cards when `depth` levels are open: a node is as wide as its open children together
    const cards = (id: string, left: number): number => {
      const sub = left > 0 ? (kids.get(id) ?? []) : [];
      return sub.length ? sub.reduce((n, k) => n + cards(k.id, left - 1), 0) : 1;
    };
    const widest = (levels: number) => (kids.get(null) ?? []).reduce((n, r) => n + cards(r.id, levels - 1), 0);
    setOpen(defaultExpanded(kids, box > 0 && widest(3) * CARD_SLOT <= box * 1.15 ? 2 : 1));
  }, [kids, win]);
  // the view opens, or the chosen person or departments change: bring that card (or the top person) to the middle
  const top = selected ?? order[0] ?? '';
  const centring = useRef(true);
  useEffect(() => {
    centring.current = true;
    if (ready) reveal(top, true);
    // not on every open or close of a branch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, divisions, view, ready, reveal]);
  // the new chart is measured a moment later: keep the card in the middle until the reader moves, zooms or opens something
  useEffect(() => {
    if (ready && centring.current) reveal(top, true);
  }, [layout, ready, reveal, top]);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const stop = () => {
      centring.current = false;
    };
    const on = ['wheel', 'pointerdown', 'touchstart', 'keydown'] as const;
    on.forEach((n) => box.addEventListener(n, stop, { passive: true }));
    return () => on.forEach((n) => box.removeEventListener(n, stop));
  }, [ready, view]);

  const toggleDivision = (id: string) =>
    setDivisions((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleOpen = (id: string) => {
    centring.current = false;
    keepInPlace(id);
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const hasKids = new Set(scoped.filter((p) => p.reports_to).map((p) => p.reports_to as string));
  const shown = filter ? filter.match.size : scoped.length;
  const anyFilter = divisions.size > 0 || query.trim() !== '';
  const clear = () => {
    setDivisions(new Set());
    setQuery('');
  };

  const chartBody = (
    <>
      {view === 'table' ? (
        <PeopleTable org={org} ids={filter ? filter.match : null} onSelect={setSelected} selected={selected} />
      ) : order.length === 0 ? (
        <p className="p-4 text-sm text-t2">אף אחד לא מתאים לסינון. נסו להסיר אגף או לשנות את החיפוש.</p>
      ) : (
        // one markup for both chart layouts: the sizer takes the room of the scaled chart, the chart inside is scaled
        // no transition: the reduced-motion rule gives every element a 0.01ms one, and a size read in the same frame would be the old one
        <div style={sizerStyle} className={cn(chart && 'relative mx-auto transition-none')}>
          <div ref={setContent} style={contentStyle} className={chart ? 'w-max transition-none' : 'min-w-0'}>
            <OrgTree
              layout={view === 'chart' ? 'chart' : 'list'}
              kidsOf={kids}
              order={order}
              roles={org.roles}
              divisions={org.divisionById}
              expanded={expanded}
              onToggle={toggleOpen}
              selectedId={selected}
              onSelect={(id) => {
                setSelected(id);
                setFocusId(id);
              }}
              focusId={order.includes(focusId) ? focusId : (order[0] ?? '')}
              setFocusId={setFocusId}
              match={filter?.match ?? null}
              show={filter?.show ?? null}
            />
          </div>
        </div>
      )}
    </>
  );
  // focus moved by the arrow keys or Tab: the card comes into the box
  const onChartFocus = (e: FocusEvent<HTMLDivElement>) => {
    const id = e.target.getAttribute('data-org-id');
    if (chart && id && e.target.matches(':focus-visible')) reveal(id);
  };
  const sheet = device !== 'desktop' && (
    <Sheet open={Boolean(person)} onOpenChange={(o) => !o && setSelected(null)} title={person?.name_he ?? 'פרטי האדם'} hideTitle detents={['half', 'full']}>
      {person && <PersonDetails person={person} org={org} onSelect={setSelected} />}
    </Sheet>
  );

  if (win) {
    const deptChip = (key: string, on: boolean, onClick: () => void, label: ReactNode, icon: ReactNode, tone: NavTone) => (
      <button
        key={key}
        type="button"
        aria-pressed={on}
        onClick={onClick}
        className={cn(
          'motion-state inline-flex h-8 shrink-0 items-center gap-1.5 rounded-sm border ps-1.5 pe-2 text-sm whitespace-nowrap transition-colors',
          on ? 'border-transparent bg-pri-s font-semibold text-pri-ink ring-2 ring-inset ring-pri' : 'border-bd bg-s1 font-medium text-t1 hover:bg-fill-2',
        )}
      >
        <NavTile tone={tone} className="size-5 rounded-sm [&_svg]:size-3">{icon}</NavTile>
        {label}
      </button>
    );
    const deptBar = (
      <FilterBar
        id="org-depts"
        label="אגפים"
        count={divisions.size}
        onClear={() => setDivisions(new Set())}
        summary={divisions.size ? org.divisions.filter((d) => divisions.has(d.slug)).map((d) => d.he).join(' · ') : undefined}
        end={
          <>
            <span className="text-sm whitespace-nowrap text-t2 tabular-nums">{`${shown} מתוך ${org.people.length}`}</span>
            <IconButton label="עוד אגפים" size="sm" onClick={() => chipRow.current?.scrollBy({ left: -240, behavior: 'smooth' })}><ChevronLeft /></IconButton>
          </>
        }
      >
        <div role="group" aria-label="אגפים" ref={chipRow} className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {deptChip('all', divisions.size === 0, () => setDivisions(new Set()), 'הכול', <LayoutGrid />, 'navy')}
          {org.divisions.map((d) =>
            deptChip(d.slug, divisions.has(d.slug), () => toggleDivision(d.slug), DIVISION_SHORT[d.slug] ?? <DivisionName name={d.he} />, divisionUi(d.slug).icon, divisionUi(d.slug).tone),
          )}
        </div>
      </FilterBar>
    );
    return (
      <OrgLayout section="chart" title="מבנה ארגוני" contentLabel="תרשים הארגון" filters={deptBar} bare contentClassName="lg:overflow-hidden">
        <div className="flex h-full min-h-0 min-w-0 gap-3 max-lg:flex-col" data-org-layout>
          <section aria-label="תרשים הארגון" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-bd bg-s1 shadow-1">
            <div
              ref={boxRef}
              onKeyDown={onKeyDown}
              onFocus={onChartFocus}
              // on a big monitor the chart sits in the middle of the window, not at its top (auto margins never cut off a chart that does not fit)
              className={cn(chart && 'org-dots org-pan min-[2200px]:flex min-[2200px]:flex-col min-[2200px]:[&>*]:my-auto min-[2200px]:[&>*]:shrink-0', 'scroll-start m-3 min-h-0 flex-1 overflow-auto rounded-md border border-bd bg-s2 p-3')}
            >
              {chartBody}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3">
              {/* at the start corner: the floating "something is missing" button rests on the other one */}
              {chart && <ZoomBar scale={scale} zoomIn={zoomIn} zoomOut={zoomOut} actualSize={actualSize} fit={fit} />}
              <p className="m-0 flex min-w-0 flex-1 items-center justify-center gap-2 text-sm text-t2">
                <Hand aria-hidden="true" className="size-4 shrink-0" /> גררו להזזה, גלגלת לזום, לחיצה על אדם פותחת את כרטיס התפקיד
              </p>
            </div>
          </section>
          {device === 'desktop' && person && <PersonPane person={person} org={org} onSelect={setSelected} onClose={() => setSelected(null)} />}
        </div>
        {sheet}
      </OrgLayout>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="grid gap-3">
        <ListToolbar count={`${shown} מתוך ${org.people.length} אנשים`}>
          <SearchField value={query} onChange={setQuery} placeholder="חיפוש לפי שם או תפקיד" label="חיפוש לפי שם או תפקיד" className="min-w-0 flex-1 sm:flex-none sm:basis-80" />
          <SegmentedControl
            label="תצוגה"
            value={view}
            onValueChange={(v) => setView(v as View)}
            items={[
              { value: 'chart', label: 'תרשים' },
              { value: 'list', label: 'רשימה' },
              { value: 'table', label: 'טבלה' },
            ]}
          />
          {view !== 'table' && (
            <>
              <Button variant="quiet" size="sm" onClick={() => setOpen(new Set(hasKids))} icon={<ChevronsUpDown />}>פתח הכול</Button>
              <Button variant="quiet" size="sm" onClick={() => setOpen(defaultExpanded(kids))} icon={<ChevronsDownUp />}>סגור</Button>
            </>
          )}
          {anyFilter && <Button variant="quiet" size="sm" onClick={clear} icon={<X />}>נקה סינון</Button>}
        </ListToolbar>
        <ul className="m-0 -mx-4 flex list-none gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden" aria-label="אגפים">
          {org.divisions.map((d) => {
            const on = divisions.has(d.slug);
            const count = org.people.filter((p) => roleDivision(p.role) === d.slug).length;
            return (
              <li key={d.slug} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleDivision(d.slug)}
                  className={cn(
                    'motion-state inline-flex min-h-touch items-center gap-1.5 rounded-md border px-3 text-sm font-semibold whitespace-nowrap transition-colors lg:min-h-ctl-sm',
                    on ? 'border-transparent bg-pri-s text-pri-ink' : 'border-bd bg-s1 text-t2 hover:text-t1',
                  )}
                >
                  <Chip domain={divisionDomain(d.slug)} className="border-0 bg-transparent px-0 py-0"><DivisionName name={d.he} /></Chip>
                  <span className="text-xs text-t2 tabular-nums">{count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4', device === 'desktop' && person && 'lg:grid-cols-[minmax(0,1fr)_var(--container-aside)]')} data-org-layout>
        <div className="grid min-w-0 gap-2">
          <div
            ref={boxRef}
            onKeyDown={onKeyDown}
            onFocus={onChartFocus}
            className={cn('min-w-0 overflow-x-auto rounded-lg border border-bd bg-s2 p-3', chart && 'org-pan max-h-[70dvh] overflow-y-auto')}
          >
            {chartBody}
          </div>
          {chart && <ZoomBar scale={scale} zoomIn={zoomIn} zoomOut={zoomOut} actualSize={actualSize} fit={fit} className="justify-self-start" />}
        </div>
        {device === 'desktop' && person && (
          <aside aria-label="פרטי האדם" tabIndex={0} className="sticky top-4 hidden max-h-sheet-full overflow-y-auto rounded-lg border border-bd bg-s1 p-4 lg:block">
            <div className="mb-2 flex justify-end">
              <IconButton label="סגירת הפרטים" size="sm" onClick={() => setSelected(null)}><X /></IconButton>
            </div>
            <PersonDetails person={person} org={org} onSelect={setSelected} />
          </aside>
        )}
      </div>

      {sheet}
    </div>
  );
}

/** A division name such as "הנדסה (R&D)": the bracketed Latin part stays one left-to-right unit, brackets inside. */
function DivisionName({ name }: { name: string }) {
  return (
    <>
      {name.split(/(\([^)]*[A-Za-z][^)]*\))/).map((part, i) =>
        /^\(.*[A-Za-z].*\)$/.test(part) ? <Ltr key={i}>{part}</Ltr> : <IsoNode key={i}>{part}</IsoNode>,
      )}
    </>
  );
}

function PeopleTable({ org, ids, selected, onSelect }: { org: OrgData; ids: ReadonlySet<string> | null; selected: string | null; onSelect: (id: string) => void }) {
  const rows = org.people.filter((p) => !ids || ids.has(p.id));
  return (
    <table className="w-full min-w-0 border-collapse text-sm">
      <caption className="sr-only">כל האנשים בארגון, עם תפקיד, אגף ומי הממונה</caption>
      <thead>
        <tr className="text-start text-t2">
          <th scope="col" className="p-2 text-start font-semibold">שם</th>
          <th scope="col" className="p-2 text-start font-semibold">תפקיד</th>
          <th scope="col" className="p-2 text-start font-semibold">אגף</th>
          <th scope="col" className="p-2 text-start font-semibold">מדווח ל</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => {
          const role = org.roles.get(p.role);
          const boss = p.reports_to ? org.personById.get(p.reports_to) : undefined;
          return (
            <tr key={p.id} className={cn('border-t border-bd', selected === p.id && 'bg-pri-s')}>
              <th scope="row" className="p-2 text-start font-semibold">
                <button type="button" onClick={() => onSelect(p.id)} className="inline-flex items-center gap-2 text-start text-pri-ink">
                  <Avatar person={p} division={role?.division ?? 'exec'} size="sm" />
                  <IsoNode>{p.name_he}</IsoNode>
                </button>
              </th>
              <td className="p-2"><IsoNode>{role?.he ?? p.role}</IsoNode></td>
              <td className="p-2"><IsoNode>{role ? (org.divisionById.get(role.division)?.he ?? '') : ''}</IsoNode></td>
              <td className="p-2"><IsoNode>{boss?.name_he ?? 'ללא'}</IsoNode></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
