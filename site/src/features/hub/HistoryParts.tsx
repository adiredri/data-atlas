import { ChevronLeft, CircleCheck, Flag, GitPullRequest } from 'lucide-react';
import { AppLink, Chip, IsoNode, Ltr } from '@/ui';
import { NavTile } from '@/ui/shell/Nav';
import { Box, TableChipLink } from './HubFrame';
import type { HubData } from './types';
import { GITHUB, tableIndex } from './lib';

export const HISTORY_STATUS = [
  { value: 'all', label: 'הכול' },
  { value: 'done', label: 'הושלמו' },
  { value: 'open', label: 'עוד לא' },
];

/**
 * The project's phases and their PRs (part of the hub's story page). `status` filters the phases. Each change is one compact row
 * (date, tile, title, PR); a click opens its summary and links under it.
 */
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
              <div className="grid grid-cols-1 gap-1.5">
                <p className="m-0 max-w-prose text-sm text-t2">
                  <IsoNode>{p.summary}</IsoNode>
                </p>
                {prs.map((h) => (
                  <details key={h.pr} className="group rounded-md border border-bd bg-s1 open:bg-fill-2/40">
                    <summary className="flex min-h-ctl cursor-pointer list-none items-center gap-3 px-3 py-1.5 [&::-webkit-details-marker]:hidden">
                      <span className="w-24 shrink-0 whitespace-nowrap text-sm text-t2 tabular-nums max-sm:hidden" dir="ltr">
                        {h.date}
                      </span>
                      <NavTile tone="blue" className="size-7 rounded-sm [&_svg]:size-4"><GitPullRequest /></NavTile>
                      <b className="min-w-0 flex-1 text-sm">
                        <IsoNode>{h.title}</IsoNode>
                        <span className="block text-xs font-normal text-t2 tabular-nums sm:hidden">
                          <Ltr>{h.date}</Ltr>
                        </span>
                      </b>
                      <Chip><Ltr>PR #{h.pr}</Ltr></Chip>
                      <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-t3 transition-transform group-open:-rotate-90" />
                    </summary>
                    <div className="grid gap-2 border-t border-bd px-3 py-2.5">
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
                  </details>
                ))}
              </div>
            </Box>
          );
        })}
    </>
  );
}
