import { CardShell, Chip, IsoNode, Ltr } from '@/ui';
import { HubPage } from './HubFrame';

export default function JobsPage() {
  return (
    <HubPage title="משימות ו־jobs" lead="מה רץ, מתי, ובאיזה סדר. כל job הוא גרף של משימות, ולכל משימה יש תלויות, ניסיונות חוזרים וגבול זמן.">
      {(d) => (
        <ul className="m-0 grid list-none gap-3 p-0">
          {d.jobs.map((j) => (
            <li key={j.id}>
              <CardShell to={`/hub/job/${j.id}`} className="gap-1.5">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
                  <h3 className="m-0 min-w-0 truncate text-lg font-semibold"><Ltr mono>{j.name}</Ltr></h3>
                  <span className="ms-auto flex flex-wrap items-center gap-1.5">
                    <Chip tone={j.kind === 'pipeline' ? 'level' : 'neutral'}>{j.kind === 'pipeline' ? 'pipeline' : 'job'}</Chip>
                    {j.schedule?.time ? <Chip tone="ok" dot>כל יום ב־{j.schedule.time}</Chip> : <Chip>מופעל ידנית</Chip>}
                    <Chip>{j.tasks.length} משימות</Chip>
                  </span>
                </div>
                <p className="m-0 text-md text-t2"><IsoNode>{j.summary ?? j.description}</IsoNode></p>
              </CardShell>
            </li>
          ))}
        </ul>
      )}
    </HubPage>
  );
}
