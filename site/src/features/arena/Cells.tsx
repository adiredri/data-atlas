import { Check } from 'lucide-react';
import { cn } from '@/ui/cn';
import { LINE_BG, LINE_TEXT, type LineId } from '@/ui/MapPanel';

/** The square of one exercise at the start of a list row: empty while open, filled with a check once solved (the shape says it, not only the colour). */
export function CheckCell({ line, solved, className }: { line: LineId; solved: boolean; className?: string }) {
  return (
    <span aria-hidden="true" data-solved={solved || undefined} className={cn('grid size-5 shrink-0 place-items-center rounded-cell border-2', LINE_TEXT[line], solved ? cn('border-current', LINE_BG[line]) : 'cell-open', className)}>
      {solved && <Check className="size-3.5 text-s1" strokeWidth={4} />}
    </span>
  );
}

/**
 * One small square per exercise, the solved ones first (UX10). It is a picture of a count that is always written next to it, so it is
 * hidden from screen readers. `dense` draws smaller squares, for a topic with many exercises.
 */
export function Cells({ line, total, solved, dense, className }: { line: LineId; total: number; solved: number; dense?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex flex-wrap content-start', dense ? 'gap-1' : 'gap-1.5', LINE_TEXT[line], className)}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={cn('rounded-cell', dense ? 'size-3.5 border' : 'size-5 border-2', i < solved ? cn('border-current', LINE_BG[line]) : 'cell-open')} />
      ))}
    </span>
  );
}

/** What a filled and an empty square mean. */
export function CellLegend({ line }: { line: LineId }) {
  return (
    <ul aria-label="מקרא" className="m-0 flex list-none gap-4 p-0 text-sm text-t2">
      {[true, false].map((done) => (
        <li key={String(done)} className="flex items-center gap-1.5">
          <Cells line={line} total={1} solved={done ? 1 : 0} />
          {done ? 'נפתר' : 'פתוח'}
        </li>
      ))}
    </ul>
  );
}
