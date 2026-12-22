import { useMemo, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AppLink, IsoNode, Ltr, SearchField, Sheet } from '@/ui';
import { Station } from '@/ui/Station';
import { MapPanel } from '@/ui/MapPanel';
import { Fold } from '@/features/library/Fold';
import { LAYERS, closure, depths, searchTables, tableHref, tableIndex } from '../lib';
import type { HubData, TableCard } from '../types';
import { DiagramButton } from './Diagram';

const layerName = (t: TableCard | undefined) => LAYERS.find((l) => l.id === t?.layer)?.label ?? '';

/** The way of one table as vertical stations: what it is built from, itself, and what leans on it. The diagram opens on request. */
export function PhoneLineage({ d, sel, onPick, diagram }: { d: HubData; sel: string; onPick: (k: string) => void; diagram: (pick: (k: string) => void) => React.ReactNode }) {
  const [choosing, setChoosing] = useState(false);
  const [q, setQ] = useState('');
  const { byKey } = tableIndex(d);
  const t = byKey.get(sel);
  const { stops, up, down } = useMemo(() => {
    const byKey = tableIndex(d).byKey;
    const up = closure(byKey, sel, 'upstream');
    const down = closure(byKey, sel, 'downstream');
    const keys = [sel, ...up, ...down];
    const keep = new Set(keys);
    const edges = keys.flatMap((k) => (byKey.get(k)?.lineage.upstream ?? []).filter((u) => keep.has(u)).map((u) => ({ from: u, to: k })));
    const dep = depths(keys, edges);
    return { stops: keys.sort((a, b) => (dep.get(a) ?? 0) - (dep.get(b) ?? 0) || a.localeCompare(b)), up, down };
  }, [d, sel]);
  const tables = searchTables(d.tables.filter((x) => x.layer !== 'serving'), q);
  return (
    <>
      <MapPanel label="הטבלה שנבחרה">
        <div className="flex items-center gap-2.5 p-3">
          <span className="grid min-w-0 flex-1">
            <span className="text-sm text-t2">הדרך של הטבלה</span>
            <Ltr mono className="text-end text-md font-semibold [overflow-wrap:anywhere]">
              {/* a long name breaks after the layer, not in the middle of a word */}
              {sel.split(/(?<=\.)/).flatMap((part, i) => (i === 0 ? [part] : [<wbr key={i} />, part]))}
            </Ltr>
          </span>
          <button type="button" aria-haspopup="dialog" onClick={() => setChoosing(true)} className="h-touch shrink-0 rounded-md border-0 bg-pri-s px-3.5 text-md font-semibold text-pri-ink">
            להחליף
          </button>
        </div>
      </MapPanel>
      <ol aria-label="התחנות בדרך" className="m-0 grid list-none rounded-lg border border-bd bg-s1 px-3 py-1">
        {stops.map((k, i) => {
          const s = byKey.get(k);
          const on = k === sel;
          return (
            <li key={k}>
              <button type="button" aria-current={on ? 'true' : undefined} onClick={() => onPick(k)} className="flex min-h-16 w-full items-stretch gap-2.5 border-0 bg-transparent p-0 text-start text-t1">
                <Station state={on ? 'current' : 'started'} first={i === 0} last={i === stops.length - 1} />
                <span className="grid min-w-0 flex-1 content-center py-1.5">
                  <span className="text-xs text-t2">
                    <Ltr>{layerName(s)}</Ltr>
                  </span>
                  <Ltr mono className="text-end text-sm font-semibold [overflow-wrap:anywhere]">
                    {s?.name ?? k}
                  </Ltr>
                  <span className="truncate text-sm text-t2">
                    <IsoNode>{s?.summary ?? ''}</IsoNode>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {t && (
        <AppLink to={tableHref(t.id)} className="flex min-h-13 items-center gap-2 rounded-lg border border-bd bg-s1 px-3 text-md font-semibold text-t1 no-underline">
          <span className="flex-1">לדף הטבלה</span>
          <ChevronLeft aria-hidden="true" className="size-4 text-t3" />
        </AppLink>
      )}
      <DiagramButton title="התרשים המלא">
        {(close) =>
          diagram((k) => {
            onPick(k);
            close();
          })
        }
      </DiagramButton>
      <Fold title="מה קורה כאן" hint={`${up.length} טבלאות במעלה הזרם, ${down.length} במורד`}>
        <p className="m-0 text-sm">
          <IsoNode>{t?.summary ?? ''}</IsoNode>
        </p>
        <p className="m-0 text-sm text-t2">
          שכבה <Ltr>{layerName(t)}</Ltr>, {t?.columns.filter((c) => !c.lineage).length ?? 0} עמודות, {t?.keys.primary.length || 'בלי'} עמודות מפתח.
        </p>
        <p className="m-0 text-sm text-t2">החיצים נובעים מניתוח הקוד (איזה קובץ קורא איזו טבלה ואיזה קובץ כותב אותה), ולא נכתבו ביד, ולכן הם לא יכולים להתיישן.</p>
      </Fold>
      <Sheet open={choosing} onOpenChange={setChoosing} title="בחירת טבלה" detents={['full']}>
        <div className="grid gap-2.5">
          <SearchField value={q} onChange={setQ} label="חיפוש טבלה" placeholder="שם טבלה או עמודה" />
          <ul aria-label="הטבלאות" className="m-0 list-none divide-y divide-bd p-0">
            {tables.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  aria-pressed={x.key === sel}
                  onClick={() => {
                    onPick(x.key);
                    setChoosing(false);
                    setQ('');
                  }}
                  className={`flex min-h-touch w-full items-center justify-between gap-2 border-0 px-2 text-start text-t1 ${x.key === sel ? 'bg-pri-s' : 'bg-transparent'}`}
                >
                  <Ltr mono className="text-sm font-semibold [overflow-wrap:anywhere]">
                    {x.name}
                  </Ltr>
                  <span className="shrink-0 text-xs text-t2">{layerName(x)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
    </>
  );
}
