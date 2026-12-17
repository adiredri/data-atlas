import { ArrowLeft, ArrowRight, ChevronDown, ChevronLeft, type LucideProps } from 'lucide-react';
import { cn } from './cn';

/*
  Direction-aware icons. The site is RTL, so "forward" points LEFT and "back" points RIGHT.
  The characters ‹ and › are mirrored by the bidi algorithm and pointed the wrong way, so they are never used: use these SVG icons.
  One icon set: Lucide, stroke 2, centred in its box.
*/

/** "back": at the top-right of a screen, pointing right (out). */
export function IconBack(props: LucideProps) {
  return <ArrowRight aria-hidden="true" {...props} />;
}
/** a trailing arrow on an action ("next", "continue", "run"): points left, the reading direction. */
export function IconForward(props: LucideProps) {
  return <ArrowLeft aria-hidden="true" {...props} />;
}
/** the end of a row that opens another screen: a chevron pointing left. */
export function IconEnter(props: LucideProps) {
  return <ChevronLeft aria-hidden="true" {...props} />;
}
/** an accordion arrow: points left when closed and down when open (never up); it turns with a spring. */
export function IconExpand({ open, className, ...props }: LucideProps & { open: boolean }) {
  return (
    <ChevronDown
      aria-hidden="true"
      className={cn('transition-transform duration-300 ease-spring', open ? 'rotate-0' : 'rotate-90', className)}
      {...props}
    />
  );
}
