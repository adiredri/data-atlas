import type { ReactNode } from 'react';
import { cn } from '@/ui';

/**
 * A single choice among a few, as wrapping pill buttons (radio semantics). Unlike a segmented control it never gets
 * wider than the screen, so it survives the largest text size on a 360px phone.
 */
export function Choice<T extends string>({
  label,
  items,
  value,
  onValueChange,
}: {
  label: string;
  items: Array<{ value: T; label: string; icon?: ReactNode }>;
  value: T;
  onValueChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="radio"
          aria-checked={value === it.value}
          onClick={() => onValueChange(it.value)}
          className={cn(
            'motion-press inline-flex min-h-touch items-center gap-2 rounded-full border px-3.5 text-sm [&_svg]:size-4.5 font-semibold transition-colors lg:min-h-ctl',
            value === it.value ? 'border-pri bg-pri-s text-pri-ink' : 'border-bd bg-s1 text-t1 hover:bg-s2',
          )}
        >
          {it.icon}
          {it.label}
        </button>
      ))}
    </div>
  );
}
