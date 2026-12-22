import { SegmentedControl, cn, usePhone } from '@/ui';
import { TEXT_SCALES, type TextScale } from './prefs';

/** The names of the steps on a phone, in the order of TEXT_SCALES. */
const NAMES: Record<TextScale, string> = { 100: 'רגיל', 115: 'גדול', 130: 'גדול יותר', 150: 'גדול מאוד' };

/**
 * Text size as a stepped slider (board K-10): a small "א" at one end, a large "א" at the other, one dot per step, and a
 * live preview line that grows with the choice. The dots are radio buttons, so it works with keyboard, touch and screen readers.
 */
export function TextSize({ value, onValueChange }: { value: TextScale; onValueChange: (v: TextScale) => void }) {
  const at = TEXT_SCALES.indexOf(value);
  const last = TEXT_SCALES.length - 1;
  const phone = usePhone();
  const preview = (
    <p className="m-0 rounded-md bg-fill px-3.5 py-3 text-t1" style={{ fontSize: `${value}%` }}>
      כך ייראה הטקסט באתר: ‏SELECT * FROM commissions
    </p>
  );
  // a phone shows the steps as named segments (board K-10, phone): four dots are too small a target for a thumb
  if (phone)
    return (
      <div className="grid gap-3">
        <SegmentedControl label="גודל טקסט" items={TEXT_SCALES.map((s) => ({ value: String(s), label: NAMES[s] }))} value={String(value)} onValueChange={(v) => onValueChange(Number(v) as TextScale)} />
        {preview}
      </div>
    );
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="text-sm font-semibold text-t2">
          א
        </span>
        <div role="radiogroup" aria-label="גודל טקסט" className="relative flex h-touch flex-1 items-center justify-between">
          <span aria-hidden="true" className="absolute inset-x-3 h-1.5 rounded-full bg-fill" />
          <span aria-hidden="true" className="motion-spring absolute inset-s-3 h-1.5 rounded-full bg-pri" style={{ width: `calc((100% - 1.5rem) * ${at / last})` }} />
          {TEXT_SCALES.map((s, i) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={s === value}
              aria-label={`${s}%`}
              onClick={() => onValueChange(s)}
              className="relative grid size-touch place-items-center border-0 bg-transparent p-0"
            >
              <span aria-hidden="true" className={cn('motion-spring block rounded-full shadow-2', i <= at ? 'bg-pri' : 'bg-s1', s === value ? 'size-6 ring-4 ring-pri-s' : 'size-3')} />
            </button>
          ))}
        </div>
        <span aria-hidden="true" className="text-xl font-semibold text-t2">
          א
        </span>
      </div>
      {preview}
    </div>
  );
}
