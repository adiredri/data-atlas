import { ChevronDown, Table2 } from 'lucide-react';
import type { DatasetSpec } from '@/engines';
import { Ltr } from '@/ui';

const SAMPLE_ROWS = 5;

/** The tables of the problem on a phone: one card per table with its columns, and the first rows one tap deeper. */
export function HandsetSchema({ dataset }: { dataset: DatasetSpec | null }) {
  if (!dataset) return <p className="text-sm text-t2">הטבלאות נטענות…</p>;
  const tables = Object.entries(dataset.tables);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      {dataset.title_he && <p className="m-0 text-sm text-t2">{dataset.title_he}</p>}
      {tables.map(([name, t], i) => (
        <details key={name} open={i === 0} className="group rounded-lg border border-bd bg-s1">
          <summary className="flex min-h-touch cursor-pointer list-none items-center gap-3 px-3 py-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-sm border border-bd text-pri-ink">
              <Table2 aria-hidden="true" className="size-5" />
            </span>
            <span className="grid min-w-0 flex-1">
              <Ltr mono className="justify-self-start text-md font-semibold text-t1">
                {name}
              </Ltr>
              <span className="text-sm text-t2">
                {t.columns.length} עמודות, {t.rows.length} שורות
              </span>
            </span>
            <ChevronDown aria-hidden="true" className="size-4.5 shrink-0 text-t2 group-open:rotate-180" />
          </summary>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 px-3 pb-3">
            <ul dir="ltr" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {t.columns.map((c) => (
                <li key={c.name} title={c.type.toLowerCase()} className="rounded-sm bg-fill px-2 py-1 font-mono text-sm text-t2">
                  {c.name} <span className="text-t3">{c.type.toLowerCase()}</span>
                </li>
              ))}
            </ul>
            <details>
              <summary className="flex min-h-touch cursor-pointer items-center text-sm font-semibold text-pri-ink">שורות לדוגמה</summary>
              <div className="scroll-x pb-1.5" dir="ltr" tabIndex={0} role="group" aria-label={`נתוני הדוגמה של ${name}`}>
                <table className="w-full border-collapse font-mono text-xs">
                  <thead>
                    <tr>
                      {t.columns.map((c) => (
                        <th key={c.name} scope="col" className="border-b border-bd px-2 py-1 text-start whitespace-nowrap text-t1 first:sticky first:start-0 first:bg-s1">
                          {c.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.rows.slice(0, SAMPLE_ROWS).map((r, k) => (
                      <tr key={k}>
                        {r.map((v, j) => (
                          <td key={j} className="border-b border-bd px-2 py-1 text-start whitespace-nowrap first:sticky first:start-0 first:bg-s1">
                            {v === null ? <span className="text-t2 italic">NULL</span> : String(v)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {t.rows.length > SAMPLE_ROWS && (
                  <p dir="rtl" className="mt-1.5 text-xs text-t2">
                    מוצגות {SAMPLE_ROWS} שורות מתוך {t.rows.length}.
                  </p>
                )}
              </div>
            </details>
          </div>
        </details>
      ))}
    </div>
  );
}
