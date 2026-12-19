import { useSearchParams } from 'react-router';
import { Search, SearchX } from 'lucide-react';
import { EmptyState, SegmentedControl, TableCard as Card } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { HubPage } from './HubFrame';
import { LAYERS, searchTables, tableHref } from './lib';
import type { Layer } from './types';

const IDS = ['all', ...LAYERS.map((l) => l.id)];

export default function TablesPage() {
  const [params, setParams] = useSearchParams();
  const layer = (IDS.includes(params.get('layer') ?? '') ? params.get('layer') : 'all') as Layer | 'all';
  const q = params.get('q') ?? '';
  const set = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v && v !== 'all') p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true });
  };
  return (
    <HubPage
      title="טבלאות"
      phoneTitle="קטלוג הטבלאות"
      lead="כל הטבלאות בצינור ובשכבת ההגשה. חפש לפי שם טבלה, עמודה או תיאור."
      filters={(d) => (
        <FilterBar id="hub-tables" label="סינון הטבלאות" count={(q ? 1 : 0) + (layer !== 'all' ? 1 : 0)} onClear={() => set({ q: '', layer: 'all' })} end={<span role="status" className="px-1 text-sm text-t2 tabular-nums">{searchTables(d.tables, q, layer).length} מתוך {d.tables.length} טבלאות</span>}>
          <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            <label className="focus-ring-within flex h-7 min-w-48 flex-1 items-center gap-1.5 rounded-sm border border-bd bg-s1 px-2 text-sm text-t2">
              <Search aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="sr-only">חיפוש טבלה או עמודה</span>
              <input type="search" value={q} onChange={(e) => set({ q: e.target.value })} placeholder="למשל agent_id או chargeback" className="min-w-0 flex-1 border-0 bg-transparent text-sm text-t1 outline-none placeholder:text-t3" />
            </label>
            <FilterField label="שכבה">
              <SegmentedControl
                label="סינון לפי שכבה"
                value={layer}
                onValueChange={(v) => set({ layer: v })}
                items={[{ value: 'all', label: 'הכול' }, ...LAYERS.map((l) => ({ value: l.id, label: <span dir="ltr">{l.label}</span> }))]}
              />
            </FilterField>
          </div>
        </FilterBar>
      )}
    >
      {(d) => {
        const shown = searchTables(d.tables, q, layer);
        return (
          <>
            {shown.length === 0 ? (
              <EmptyState icon={<SearchX />} title="לא נמצאה טבלה" hint="נסה שם עמודה אחר, או הסר את סינון השכבה." />
            ) : (
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {shown.map((t) => (
                  <Card
                    key={t.id}
                    name={t.key}
                    layer={t.layer}
                    columns={t.columns.filter((c) => !c.lineage).length}
                    keyCols={t.keys.primary.join(', ') || '—'}
                    writer={t.writer ? (t.writer.path.split('/').pop() ?? '') : t.layer === 'serving' ? 'view' : '—'}
                    to={tableHref(t.id)}
                    className="[&_dl]:grid-cols-[max-content_minmax(0,1fr)] [&_dd]:min-w-0 [&_dd_bdi]:break-all"
                  />
                ))}
              </div>
            )}
          </>
        );
      }}
    </HubPage>
  );
}
