import { useState } from 'react';
import { ArrowLeft, Clock, RefreshCw, Server, ShieldCheck, Zap } from 'lucide-react';
import { Chip, IsoNode, Ltr, SegmentedControl, AppLink } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { Tile, type TileTone } from '@/ui/kit';
import { HubPage } from './HubFrame';

const KINDS = [
  { value: 'all', label: 'הכול' },
  { value: 'scheduled', label: 'מתוזמנות' },
  { value: 'manual', label: 'ידניות' },
];
const LOOK: Array<{ icon: React.ReactNode; tone: TileTone }> = [
  { icon: <Server />, tone: 'gray' },
  { icon: <Zap />, tone: 'yellow' },
  { icon: <ShieldCheck />, tone: 'purple' },
  { icon: <RefreshCw />, tone: 'teal' },
];

export default function JobsPage() {
  const [kind, setKind] = useState('all');
  return (
    <HubPage
      title="משימות מתוזמנות"
      phoneTitle="משימות ו־jobs"
      lead="מה רץ, מתי, ובאיזה סדר. כל job הוא גרף של משימות, ולכל משימה יש תלויות, ניסיונות חוזרים וגבול זמן."
      filters={(d) => (
        <FilterBar id="hub-jobs" label="סינון המשימות" count={kind === 'all' ? 0 : 1} onClear={() => setKind('all')} summary={KINDS.find((k) => k.value === kind)?.label} end={<span className="px-1 text-sm text-t2 tabular-nums">{d.jobs.length} משימות</span>}>
          <FilterField label="הפעלה">
            <SegmentedControl label="סוג הפעלה" items={KINDS} value={kind} onValueChange={setKind} />
          </FilterField>
        </FilterBar>
      )}
    >
      {(d) => (
        <ul className="m-0 grid list-none gap-2.5 p-0">
          {d.jobs
            .filter((j) => kind === 'all' || (kind === 'scheduled' ? Boolean(j.schedule?.time) : !j.schedule?.time))
            .map((j, i) => {
              const look = LOOK[i % LOOK.length]!;
              return (
                <li key={j.id}>
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-bd bg-s1 p-3.5 shadow-1">
                    <Tile icon={look.icon} tone={look.tone} size="l" />
                    <div className="grid min-w-0 flex-1 basis-56 gap-1">
                      <h3 className="m-0 text-md font-semibold [overflow-wrap:anywhere]">
                        <Ltr mono className="text-base">{j.name}</Ltr>
                      </h3>
                      <p className="m-0 text-sm text-t2"><IsoNode>{j.summary ?? j.description}</IsoNode></p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chip tone={j.kind === 'pipeline' ? 'level' : 'neutral'}>{j.kind === 'pipeline' ? 'pipeline' : 'job'}</Chip>
                        <Chip>{j.tasks.length} משימות</Chip>
                        {j.schedule?.time ? <Chip tone="ok" dot><Clock aria-hidden="true" className="size-3" />כל יום ב־<span dir="ltr">{j.schedule.time}</span></Chip> : <Chip>מופעל ידנית</Chip>}
                      </div>
                    </div>
                    <AppLink to={`/hub/job/${j.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-pri-ink no-underline">
                      לפרטים
                      <ArrowLeft aria-hidden="true" className="size-4" />
                      <span className="sr-only">: {j.name}</span>
                    </AppLink>
                  </div>
                </li>
              );
            })}
        </ul>
      )}
    </HubPage>
  );
}
