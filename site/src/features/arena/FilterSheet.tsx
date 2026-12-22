import { Modal, SegmentedControl, Switch } from '@/ui';
import { cn } from '@/ui/cn';
import { DIFFICULTY_LABEL, type Difficulty } from './problem';
import type { Filters } from './filters';

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="px-1 text-sm font-semibold text-t2">{label}</h3>
      {children}
    </section>
  );
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'min-h-touch shrink-0 rounded-full border px-3 text-sm font-semibold lg:min-h-ctl-sm',
        'motion-spring transition-colors',
        pressed ? 'border-transparent bg-pri-s text-pri-ink' : 'border-bd bg-s1 text-t2 hover:text-t1',
      )}
    >
      {children}
    </button>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  filters: Filters;
  set: (patch: Partial<Filters>) => void;
  reset: () => void;
  count: number;
  topics: [string, number][];
  topicLabel: (t: string) => string;
}

/**
 * The arena filter sheet (board S-03). No title: the only text on top is the "איפוס" (reset) button.
 * The choices apply as you pick them and the big button says how many exercises will show.
 */
export function FilterSheet({ open, onOpenChange, filters, set, reset, count, topics, topicLabel }: Props) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="סינון תרגילים" hideTitle hideClose fit>
      <div className="grid gap-5 pb-1">
        <div className="flex justify-end">
          <button type="button" onClick={reset} className="min-h-touch rounded-full border-0 bg-transparent px-2 text-base font-semibold text-pri-ink lg:min-h-ctl">
            איפוס
          </button>
        </div>
        <Group label="רמת קושי">
          <SegmentedControl
            label="רמת קושי"
            value={filters.difficulty}
            onValueChange={(v) => set({ difficulty: v as Difficulty | 'all' })}
            items={[
              { value: 'all', label: 'הכול' },
              { value: 'easy', label: DIFFICULTY_LABEL.easy },
              { value: 'medium', label: DIFFICULTY_LABEL.medium },
              { value: 'hard', label: DIFFICULTY_LABEL.hard },
            ]}
          />
        </Group>
        <Group label="נושא">
          <SegmentedControl
            label="שפה"
            value={filters.lang}
            onValueChange={(v) => set({ lang: v as Filters['lang'], topic: 'all', module: 'all' })}
            items={[
              { value: 'sql', label: 'SQL' },
              { value: 'python', label: 'Python' },
              { value: 'git', label: 'Git' },
              { value: 'cloud', label: 'ענן' },
              { value: 'design', label: 'תכנון' },
            ]}
          />
          {topics.length > 0 && (
            <div role="group" aria-label="תת-נושא" className="flex max-h-44 flex-wrap gap-2 overflow-y-auto pt-1">
              {topics.map(([t, n]) => (
                <Chip key={t} pressed={filters.topic === t} onClick={() => set({ topic: filters.topic === t ? 'all' : t })}>
                  {topicLabel(t)} ({n})
                </Chip>
              ))}
            </div>
          )}
        </Group>
        <div className="flex min-h-touch items-center justify-between gap-3 rounded-lg bg-fill-2 px-3 text-base font-semibold lg:min-h-ctl">
          <span id="arena-interview-only">שאלות ראיון בלבד</span>
          <Switch checked={filters.interview} onCheckedChange={(v) => set({ interview: v })} aria-labelledby="arena-interview-only" />
        </div>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="motion-spring hover-lift h-touch w-full rounded-full border-0 bg-pri text-base font-semibold text-on-pri shadow-brand hover:bg-pri-2"
        >
          הצגת {count} תרגילים
        </button>
      </div>
    </Modal>
  );
}
