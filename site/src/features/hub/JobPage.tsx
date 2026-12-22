import { useMemo, useState } from 'react';
import { Clock, Lightbulb, ListOrdered, SlidersHorizontal, Workflow } from 'lucide-react';
import { useBarTitle } from '@/app/barTitle';
import { Missing } from '@/app/pages/Placeholders';
import { AppLink, Chip, IsoNode, Ltr, cn, usePhone } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { EntryHeader } from '@/ui/EntryHeader';
import { Dag, type DagNode } from './Dag';
import { Box, CodeLink, HubPage, Section, TableChipLink } from './HubFrame';
import { jobLook } from './JobsPage';
import { PhoneJob } from './phone/PhoneJob';
import { KIND_LABEL, RUN_IF_LABEL, depths, formatDuration, jobTitle, retryText, tableIndex } from './lib';
import type { HubData, Job, Task } from './types';

function TaskPanel({ t, d }: { t: Task; d: HubData }) {
  const { byKey } = tableIndex(d);
  return (
    <section aria-label={`משימה ${t.key}`} className="grid gap-2.5 rounded-lg border border-pri bg-s1 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-md font-semibold"><Ltr mono>{t.key}</Ltr></h3>
        <Chip>{KIND_LABEL[t.kind]}</Chip>
      </div>
      {t.summary && <p className="max-w-prose text-sm"><IsoNode>{t.summary}</IsoNode></p>}
      <dl className="m-0 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
        <dt className="text-t2">תלויה ב</dt>
        <dd className="m-0">
          {t.depends_on.length ? t.depends_on.map((x, i) => (
            <span key={x.task}>{i > 0 && ', '}<Ltr mono>{x.task}</Ltr>{x.outcome ? ` (כשהתנאי יצא ${x.outcome})` : ''}</span>
          )) : 'כלום: רצה ראשונה'}
        </dd>
        <dt className="text-t2">מתי רצה</dt>
        <dd className="m-0"><IsoNode>{RUN_IF_LABEL[t.run_if] ?? t.run_if}</IsoNode></dd>
        <dt className="text-t2">כשל</dt>
        <dd className="m-0">{retryText(t)}</dd>
        <dt className="text-t2">גבול זמן</dt>
        <dd className="m-0">{formatDuration(t.timeout_s)}</dd>
        {t.entry_point && (
          <>
            <dt className="text-t2">נקודת כניסה</dt>
            <dd className="m-0"><Ltr mono>{t.entry_point}</Ltr></dd>
          </>
        )}
        {t.condition && (
          <>
            <dt className="text-t2">התנאי</dt>
            <dd className="m-0"><Ltr mono>{t.condition}</Ltr></dd>
          </>
        )}
        {t.job && (
          <>
            <dt className="text-t2">מפעילה את</dt>
            <dd className="m-0"><AppLink to={`/hub/job/${t.job}`} className="text-pri-ink"><Ltr mono>{t.job}</Ltr></AppLink></dd>
          </>
        )}
        {t.code && (
          <>
            <dt className="text-t2">הקוד</dt>
            <dd className="m-0"><CodeLink to={t.code} /></dd>
          </>
        )}
      </dl>
      {!!t.builds?.length && (
        <div className="grid gap-1.5">
          <b className="text-sm">טבלאות שהיא כותבת</b>
          <div className="flex flex-wrap gap-1.5">{t.builds.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />)}</div>
        </div>
      )}
    </section>
  );
}

