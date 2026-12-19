import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronsDownUp, ChevronsUpDown, Layers, Maximize2, Minimize2, Network, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button, Chip, IconButton, IsoNode, ListToolbar, Ltr, SearchField, SegmentedControl, Sheet, cn, useDevice } from '@/ui';
import { Avatar } from './Avatar';
import { OrgPage } from './OrgFrame';
import { OrgShell, ShellData } from './OrgWindow';
import { FilterGroup } from '@/ui/InnerSideMenu';
import { Panel } from '@/ui/Panel';
import { useOrg } from './data';
import { OrgTree } from './OrgTree';
import { PersonDetails } from './RoleCard';
import { childMap, defaultExpanded, divisionDomain, expandToShow, filterPeople, visibleOrder } from './lib';
import type { OrgData } from './types';

type View = 'chart' | 'list' | 'table';

const MIN_FIT = 0.8;
/** the desktop window keeps the whole chart in view down to this size; cards stay readable */
const MIN_FIT_WIN = 0.6;

const LEAD = 'חברת ביטוח מדומה עם 54 דמויות. לחצו על אדם כדי לראות מה התפקיד שלו עושה ואיפה הדאטה פוגש אותו. אתם המנכ״ל, רק לחוויה.';

export default function OrgChartPage() {
  const device = useDevice();
  const state = useOrg();
  // from 1024px (round 4, W5) the chart lives in a window: filters in the side menu, the chart and the person beside it
  if (device !== 'phone') {
    return state.status === 'ready' ? (
      <Chart org={state.data} win />
    ) : (
      <ShellData state={state} section="chart" title="תרשים הארגון" lead={LEAD}>
        {() => ({ content: null })}
      </ShellData>
    );
  }
  return (
    <OrgPage wide title="תרשים הארגון" lead={LEAD}>
      {(org) => <Chart org={org} />}
    </OrgPage>
  );
}

