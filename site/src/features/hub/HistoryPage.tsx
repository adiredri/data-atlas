import { useState } from 'react';
import { CircleCheck, Flag, GitPullRequest } from 'lucide-react';
import { AppLink, Chip, IsoNode, Ltr, SegmentedControl } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { Tile } from '@/ui/kit';
import { Box, HubPage, TableChipLink } from './HubFrame';
import { GITHUB, tableIndex } from './lib';

const STATUS = [
  { value: 'all', label: 'הכול' },
  { value: 'done', label: 'הושלמו' },
  { value: 'open', label: 'עוד לא' },
];

export default function HistoryPage() {
  const [status, setStatus] = useState('all');
  return (
    <HubPage
      title="היסטוריה"
      phoneTitle="היסטוריית הפרויקט"
      lead="איך הצינור גדל, שלב אחרי שלב. כל שלב נסגר ב־PR שאפשר לפתוח ב־GitHub ולקרוא את השינוי עצמו."
      filters={(d) => (
        <FilterBar id="hub-history" label="סינון ההיסטוריה" count={status === 'all' ? 0 : 1} onClear={() => setStatus('all')} summary={STATUS.find((s) => s.value === status)?.label} end={<span className="px-1 text-sm text-t2 tabular-nums">{d.history.length} שינויים</span>}>
          <FilterField label="שלב">
            <SegmentedControl label="סטטוס שלב" items={STATUS} value={status} onValueChange={setStatus} />
          </FilterField>
        </FilterBar>
      )}
    >
      {(d) => {
        const { byKey } = tableIndex(d);
        return (
          <>
            {d.phases
              .filter((p) => status === 'all' || (status === 'done' ? p.status === 'done' : p.status !== 'done'))
              .map((p) => {
                const prs = d.history.filter((h) => h.phase === p.id);
                const done = p.status === 'done';
                return (
                  <Box
                    key={p.id}
                    title={p.title}
                    icon={done ? <CircleCheck /> : <Flag />}
                    tone={done ? 'green' : 'gray'}
                    actions={<Chip tone={done ? 'ok' : 'neutral'} dot>{done ? 'הושלם' : 'עוד לא'}</Chip>}
                  >
                    <div className="grid gap-2">
                      <p className="m-0 max-w-prose text-sm text-t2"><IsoNode>{p.summary}</IsoNode></p>
                      {prs.map((h) => (
                        <div key={h.pr} className="grid gap-1 rounded-md border border-bd p-3 lg:grid-cols-[6rem_auto_minmax(0,1fr)] lg:items-start lg:gap-x-3">
                          <span className="text-sm text-t2 tabular-nums" dir="ltr">{h.date}</span>
                          <Tile icon={<GitPullRequest />} tone="blue" size="s" className="max-lg:hidden" />
                          <div className="grid min-w-0 gap-1">
                            <b className="text-sm"><IsoNode>{h.title}</IsoNode></b>
                            <p className="m-0 max-w-prose text-sm text-t2"><IsoNode>{h.summary}</IsoNode></p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <a href={`${GITHUB}/pull/${h.pr}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-pri-ink">
                                <Ltr>PR #{h.pr}</Ltr><span className="sr-only"> (נפתח ב־GitHub)</span>
                              </a>
                              {h.adrs?.map((a) => (
                                <AppLink key={a} to={`/hub/adrs#adr-${a}`} className="inline-flex items-center gap-1 rounded-sm border border-bd bg-s1 px-2 py-0.5 text-sm text-t1 no-underline hover:bg-fill-2">
                                  החלטה <Ltr>{a}</Ltr>
                                </AppLink>
                              ))}
                              {h.tables?.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Box>
                );
              })}
          </>
        );
      }}
    </HubPage>
  );
}
