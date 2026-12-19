import { CircleCheck, Flag, GitPullRequest } from 'lucide-react';
import { AppLink, Chip, IsoNode, Ltr } from '@/ui';
import { Tile } from '@/ui/kit';
import { Box, TableChipLink } from './HubFrame';
import type { HubData } from './types';
import { GITHUB, tableIndex } from './lib';

export const HISTORY_STATUS = [
  { value: 'all', label: 'הכול' },
  { value: 'done', label: 'הושלמו' },
  { value: 'open', label: 'עוד לא' },
];

/** The project's phases and their PRs (part of the hub's story page). `status` filters the phases. */
export function HistoryBody({ d, status }: { d: HubData; status: string }) {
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
              actions={
                <Chip tone={done ? 'ok' : 'neutral'} dot>
                  {done ? 'הושלם' : 'עוד לא'}
                </Chip>
              }
            >
              <div className="grid gap-2">
                <p className="m-0 max-w-prose text-sm text-t2">
                  <IsoNode>{p.summary}</IsoNode>
                </p>
                {prs.map((h) => (
                  <div key={h.pr} className="grid gap-1 rounded-md border border-bd p-3 lg:grid-cols-[6rem_auto_minmax(0,1fr)] lg:items-start lg:gap-x-3">
                    <span className="text-sm text-t2 tabular-nums" dir="ltr">
                      {h.date}
                    </span>
                    <Tile icon={<GitPullRequest />} tone="blue" size="s" className="max-lg:hidden" />
                    <div className="grid min-w-0 gap-1">
                      <b className="text-sm">
                        <IsoNode>{h.title}</IsoNode>
                      </b>
                      <p className="m-0 max-w-prose text-sm text-t2">
                        <IsoNode>{h.summary}</IsoNode>
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a href={`${GITHUB}/pull/${h.pr}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-pri-ink">
                          <Ltr>PR #{h.pr}</Ltr>
                          <span className="sr-only"> (נפתח ב־GitHub)</span>
                        </a>
                        {h.adrs?.map((a) => (
                          <AppLink
                            key={a}
                            to={`/hub/adrs#adr-${a}`}
                            className="inline-flex items-center gap-1 rounded-sm border border-bd bg-s1 px-2 py-0.5 text-sm text-t1 no-underline hover:bg-fill-2"
                          >
                            החלטה <Ltr>{a}</Ltr>
                          </AppLink>
                        ))}
                        {h.tables?.map((k) => (
                          <TableChipLink key={k} k={k} byKey={byKey} />
                        ))}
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
}
