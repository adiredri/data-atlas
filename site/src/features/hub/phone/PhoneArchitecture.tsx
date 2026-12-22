import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { IsoNode, Sheet, ToolLogo } from '@/ui';
import { iconFor } from '../icons';
import type { ArchNode, HubData } from '../types';

function Rows({ nodes, onPick }: { nodes: ArchNode[]; onPick: (n: ArchNode) => void }) {
  return (
    <ul className="m-0 list-none divide-y divide-bd rounded-lg border border-bd bg-s1 p-0">
      {nodes.map((n) => (
        <li key={n.id}>
          <button type="button" aria-haspopup="dialog" onClick={() => onPick(n)} className="flex min-h-13 w-full items-center gap-2.5 border-0 bg-transparent px-3 py-1.5 text-start text-t1">
            <ToolLogo name={n.title} icon={iconFor(n.icon)} className="size-8.5" />
            <span className="grid min-w-0 flex-1">
              <span className="text-md font-semibold">
                <IsoNode>{n.title}</IsoNode>
              </span>
              <span className="truncate text-sm text-t2">
                <IsoNode>{n.sub}</IsoNode>
              </span>
            </span>
            <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-t3" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The architecture on a phone: the stations of the data one under the other, and what goes along the whole way. A part opens in a sheet. */
export function PhoneArchitecture({ d, detail }: { d: HubData; detail: (n: ArchNode) => React.ReactNode }) {
  const [sel, setSel] = useState<ArchNode | null>(null);
  return (
    <>
      <p className="m-0 text-sm text-t2">הנתונים זורמים מהתחנה הראשונה אל האחרונה: ממקורות הנתונים, דרך השכבות, ועד ההגשה. לחצו על חלק כדי לראות מה הוא עושה.</p>
      {d.architecture.columns.map((c, i) => (
        <section key={c.id} aria-label={c.title} className="grid gap-1.5">
          <h2 className="m-0 text-md font-bold">
            {i + 1}. <IsoNode>{c.title}</IsoNode>
          </h2>
          <p className="m-0 text-sm text-t2">
            <IsoNode>{c.note}</IsoNode>
          </p>
          <Rows nodes={d.architecture.nodes.filter((n) => n.column === c.id)} onPick={setSel} />
        </section>
      ))}
      <section aria-label="מה מלווה את כל הדרך" className="grid gap-1.5">
        <h2 className="m-0 text-md font-bold">מה מלווה את כל הדרך</h2>
        <p className="m-0 text-sm text-t2">תזמון, פריסה ותשתית: הם לא מעבדים נתונים, אבל בלעדיהם שום דבר לא רץ.</p>
        <Rows nodes={d.architecture.rails} onPick={setSel} />
      </section>
      <Sheet open={sel !== null} onOpenChange={(o) => !o && setSel(null)} title={sel?.title ?? ''} hideTitle detents={['full']}>
        {/* a link inside the sheet leaves the page, so the sheet closes with it */}
        <div onClickCapture={(e) => (e.target as HTMLElement).closest('a[href^="/"]') && setSel(null)}>{sel && detail(sel)}</div>
      </Sheet>
    </>
  );
}
