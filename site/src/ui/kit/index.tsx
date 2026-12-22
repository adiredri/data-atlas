import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../cn';
import { TONE_TEXT } from '../shell/Nav';

/*
  Small building blocks of the approved Apple-style kit (course/redesign/v2) that the page restyles share:
  the coloured icon tile, the tag, the lesson segments and the surface card. Colours come from tokens only.
*/

export type TileTone = 'navy' | 'blue' | 'green' | 'orange' | 'red' | 'indigo' | 'teal' | 'pink' | 'purple' | 'yellow' | 'gray';
export type TileSize = 's' | 'm' | 'l' | 'xl';

const TONE: Record<TileTone, string> = { ...TONE_TEXT, gray: 'text-t3' };
const SIZE: Record<TileSize, string> = {
  s: 'size-7.5 rounded-sm [&_svg]:size-4',
  m: 'size-9 rounded-sm [&_svg]:size-5',
  l: 'size-12 rounded-md [&_svg]:size-6',
  xl: 'size-16 rounded-md [&_svg]:size-8',
};

/** The outlined icon square, in a line colour, that marks an area, module or kind of item. The icon is decorative. */
export function Tile({ icon, tone = 'navy', size = 'l', className }: { icon: ReactNode; tone?: TileTone; size?: TileSize; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('tile-line inline-grid shrink-0 place-items-center bg-s1', TONE[tone], SIZE[size], className)}>
      {icon}
    </span>
  );
}

/** Where each area sits on the colour wheel: the same tone is used by the sidebar, the home cards and the headers. */
export const AREA_TONE: Record<string, TileTone> = {
  home: 'blue',
  path: 'blue',
  sql: 'orange',
  python: 'green',
  arena: 'red',
  interview: 'pink',
  hub: 'teal',
  org: 'indigo',
  library: 'orange',
  git: 'purple',
  ai: 'indigo',
  progress: 'blue',
};

type TagTone = 'navy' | 'green' | 'orange' | 'red' | 'gray';
const TAG: Record<TagTone, string> = {
  navy: 'bg-pri-s text-pri-ink',
  green: 'bg-ok-s text-ok-ink',
  orange: 'bg-warn-s text-warn',
  red: 'bg-bad-s text-bad-ink',
  gray: 'bg-fill text-t2',
};
/** A small square-cornered label: borderless, tinted background, 24px high. */
export function Tag({ tone = 'gray', icon, children, className }: { tone?: TagTone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1 rounded-sm px-2 text-xs font-semibold whitespace-nowrap [&_svg]:size-3.5', TAG[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

/** One segment per lesson: done = navy, current = half, the rest grey. Never a thin line under the whole card. */
export function Segs({ total, done, current = true, className }: { total: number; done: number; current?: boolean; className?: string }) {
  const n = Math.max(1, Math.min(total, 24));
  return (
    <div aria-hidden="true" className={cn('flex gap-1', className)}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={cn('h-1.5 flex-1 rounded-full', i < done ? 'bg-pri' : i === done && current ? 'bg-[linear-gradient(270deg,var(--pri)_50%,var(--pri-m)_50%)]' : 'bg-fill')} />
      ))}
    </div>
  );
}

/** The surface every kit screen is made of: white cell, a hairline around it. */
export function Surface({ className, children, as: Tag = 'div' }: { className?: string; children: ReactNode; as?: 'div' | 'section' | 'li' | 'article' }) {
  return <Tag className={cn('rounded-xl border border-bd bg-s1 p-4 lg:p-5', className)}>{children}</Tag>;
}

/** A small round tick for a finished step (the green check of "done"). */
export function DoneCheck({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('inline-grid size-5.5 shrink-0 place-items-center rounded-full bg-ok text-on-sys', className)}>
      <Check className="size-3.5" strokeWidth={3.4} />
    </span>
  );
}

/** Section heading of the home page and the lists: one step above body text, bold (the "section title" of the type scale, ADR 0027, amended). */
export function SectionTitle({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <h2 id={id} className={cn('text-lg font-bold lg:text-xl', className)}>
      {children}
    </h2>
  );
}
