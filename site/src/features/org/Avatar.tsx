import { cn, DOMAIN_BG } from '@/ui';
import { divisionDomain, initials } from './lib';
import type { Person } from './types';

const SIZE = { sm: 'size-9 text-xs', md: 'size-12 text-sm', lg: 'size-20 text-xl' } as const;

/**
 * A person's portrait, or their initials when no portrait was generated. Portraits are 160px WebP files
 * loaded lazily; the learner's own card shows their uploaded photo instead. The small dot carries the division colour; the division name is always written next to it.
 */
export function Avatar({ person, division, size = 'md', className }: { person: Person; division: string; size?: keyof typeof SIZE; className?: string }) {
  const dot = DOMAIN_BG[divisionDomain(division)];
  const src = person.photo ?? (person.portrait ? `${import.meta.env.BASE_URL}org/portraits/${person.portrait}` : null);
  return (
    <span className={cn('relative inline-grid shrink-0 place-items-center rounded-full', SIZE[size], className)}>
      {src ? (
        <img src={src} alt="" width={160} height={160} loading="lazy" decoding="async" className="size-full rounded-full border border-bd bg-s2 object-cover" />
      ) : (
        <span aria-hidden="true" className="grid size-full place-items-center rounded-full border border-bd bg-s2 font-semibold text-t1">
          {initials(person.name_he)}
        </span>
      )}
      <span aria-hidden="true" className={cn('absolute -bottom-px -end-px size-3 rounded-full border-2 border-s1', dot)} />
    </span>
  );
}
