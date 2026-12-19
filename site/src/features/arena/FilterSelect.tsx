import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/ui/cn';

/**
 * A compact dropdown for a filter bar (round 8, G8): as wide as its longest choice, not the bar. A native select, so it works
 * with the keyboard and on a phone's picker; a set value gets the navy ring the toggle chips use.
 */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
  active,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: ReactNode }>;
  /** the filter is set (not "all") */
  active?: boolean;
  className?: string;
}) {
  return (
    <span className="relative inline-flex min-w-0 items-center">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'motion-state h-7 max-w-48 min-w-0 cursor-pointer appearance-none truncate rounded-sm border bg-s1 ps-2 pe-7 text-sm text-t1 transition-colors hover:bg-fill-2',
          active ? 'border-transparent bg-pri-s font-semibold text-pri-ink ring-2 ring-inset ring-pri' : 'border-bd font-medium',
          className,
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute inset-e-2 size-3.5 text-t3" />
    </span>
  );
}