/** What one job is, as the page of its own (round 9): a header, the steps in order, and what it does and when it runs. */
function Body({ job, d }: { job: Job; d: HubData }) {
  const [pick, setPick] = useState('');
  const phone = usePhone();
  // a phone opens one task in place, and can close it ('-')
  const sel = job.tasks.find((t) => t.key === pick) ?? (phone && pick === '-' ? undefined : job.tasks[0]);
  const title = jobTitle(job.id, job.name);
  const look = jobLook(job.id);
  useBarTitle(title, [{ label: 'משימות מתוזמנות', to: '/hub/jobs' }]);
  const { nodes, edges } = useMemo(() => {
    const edges = job.tasks.flatMap((t) => t.depends_on.map((x) => ({ from: x.task, to: t.key, label: x.outcome })));
    const dep = depths(job.tasks.map((t) => t.key), edges);
    const nodes: DagNode[] = job.tasks.map((t) => ({
      id: t.key,
      col: dep.get(t.key) ?? 0,
      label: `משימה ${t.key}`,
      selected: t.key === sel?.key,
      tone: t.kind === 'condition' ? 'warn' : t.kind === 'for_each' || t.kind === 'run_job' ? 'pri' : 'plain',
      render: (
        <>
          <span title={t.key} className="min-w-0"><Ltr mono className="block truncate text-xs font-semibold">{t.key}</Ltr></span>
          <span className="truncate text-xs text-t2">{KIND_LABEL[t.kind]}</span>
        </>
      ),
    }));
    return { nodes, edges };
  }, [job, sel?.key]);
  if (phone)
    return (
      <PhoneJob
        job={job}
        d={d}
        sel={sel}
        onPick={setPick}
        panel={(t) => <TaskPanel t={t} d={d} />}
        diagram={(choose) => <Dag bare nodes={nodes} edges={edges} nodeW={228} nodeH={52} gapX={44} gapY={10} label={`גרף המשימות של ${job.name}`} onSelect={choose} />}
      />
    );
  return (
    <>
      <EntryHeader
        as="h2"
        icon={look.icon}
        tone={look.tone}
        title={title}
        subtitle={<><Ltr mono>{job.name}</Ltr>{job.schedule?.time ? <> · כל יום ב־<Ltr>{job.schedule.time}</Ltr></> : null}</>}
        tags={
          <>
            <Chip tone={job.kind === 'pipeline' ? 'level' : 'neutral'}>{job.kind === 'pipeline' ? 'pipeline' : 'job'}</Chip>
            {job.tasks.length > 0 && <Chip>{job.tasks.length} משימות</Chip>}
            {job.max_concurrent_runs ? <Chip>{job.max_concurrent_runs === 1 ? 'הרצה אחת בכל פעם' : `עד ${job.max_concurrent_runs} הרצות במקביל`}</Chip> : null}
          </>
        }
      />

      <BoxGrid cols={2} min="22rem" label={`על ${title}`}>
        {job.tasks.length > 0 ? (
          <Box title="שלבי המשימה" icon={<ListOrdered />} bodyClassName="grid gap-1.5 p-3">
            {job.tasks.map((t, i) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={t.key === sel?.key}
                onClick={() => setPick(t.key)}
                className={cn(
                  'motion-state flex min-h-ctl w-full min-w-0 items-center gap-3 rounded-md border bg-s1 px-2.5 py-1.5 text-start text-sm text-t1 transition-colors hover:bg-fill-2',
                  t.key === sel?.key ? 'border-pri ring-1 ring-pri' : 'border-bd',
                )}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-sm bg-fill-2 text-xs font-bold tabular-nums text-t1">{i + 1}</span>
                <Ltr mono className="min-w-0 flex-1 truncate font-semibold">{t.key}</Ltr>
                <span className="shrink-0 text-xs text-t2">{KIND_LABEL[t.kind]}</span>
              </button>
            ))}
          </Box>
        ) : (
          <Box title="pipeline דקלרטיבי" icon={<Workflow />}>
            <p className="m-0 text-sm">ב־Lakeflow Declarative Pipelines לא כותבים משימות ותלויות. מצהירים על הטבלאות, והמערכת מסיקה בעצמה את סדר ההרצה.</p>
          </Box>
        )}

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
          <Box title="מה המשימה עושה" icon={<Lightbulb />}>
            <p className="m-0 text-sm"><IsoNode>{job.summary ?? job.description}</IsoNode></p>
            {job.why && <p className="m-0 mt-2 text-sm text-t2"><b className="text-t1">למה זה בנוי כך: </b><IsoNode>{job.why}</IsoNode></p>}
            <p className="m-0 mt-2 text-sm text-t2">הגדרה: <CodeLink to={job.code} label={job.code.path} /></p>
          </Box>
          <Box title="לוח זמנים" icon={<Clock />}>
            {job.schedule?.time ? (
              <p className="m-0 text-sm"><b dir="ltr" className="tabular-nums">{job.schedule.time}</b> כל יום, <Ltr>{job.schedule.timezone}</Ltr></p>
            ) : (
              <p className="m-0 text-sm text-t2">מופעל ידנית, או על ידי job אחר.</p>
            )}
          </Box>
          {job.parameters && job.parameters.length > 0 && (
            <Box title="פרמטרים" icon={<SlidersHorizontal />}>
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {job.parameters.map((p) => <li key={p.name}><Chip><Ltr mono>{p.name}</Ltr></Chip></li>)}
              </ul>
            </Box>
          )}
        </div>
      </BoxGrid>

      {job.tasks.length > 0 && (
        <Section id="graph" title="גרף המשימות" icon={<Workflow />} hint="כל חץ אומר: המשימה בקצהו מחכה לזו שבתחילתו. לחץ על משימה כדי לראות את הפרטים. בטלפון הגרף נגלל הצידה.">
          <Dag nodes={nodes} edges={edges} nodeW={228} nodeH={52} gapX={44} gapY={10} label={`גרף המשימות של ${job.name}`} onSelect={setPick} />
          {sel && <TaskPanel t={sel} d={d} />}
        </Section>
      )}
    </>
  );
}

export default function JobPage({ params }: { params: { id?: string } }) {
  const phone = usePhone();
  return (
    <HubPage title={<Ltr mono className="text-base [overflow-wrap:anywhere]">{params.id ?? ''}</Ltr>} phoneTitle={phone ? jobTitle(params.id ?? '', params.id ?? 'job') : (params.id ?? 'job')} back="/hub/jobs">
      {(d) => {
        const job = d.jobs.find((j) => j.id === params.id);
        if (!job) return <Missing what="את ה־job" to="/hub/jobs" back="לרשימת ה־jobs" />;
        return <Body job={job} d={d} />;
      }}
    </HubPage>
  );
}
