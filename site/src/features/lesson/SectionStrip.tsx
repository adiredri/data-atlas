import { cn } from '@/ui';
import { LINE_TEXT, type LineId } from '@/ui/MapPanel';

/** The short name of each part, for the station labels (words from the full heading, which stays the accessible name). */
export const PART_LABEL: Record<string, string> = {
  field: 'פתיחה',
  concept: 'המושג',
  terms: 'מונחים',
  code: 'בתוך הקוד',
  play: 'שחק עם זה',
  why: 'למה בחרנו',
  quiz: 'בדיקת הבנה',
  bug: 'מצא את הבאג',
  architect: 'שאלת סניור',
  exercise: 'על הריפו',
};

/**
 * The parts of a lesson as the stations of its line: travelled parts are full, the open one is big, the rest are rings. Every station is a
 * button. The labels show where there is room (`labels`), otherwise the strip is a slim row of stops.
 */
export function SectionStrip({ parts, part, line, onGo, labels = false }: { parts: { id: string; heading: string }[]; part: number; line: LineId; onGo: (n: number) => void; labels?: boolean }) {
  return (
    <ol aria-label={`חלק ${part} מתוך ${parts.length} בשיעור`} className={cn('m-0 flex list-none p-0', LINE_TEXT[line])}>
      {parts.map((s, i) => {
        const n = i + 1;
        const on = n === part;
        const label = PART_LABEL[s.id] ?? s.heading;
        return (
          <li key={s.id} className="relative min-w-0 flex-1">
            {i > 0 && <i aria-hidden="true" className={cn('absolute start-0 end-1/2 top-2.75 h-1.5 bg-current', n > part && 'opacity-30')} />}
            {i < parts.length - 1 && <i aria-hidden="true" className={cn('absolute start-1/2 end-0 top-2.75 h-1.5 bg-current', n >= part && 'opacity-30')} />}
            <button
              type="button"
              onClick={() => onGo(n)}
              aria-current={on ? 'step' : undefined}
              aria-label={`חלק ${n}: ${s.heading}`}
              title={s.heading}
              className="hit-area group relative grid w-full justify-items-center gap-1 border-0 bg-transparent p-0"
            >
              <span className="grid h-7 place-items-center">
                <i className={cn('block rounded-full border-3 border-current', on ? 'station-halo size-5.5' : 'size-4', n <= part ? 'bg-current' : 'bg-s1 group-hover:bg-fill')} />
              </span>
              {labels && <span className={cn('max-w-full truncate px-0.5 text-xs', on ? 'font-bold text-t1' : 'text-t2 group-hover:text-t1')}>{label}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
