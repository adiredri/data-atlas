import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Flag } from 'lucide-react';
import { Chip, IsoNode, Ltr, SegmentedControl } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { Box, CodeLink, HubPage, MainAside, TableChipLink } from './HubFrame';
import { tableIndex } from './lib';
import type { HubData } from './types';

const SCOPES = [
  { value: 'all', label: 'הכול' },
  { value: 'project', label: 'הצינור' },
  { value: 'course', label: 'האתר' },
];

function List({ d, scope }: { d: HubData; scope: string }) {
  const { hash } = useLocation();
  const { byKey } = tableIndex(d);
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'center' });
  }, [hash]);
  const shown = d.adrs.filter((a) => scope === 'all' || a.scope === scope);
  return (
    <ol className="m-0 grid grid-cols-[minmax(0,1fr)] list-none gap-3 p-0">
      {shown.map((a) => (
        <li key={a.key} id={`adr-${a.key}`} className="scroll-mt-24 rounded-lg target:ring-2 target:ring-pri">
          <Box
            title={<span className="flex min-w-0 flex-wrap items-center gap-2"><Ltr mono className="text-sm text-t2">{a.id}</Ltr><IsoNode>{a.title}</IsoNode></span>}
            icon={<Flag />}
            tone="red"
            actions={
              <>
                {a.scope === 'course' && <Chip>אתר הלימוד</Chip>}
                <Chip tone={a.status === 'Accepted' ? 'ok' : 'neutral'} dot>{a.status === 'Accepted' ? 'התקבלה' : a.status}</Chip>
              </>
            }
          >
            <MainAside
              aside={
                <>
                  {a.tables.length > 0 && <div className="flex flex-wrap gap-1.5">{a.tables.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />)}</div>}
                  <span dir="ltr" className="min-w-0 max-w-full text-sm text-t2 [overflow-wrap:anywhere]">{a.title_en}</span>
                  <CodeLink to={{ path: a.path }} label="המסמך המלא (באנגלית)" />
                </>
              }
            >
              {a.date && <span className="text-sm text-t2" dir="ltr">{a.date}</span>}
              <p className="m-0 max-w-prose text-sm"><IsoNode>{a.summary}</IsoNode></p>
            </MainAside>
          </Box>
        </li>
      ))}
    </ol>
  );
}

export default function AdrsPage() {
  const [scope, setScope] = useState('all');
  return (
    <HubPage
      title="החלטות (ADR)"
      phoneTitle="החלטות ארכיטקטוניות"
      lead="כל החלטה גדולה נרשמת ב־ADR: מה הוחלט, אילו חלופות נשקלו ולמה נבחרה זו. כאן התקציר בעברית, והמסמך המלא באנגלית."
      filters={(d) => (
        <FilterBar id="hub-adrs" label="סינון ההחלטות" count={scope === 'all' ? 0 : 1} onClear={() => setScope('all')} summary={SCOPES.find((s) => s.value === scope)?.label} end={<span className="px-1 text-sm text-t2 tabular-nums">{d.adrs.filter((a) => scope === 'all' || a.scope === scope).length} החלטות</span>}>
          <FilterField label="תחום">
            <SegmentedControl label="סינון החלטות" items={SCOPES} value={scope} onValueChange={setScope} />
          </FilterField>
        </FilterBar>
      )}
    >
      {(d) => <List d={d} scope={scope} />}
    </HubPage>
  );
}
