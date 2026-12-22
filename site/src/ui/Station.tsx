import { Check } from 'lucide-react';
import { cn } from './cn';
import { LINE_TEXT, type LineId } from './MapPanel';

/** done: full with a check; current: full with a halo; started: a ring with a dot; open: an empty ring. The shape tells the state, not only the colour. */
export type StationState = 'done' | 'current' | 'started' | 'open';

/**
 * One stop of a vertical line of the map (UX10). It is as tall as its row (`self-stretch`), so rows without a gap draw one continuous line.
 * The part of the line that was already travelled is solid, the rest is pale. `n` writes a number in the stop (stages).
 */
export function Station({
  line = 'core',
  state,
  first,
  last,
  bare,
  n,
}: {
  line?: LineId;
  state: StationState;
  first?: boolean;
  last?: boolean;
  /** the stop alone, without the line (a folded rail) */
  bare?: boolean;
  n?: number;
}) {
  const full = state === 'done' || state === 'current';
  const big = n !== undefined;
  return (
    <span aria-hidden="true" data-station={state} className={cn('relative grid shrink-0 place-items-center', big ? 'w-8' : 'w-6', !bare && 'self-stretch', LINE_TEXT[line])}>
      {!bare && !first && <i className={cn('absolute top-0 bottom-1/2 w-1.5 bg-current', state === 'open' && 'opacity-30')} />}
      {!bare && !last && <i className={cn('absolute top-1/2 bottom-0 w-1.5 bg-current', state !== 'done' && 'opacity-30')} />}
      <i
        className={cn(
          'relative grid place-items-center rounded-full border-current not-italic',
          big ? 'size-7 border-3 text-xs font-bold' : 'size-4.5 border-3',
          full ? 'bg-current' : 'bg-s1',
          state === 'current' && 'station-halo',
        )}
      >
        {state === 'done' ? (
          <Check className={cn('text-s1', big ? 'size-4' : 'size-3')} strokeWidth={4} />
        ) : big ? (
          <span className={cn('tabular-nums', full ? 'text-s1' : 'text-t1')}>{n}</span>
        ) : state === 'started' ? (
          <span className="size-1.5 rounded-full bg-current" />
        ) : null}
      </i>
    </span>
  );
}
