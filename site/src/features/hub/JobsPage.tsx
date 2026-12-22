import { useMemo, useState } from 'react';
import { ArrowLeft, Clock, RefreshCw, Server, ShieldCheck, Workflow, Zap } from 'lucide-react';
import { Chip, IsoNode, Ltr, SegmentedControl, AppLink, usePhone } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { NavTile, type Tone } from '@/ui/shell/Nav';
import { Box, HubPage } from './HubFrame';
import { depths, jobTitle } from './lib';
import { PhoneJobs } from './phone/PhoneJobs';
import type { HubData, Job } from './types';

export const JOB_KINDS = [
  { value: 'all', label: 'הכול' },
  { value: 'scheduled', label: 'מתוזמנות' },
  { value: 'manual', label: 'ידניות' },
];

/** The colour tile of each job (round 9): the same job has the same tile here, in the menu of its page and in the day. */
export const JOB_LOOK: Record<string, { icon: React.ReactNode; tone: Tone }> = {
  seed_landing_data: { icon: <Server />, tone: 'navy' },
  source_systems_daily: { icon: <Zap />, tone: 'yellow' },
  commissions_pipeline: { icon: <ShieldCheck />, tone: 'purple' },
  commissions_backfill: { icon: <RefreshCw />, tone: 'teal' },
  commissions_ldp: { icon: <Workflow />, tone: 'indigo' },
};
export const jobLook = (id: string) => JOB_LOOK[id] ?? { icon: <Server />, tone: 'navy' as Tone };

/** The tasks of one job in the order they run: a bar per task, shifted by how many tasks must finish before it. */
export function RunOrder({ job }: { job: Job }) {
  const { rows, steps } = useMemo(() => {
    const edges = job.tasks.flatMap((t) => t.depends_on.map((x) => ({ from: x.task, to: t.key })));
    const dep = depths(job.tasks.map((t) => t.key), edges);
    const rows = job.tasks.map((t) => ({ key: t.key, at: dep.get(t.key) ?? 0 })).sort((a, b) => a.at - b.at);
    return { rows, steps: Math.max(1, ...rows.map((r) => r.at + 1)) };
  }, [job]);
  return (
    <ol aria-label={`סדר ההרצה של ${jobTitle(job.id, job.name)}`} className="m-0 grid list-none gap-1.5 p-0">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-3 text-sm">
          <Ltr mono className="w-36 shrink-0 truncate text-xs text-t2">{r.key}</Ltr>
          <span dir="ltr" className="relative block h-3 min-w-0 flex-1 rounded-full bg-fill-2">
            <span className="absolute inset-y-0 rounded-full bg-pri" style={{ insetInlineStart: `${(r.at / steps) * 100}%`, width: `${100 / steps}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}

function Row({ j }: { j: Job }) {
  const look = jobLook(j.id);
  return (
    <li>
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-bd bg-s1 px-3.5 py-2.5 shadow-1">
        <NavTile tone={look.tone} className="size-10 rounded-md [&_svg]:size-5">{look.icon}</NavTile>
        <div className="grid min-w-0 flex-1 basis-56 gap-0.5">
          <h3 className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-2 text-base font-semibold">
            <IsoNode>{jobTitle(j.id, j.name)}</IsoNode>
            <Ltr mono className="text-xs font-normal text-t2 [overflow-wrap:anywhere]">{j.name}</Ltr>
          </h3>
          <p className="m-0 line-clamp-2 text-sm text-t2"><IsoNode>{j.summary ?? j.description}</IsoNode></p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone={j.kind === 'pipeline' ? 'level' : 'neutral'}>{j.kind === 'pipeline' ? 'pipeline' : 'job'}</Chip>
          {j.tasks.length > 0 && <Chip>{j.tasks.length} משימות</Chip>}
          {j.schedule?.time ? <Chip tone="ok" dot><Clock aria-hidden="true" className="size-3" />כל יום ב־<span dir="ltr">{j.schedule.time}</span></Chip> : <Chip>מופעל ידנית</Chip>}
        </div>
        <AppLink to={`/hub/job/${j.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-pri-ink no-underline">
          לפרטים
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span className="sr-only">: {j.name}</span>
        </AppLink>
      </div>
    </li>
  );
}

function List({ d, kind }: { d: HubData; kind: string }) {
  const shown = d.jobs.filter((j) => kind === 'all' || (kind === 'scheduled' ? Boolean(j.schedule?.time) : !j.schedule?.time));
  const main = d.jobs.find((j) => j.id === 'commissions_pipeline');
  return (
    <>
      <ul className="m-0 grid list-none gap-2 p-0">
        {shown.map((j) => <Row key={j.id} j={j} />)}
      </ul>
      {main && main.tasks.length > 0 && (
        <Box title={`סדר ההרצה של ${jobTitle(main.id, main.name)}`} icon={<Workflow />}>
          <p className="m-0 mb-3 text-sm text-t2">כל פס הוא משימה. משימה שמחכה לאחרת מתחילה אחריה; משימות באותו מקום רצות במקביל.</p>
          <RunOrder job={main} />
        </Box>
      )}
    </>
  );
}

export default function JobsPage() {
  const [kind, setKind] = useState('all');
  const phone = usePhone();
  return (
    <HubPage
      title="משימות מתוזמנות"
      phoneTitle="משימות ו־jobs"
      lead="מה רץ, מתי, ובאיזה סדר. כל job הוא גרף של משימות, ולכל משימה יש תלויות, ניסיונות חוזרים וגבול זמן."
      filters={(d) => (
        <FilterBar id="hub-jobs" label="סינון המשימות" count={kind === 'all' ? 0 : 1} onClear={() => setKind('all')} summary={JOB_KINDS.find((k) => k.value === kind)?.label} end={<span className="px-1 text-sm text-t2 tabular-nums">{d.jobs.length} משימות</span>}>
          <FilterField label="הפעלה">
            <SegmentedControl label="סוג הפעלה" items={JOB_KINDS} value={kind} onValueChange={setKind} />
          </FilterField>
        </FilterBar>
      )}
    >
      {(d) => (phone ? <PhoneJobs d={d} /> : <List d={d} kind={kind} />)}
    </HubPage>
  );
}
