import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { cn } from './cn';
import { Popover } from './Menu';

/**
 * An (i) button that opens a small card with the long explanation (round 4, R1/R4). Long leads, helper text ("3-20 characters")
 * and "what is this" notes live here instead of in the page, so the page stays short. Works with mouse, keyboard and touch.
 * `label` is the accessible name of the button and of the card.
 */
export function InfoTip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <Popover
      label={label}
      className="max-w-72 text-t1"
      trigger={
        <button
          type="button"
          aria-label={label}
          className={cn('hit-area motion-state inline-grid size-6 shrink-0 place-items-center rounded-full border-0 bg-transparent text-t3 transition-colors hover:bg-fill-2 hover:text-t1', className)}
        >
          <Info className="size-4" aria-hidden="true" />
        </button>
      }
    >
      {children}
    </Popover>
  );
}
