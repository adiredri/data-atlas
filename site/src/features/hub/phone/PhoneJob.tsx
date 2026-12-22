import { Chip, IsoNode, Ltr } from '@/ui';
import { Station } from '@/ui/Station';
import { Fold } from '@/features/library/Fold';
import { CodeLink } from '../HubFrame';
import { KIND_LABEL, jobTitle } from '../lib';
import type { HubData, Job, Task } from '../types';
import { DiagramButton } from './Diagram';

interface Props {
  job: Job;
  d: HubData;
  sel: Task | undefined;
  onPick: (k: string) => void;
  panel: (t: Task) => React.ReactNode;
  diagram: (pick: (k: string) => void) => React.ReactNode;
}

/** One job on a phone: what it does, then its tasks as vertical stations. A tap opens a task in place. */
export function PhoneJob({ job, sel, onPick, panel, diagram }: Props) {
  return (
    <>
      <p className="m-0 text-md">
        <IsoNode>{job.summary ?? job.description}</IsoNode>
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Ltr mono className="text-sm text-t2 [overflow-wrap:anywhere]">
          {job.name}
        </Ltr>
        <Chip tone={job.kind === 'pipeline' ? 'level' : 'neutral'}>{job.kind === 'pipeline' ? 'pipeline' : 'job'}</Chip>
        {job.tasks.length > 0 && <Chip>{job.tasks.length} משימות</Chip>}
        {job.max_concurrent_runs ? <Chip>{job.max_concurrent_runs === 1 ? 'הרצה אחת בכל פעם' : `עד ${job.max_concurrent_runs} הרצות במקביל`}</Chip> : null}
        {job.schedule?.time ? (
          <Chip tone="ok" dot>
            כל יום ב־<span dir="ltr">{job.schedule.time}</span> (<Ltr>{job.schedule.timezone}</Ltr>)
          </Chip>
        ) : (
          <Chip>מופעל ידנית, או על ידי job אחר</Chip>
        )}
      </div>
      {job.tasks.length === 0 ? (
        <p className="m-0 rounded-lg border border-bd bg-s1 p-3 text-sm">ב־Lakeflow Declarative Pipelines לא כותבים משימות ותלויות. מצהירים על הטבלאות, והמערכת מסיקה בעצמה את סדר ההרצה.</p>
      ) : (
        <ol aria-label="שלבי המשימה" className="m-0 grid list-none rounded-lg border border-bd bg-s1 px-3 py-1">
          {job.tasks.map((t, i) => {
            const on = t.key === sel?.key;
            return (
              <li key={t.key} className="flex items-stretch gap-2.5">
                <Station state={on ? 'current' : 'started'} first={i === 0} last={i === job.tasks.length - 1} />
                <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2 py-1">
                  <button type="button" aria-expanded={on} onClick={() => onPick(on ? '-' : t.key)} className="grid min-h-13 content-center border-0 bg-transparent p-0 text-start text-t1">
                    <Ltr mono className="truncate text-end text-sm font-semibold">
                      {t.key}
                    </Ltr>
                    <span className="text-xs text-t2">{KIND_LABEL[t.kind]}</span>
                  </button>
                  {on && panel(t)}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {job.tasks.length > 0 && (
        <DiagramButton title={`גרף המשימות של ${jobTitle(job.id, job.name)}`}>
          {(close) =>
            diagram((k) => {
              onPick(k);
              close();
            })
          }
        </DiagramButton>
      )}
      {job.why && (
        <Fold title="למה זה בנוי כך">
          <p className="m-0 text-sm">
            <IsoNode>{job.why}</IsoNode>
          </p>
        </Fold>
      )}
      {job.parameters && job.parameters.length > 0 && (
        <Fold title="פרמטרים" hint={`${job.parameters.length} פרמטרים`}>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {job.parameters.map((p) => (
              <li key={p.name}>
                <Chip>
                  <Ltr mono>{p.name}</Ltr>
                </Chip>
              </li>
            ))}
          </ul>
        </Fold>
      )}
      <p className="m-0 flex min-h-touch flex-wrap items-center gap-1 text-sm text-t2">
        הגדרה: <CodeLink to={job.code} label={job.code.path} />
      </p>
    </>
  );
}
