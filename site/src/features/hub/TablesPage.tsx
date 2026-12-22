import { useSearchParams, useLocation } from 'react-router';
import { useAnimatedNavigate } from '@/app/transition';
import { SearchX } from 'lucide-react';
import { AppLink, Button, EmptyState, SegmentedControl, useDevice, usePhone } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { NavTile } from '@/ui/shell/Nav';
import { HubPage, LayerBadge, TablesRail, layerMark } from './HubFrame';
import { TableBody } from './TablePage';
import { useHub } from './data';
import { NoTable, PhoneCatalog, PhoneTable } from './phone/PhoneTables';
import { LAYERS, searchTables, tableHref } from './lib';
import type { HubData, Layer, TableCard } from './types';

const IDS = ['all', ...LAYERS.map((l) => l.id)];

/** The table the pane shows: the one the address names, else the first of the chosen layer. */
const pickTable = (d: HubData, id: string | undefined, layer: Layer | 'all'): TableCard | undefined =>
  id ? d.tables.find((t) => t.id === id) : d.tables.find((t) => layer === 'all' || t.layer === layer);

/**
 * The project's tables (round 9, F5): the tables as the third rail, the layer as a switch above the pane, and the chosen
 * table's page in the pane. `/hub/tables` shows the first table of the chosen layer; `/hub/table/:id` the one it names.
 */
function TablesFrame({ id }: { id?: string }) {
  const [params, setParams] = useSearchParams();
  const navigate = useAnimatedNavigate();
  const { search } = useLocation();
  const device = useDevice();
  const phone = usePhone();
  const hub = useHub();
  const name = hub.status === 'ready' ? hub.data.tables.find((t) => t.id === id)?.name : undefined;
  const layer = (IDS.includes(params.get('layer') ?? '') ? params.get('layer') : 'all') as Layer | 'all';
  const setLayer = (v: string) => {
    const p = new URLSearchParams(params);
    if (v === 'all') p.delete('layer');
    else p.set('layer', v);
    setParams(p, { replace: true });
  };
  const open = (tid: string) => navigate(`${tableHref(tid)}${search}`);
  return (
    <HubPage
      title="טבלאות"
      // a phone names the table itself (the frame loads the data, so the id stands in until then)
      phoneTitle={phone ? (id ? (name ?? id) : 'טבלאות') : id ? `טבלה ${id}` : 'קטלוג הטבלאות'}
      back={id ? '/hub/tables' : '/hub'}
      lead="כל הטבלאות בצינור ובשכבת ההגשה. בחר טבלה כדי לראות את העמודות, הקוד והשושלת שלה."
      filters={(d) => {
        const n = searchTables(d.tables, '', layer).length;
        return (
          <FilterBar
            id="hub-tables"
            label="סינון הטבלאות"
            count={layer !== 'all' ? 1 : 0}
            onClear={() => setLayer('all')}
            end={<span role="status" className="px-1 text-sm text-t2 tabular-nums">{n} מתוך {d.tables.length} טבלאות</span>}
          >
            <FilterField label="שכבה">
              <SegmentedControl
                label="סינון לפי שכבה"
                value={layer}
                onValueChange={setLayer}
                items={[{ value: 'all', label: 'הכול' }, ...LAYERS.map((l) => ({ value: l.id, label: <span dir="ltr">{l.label}</span> }))]}
              />
            </FilterField>
          </FilterBar>
        );
      }}
      rail={(d) => <TablesRail d={d} layer={layer} activeId={pickTable(d, id, layer)?.id} onSelect={open} />}
    >
      {(d) => {
        if (phone) {
          if (!id) return <PhoneCatalog d={d} layer={layer} setLayer={setLayer} />;
          const one = pickTable(d, id, layer);
          return one ? <PhoneTable key={one.id} t={one} d={d} /> : <NoTable />;
        }
        if (device === 'phone' && !id) {
          // a phone has no third rail: the catalog is a plain list of links
          return (
            <ul aria-label="הטבלאות" className="m-0 grid list-none gap-2 p-0">
              {d.tables.filter((t) => layer === 'all' || t.layer === layer).map((t) => {
                const m = layerMark(t.layer);
                return (
                  <li key={t.id}>
                    <AppLink to={tableHref(t.id)} className="flex min-h-touch items-center gap-3 rounded-lg border border-bd bg-s1 p-3 text-t1 no-underline">
                      <NavTile tone={m.tone} className="size-9 rounded-md [&_svg]:size-5">{m.icon}</NavTile>
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <bdi dir="ltr" className="truncate text-start font-mono text-sm font-semibold">{t.key}</bdi>
                        <span className="line-clamp-2 text-xs text-t2">{t.summary}</span>
                      </span>
                      <LayerBadge layer={t.layer} />
                    </AppLink>
                  </li>
                );
              })}
            </ul>
          );
        }
        const t = pickTable(d, id, layer);
        if (!t) {
          return id ? (
            <EmptyState
              icon={<SearchX />}
              title="אין טבלה כזאת"
              hint="ייתכן שהקישור ישן. ברשימה כל הטבלאות הקיימות."
              action={<AppLink to="/hub/tables" className="no-underline"><Button variant="secondary" size="sm" tabIndex={-1}>לקטלוג הטבלאות</Button></AppLink>}
            />
          ) : (
            <EmptyState icon={<SearchX />} title="אין טבלאות בשכבה הזאת" hint="בחר שכבה אחרת." />
          );
        }
        return <TableBody t={t} d={d} />;
      }}
    </HubPage>
  );
}

/** Serves both `/hub/tables` and `/hub/table/:id`. */
export default function TablesPage({ params }: { params: { id?: string } }) {
  return <TablesFrame {...(params.id ? { id: params.id } : {})} />;
}
