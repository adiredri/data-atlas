import { ChevronDown } from 'lucide-react';
import { cn } from './cn';

/**
 * The chevron of anything that opens and closes in place (round 7, G3): closed it points to the start side (right in RTL),
 * open it points down, and it turns smoothly between the two. Use it for menu sections, filter groups and the sidebar.
 */
export function DisclosureChevron({ open, className }: { open: boolean; className?: string }) {
  return (
    <ChevronDown
      aria-hidden="true"
      data-open={open || undefined}
      className={cn(
        'size-4 shrink-0 text-t3 transition-transform duration-200 ease-out motion-reduce:transition-none',
        !open && 'rtl:-rotate-90 ltr:rotate-90',
        className,
      )}
    />
  );
}