function Chart({ org, win = false }: { org: OrgData; win?: boolean }) {
  const device = useDevice();
  const [view, setView] = useState<View>(device === 'phone' ? 'list' : 'chart');
  const [divisions, setDivisions] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const kids = useMemo(() => childMap(org.people), [org.people]);
  const [open, setOpen] = useState<Set<string>>(() => defaultExpanded(kids));
  const [selected, setSelected] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string>(() => kids.get(null)?.[0]?.id ?? '');

  const roleDivision = (role: string) => org.roles.get(role)?.division;
  const roleText = (role: string) => {
    const r = org.roles.get(role);
    return r ? `${r.he} ${r.en} ${org.divisionById.get(r.division)?.he ?? ''}` : role;
  };
  const filter = useMemo(
    () => filterPeople(org.people, org.personById, (r) => org.roles.get(r)?.division, roleText, divisions, query),
    // roleText only reads org
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [org, divisions, query],
  );
  const expanded = useMemo(() => {
    if (!filter) return open;
    return new Set([...open, ...expandToShow(org.personById, filter.match)]);
  }, [open, filter, org.personById]);
  const order = useMemo(() => visibleOrder(kids, expanded, filter?.show ?? null), [kids, expanded, filter]);
  const person = selected ? org.personById.get(selected) : undefined;
  const scroller = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  // "fit": scale the whole chart down to the width of its box; "full": real size, scrolling sideways when it is wider
  const [choice, setChoice] = useState<'fit' | 'full' | null>(null);
  const [size, setSize] = useState({ box: 0, w: 0, h: 0 });
  useLayoutEffect(() => {
    const box = scroller.current;
    const el = inner.current;
    if (view !== 'chart' || !box || !el) return;
    const measure = () => {
      const cs = getComputedStyle(box);
      const inside = box.clientWidth - parseFloat(cs.paddingInlineStart) - parseFloat(cs.paddingInlineEnd);
      setSize((cur) => (cur.box === inside && cur.w === el.offsetWidth && cur.h === el.offsetHeight ? cur : { box: inside, w: el.offsetWidth, h: el.offsetHeight }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view, order, choice]);
  const fitScale = size.w > 0 && size.box > 0 ? Math.min(1, size.box / size.w) : 1;
  const tooWide = fitScale < 0.995;
  // below this the cards turn into specks: the chart then keeps its real size and scrolls sideways
  const canFit = tooWide && fitScale >= (win ? MIN_FIT_WIN : MIN_FIT);
  // until the person chooses: shrink the chart to fit when that stays readable, else keep real size and scroll
  const zoom = choice ?? 'fit';
  const fitting = view === 'chart' && zoom === 'fit' && canFit;
  // the chart is wider than the screen: bring the chosen card (or the top person) to the middle
  useEffect(() => {
    if (view !== 'chart' || fitting) return;
    const box = scroller.current;
    const card = box?.querySelector<HTMLElement>(`[data-org-id="${selected ?? order[0] ?? ''}"] > .org-card`);
    if (!box || !card) return;
    const b = box.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    box.scrollBy({ left: c.left + c.width / 2 - (b.left + b.width / 2), behavior: 'auto' });
    // only when the chosen person changes or the view opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selected, fitting]);

  const toggleDivision = (id: string) =>
    setDivisions((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleOpen = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const hasKids = new Set(org.people.filter((p) => p.reports_to).map((p) => p.reports_to as string));
  const shown = filter ? filter.match.size : org.people.length;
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
        <div style={fitting ? { height: size.h * fitScale } : undefined} className={cn(fitting && 'relative')}>
          <div
            ref={inner}
            style={fitting ? { transform: `translateX(-50%) scale(${fitScale})`, transformOrigin: 'top center', left: '50%' } : undefined}
            className={cn(view === 'chart' ? (fitting ? 'absolute top-0 w-max' : 'w-max min-w-full') : 'min-w-0')}
          >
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
  const sheet = device !== 'desktop' && (
    <Sheet open={Boolean(person)} onOpenChange={(o) => !o && setSelected(null)} title={person?.name_he ?? 'פרטי האדם'} hideTitle detents={['half', 'full']}>
      {person && <PersonDetails person={person} org={org} onSelect={setSelected} />}
    </Sheet>
  );

  if (win) {
    const rowCls = (on: boolean) =>
      cn('motion-state flex min-h-ctl w-full items-center gap-2 rounded-md border-0 px-2 text-start text-sm transition-colors', on ? 'bg-pri-s font-semibold text-pri-ink' : 'bg-transparent text-t1 hover:bg-fill-2');
    return (
      <OrgShell
        section="chart"
        title="תרשים הארגון"
        lead={LEAD}
        contentLabel="תרשים הארגון"
        filters={
          <>
            <div className="p-1">
              <SearchField value={query} onChange={setQuery} placeholder="חיפוש לפי שם או תפקיד" label="חיפוש לפי שם או תפקיד" className="max-w-none" />
            </div>
            <FilterGroup title="אגפים" icon={<Layers />} count={divisions.size} defaultOpen>
              <ul aria-label="אגפים" className="m-0 -mx-1.5 grid list-none gap-0.5 p-0">
                {org.divisions.map((d) => {
                  const on = divisions.has(d.slug);
                  const count = org.people.filter((p) => roleDivision(p.role) === d.slug).length;
                  return (
                    <li key={d.slug}>
                      <button type="button" aria-pressed={on} onClick={() => toggleDivision(d.slug)} className={rowCls(on)}>
                        <Chip domain={divisionDomain(d.slug)} className="min-w-0 flex-1 border-0 bg-transparent px-0 py-0"><DivisionName name={d.he} /></Chip>
                        <span className="text-xs text-t2 tabular-nums">{count}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </FilterGroup>
            <FilterGroup title="תצוגה" icon={<SlidersHorizontal />}>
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
                <div className="flex flex-wrap gap-1">
                  <Button variant="quiet" size="sm" onClick={() => setOpen(new Set(hasKids))} icon={<ChevronsUpDown />}>פתח הכול</Button>
                  <Button variant="quiet" size="sm" onClick={() => setOpen(defaultExpanded(kids))} icon={<ChevronsDownUp />}>סגור</Button>
                </div>
              )}
              {view === 'chart' && (canFit || fitting) && (
                <Button variant="quiet" size="sm" onClick={() => setChoice(fitting ? 'full' : 'fit')} icon={fitting ? <Maximize2 /> : <Minimize2 />} className="justify-self-start">
                  {fitting ? 'גודל מלא' : 'התאם למסך'}
                </Button>
              )}
            </FilterGroup>
            {anyFilter && (
              <button type="button" onClick={clear} className="mx-2.5 mt-1 inline-flex min-h-ctl-sm items-center gap-1 justify-self-start rounded-full border-0 bg-transparent px-2 text-sm font-semibold text-pri-ink hover:bg-fill-2">
                <X aria-hidden="true" className="size-4" /> נקה סינון
              </button>
            )}
          </>
        }
      >
        <div className="relative min-w-0" style={device === 'desktop' && person ? { minHeight: 'calc(100dvh - 10rem)' } : undefined} data-org-layout>
          <Panel title={`${shown} מתוך ${org.people.length} אנשים`} icon={<Network />} bodyClassName="p-0">
            <div ref={scroller} className={cn('min-w-0 bg-s2 p-3', fitting ? 'overflow-hidden' : 'overflow-x-auto')}>{chartBody}</div>
          </Panel>
          {device === 'desktop' && person && (
            <Panel
              as="aside"
              title={person.name_he}
              icon={<Search />}
              actions={<IconButton label="סגירת הפרטים" size="sm" onClick={() => setSelected(null)}><X /></IconButton>}
              className="absolute end-0 top-0 z-10 w-96 max-w-full shadow-3"
            >
              <div style={{ maxHeight: 'calc(100dvh - 14rem)' }} className="overflow-y-auto"><PersonDetails person={person} org={org} onSelect={setSelected} /></div>
            </Panel>
          )}
        </div>
        {sheet}
      </OrgShell>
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
          {view === 'chart' && (canFit || fitting) && (
            <Button variant="quiet" size="sm" onClick={() => setChoice(fitting ? 'full' : 'fit')} icon={fitting ? <Maximize2 /> : <Minimize2 />}>
              {fitting ? 'גודל מלא' : 'התאם למסך'}
            </Button>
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
                    'motion-state inline-flex min-h-touch items-center gap-1.5 rounded-full border px-3 text-sm font-semibold whitespace-nowrap transition-colors lg:min-h-ctl-sm',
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
        <div ref={scroller} className={cn('min-w-0 rounded-lg border border-bd bg-s2 p-3', fitting ? 'overflow-hidden' : 'overflow-x-auto')}>
          {chartBody}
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
