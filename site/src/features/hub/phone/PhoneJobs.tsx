import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AppLink, Chip, IsoNode, Ltr, SegmentedControl } from '@/ui';
import { NavTile } from '@/ui/shell/Nav';
import { Fold } from '@/features/library/Fold';
import { jobLook, JOB_KINDS, RunOrder } from '../JobsPage';
import { jobTitle } from '../lib';
import type { HubData } from '../types';

/** The jobs on a phone: the same switch as the desktop bar, one row per job, and the run order folded. */
export function PhoneJobs({ d }: { d: HubData }) {
  const [kind, setKind] = useState('all');
  const shown = d.jobs.filter((j) => kind === 'all' || (kind === 'scheduled' ? Boolean(j.schedule?.time) : !j.schedule?.time));
  const main = d.jobs.find((j) => j.id === 'commissions_pipeline');
  return (
    <>
      <SegmentedControl label="סוג הפעלה" items={JOB_KINDS} value={kind} onValueChange={setKind} className="phone:grid phone:w-full" />
      <ul aria-label="המשימות" className="m-0 list-none divide-y divide-bd rounded-lg border border-bd bg-s1 p-0">
        {shown.map((j) => {
          const look = jobLook(j.id);
          return (
            <li key={j.id}>
              <AppLink to={`/hub/job/${j.id}`} className="flex min-h-13 items-center gap-2.5 px-3 py-2 text-t1 no-underline">
                <NavTile tone={look.tone} className="size-8.5 rounded-md [&_svg]:size-4.5">
                  {look.icon}
                </NavTile>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-md font-semibold">
                    <IsoNode>{jobTitle(j.id, j.name)}</IsoNode>
                  </span>
                  <Ltr mono className="truncate text-end text-xs text-t2">
                    {j.name}
                  </Ltr>
                  <span className="truncate text-sm text-t2">
                    <IsoNode>{j.summary ?? j.description}</IsoNode>
                  </span>
                  <span className="flex flex-wrap gap-1">
                    <Chip tone={j.kind === 'pipeline' ? 'level' : 'neutral'}>{j.kind === 'pipeline' ? 'pipeline' : 'job'}</Chip>
                    {j.tasks.length > 0 && <Chip>{j.tasks.length} משימות</Chip>}
                    {j.schedule?.time ? (
                      <Chip tone="ok" dot>
                        כל יום ב־<span dir="ltr">{j.schedule.time}</span>
                      </Chip>
                    ) : (
                      <Chip>מופעל ידנית</Chip>
                    )}
                  </span>
                </span>
                <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-t3" />
              </AppLink>
            </li>
          );
        })}
      </ul>
      {main && main.tasks.length > 0 && (
        <Fold title={`סדר ההרצה של ${jobTitle(main.id, main.name)}`} hint="כל פס הוא משימה">
          <p className="m-0 text-sm text-t2">משימה שמחכה לאחרת מתחילה אחריה; משימות באותו מקום רצות במקביל.</p>
          <RunOrder job={main} />
        </Fold>
      )}
    </>
  );
}
