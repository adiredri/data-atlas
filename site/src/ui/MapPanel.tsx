import type { ReactNode } from 'react';
import { cn } from './cn';

/** The five lines of the learning map (UX10). A colour always means the same subject, and a label always sits next to it. */
export type LineId = 'core' | 'sql' | 'python' | 'git' | 'cloud';
export const LINE_LABEL: Record<LineId, string> = { core: 'ליבה', sql: 'SQL', python: 'Python', git: 'Git', cloud: 'ענן ותשתית' };
export const LINE_VAR: Record<LineId, string> = {
  core: 'var(--line-core)',
  sql: 'var(--line-sql)',
  python: 'var(--line-python)',
  git: 'var(--line-git)',
  cloud: 'var(--line-cloud)',
};
export const LINE_BG: Record<LineId, string> = { core: 'bg-line-core', sql: 'bg-line-sql', python: 'bg-line-python', git: 'bg-line-git', cloud: 'bg-line-cloud' };
export const LINE_TEXT: Record<LineId, string> = {
  core: 'text-line-core',
  sql: 'text-line-sql',
  python: 'text-line-python',
  git: 'text-line-git',
  cloud: 'text-line-cloud',
};
export const LINES: readonly LineId[] = ['core', 'sql', 'python', 'git', 'cloud'];

/** The line a language or an academy belongs to; everything else is the core line. */
export const lineOf = (key: string | null | undefined): LineId => (key && key !== 'core' && key in LINE_LABEL ? (key as LineId) : 'core');

const W = 1160;
const H = 480;
const MERIDIANS = Array.from({ length: 17 }, (_, i) => (i - 3) * 110);
const PARALLELS = Array.from({ length: 6 }, (_, j) => (j * H) / 5);
const GRATICULE = [
  ...MERIDIANS.map((x) => `M${x} 0Q${x + 70} ${H / 2} ${x} ${H}`),
  ...PARALLELS.map((y) => `M0 ${y}Q${W / 2} ${y + 26} ${W} ${y}`),
].join('');

/** A panel drawn like a page of an atlas: the map colour with a quiet graticule behind the content. */
export function MapPanel({ children, className, as: Tag = 'section', label }: { children: ReactNode; className?: string; as?: 'section' | 'div'; label?: string }) {
  return (
    <Tag aria-label={label} className={cn('relative isolate min-w-0 overflow-hidden rounded-2xl border border-bd bg-map', className)}>
      <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 -z-10 size-full text-grat">
        <path d={GRATICULE} fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      {children}
    </Tag>
  );
}

/** The short coloured bar that starts a row: the line the row belongs to. */
export function LineBar({ line, className }: { line: LineId; className?: string }) {
  return <i aria-hidden="true" className={cn('block w-1.5 shrink-0 self-stretch rounded-full', LINE_BG[line], className)} />;
}

/**
 * Progress drawn as a line of the map (UX10): the travelled part is solid, the rest is pale, and a stop marks where the learner is.
 * `target` (0 to 100) adds a second stop for a goal; say what it is in the text next to the line.
 */
export function LineMeter({ line = 'core', value, target, label, className }: { line?: LineId; value: number; target?: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label} className={cn('flex h-5 min-w-0 items-center px-2', LINE_TEXT[line], className)}>
      <div className="relative h-1.5 flex-1">
        <i className="absolute inset-0 -mx-2 rounded-full bg-current opacity-25" />
        <i className="motion-layer absolute inset-y-0 start-0 -ms-2 rounded-full bg-current transition-[width]" style={{ width: `calc(${v}% + var(--spacing) * 2)` }} />
        {target !== undefined && (
          <i className="absolute top-1/2 size-4 -translate-y-1/2 rounded-full border-3 border-current bg-s1" style={{ insetInlineStart: `calc(${target}% - var(--spacing) * 2)` }} />
        )}
        <i className="absolute top-1/2 size-4 -translate-y-1/2 rounded-full border-3 border-s1 bg-current shadow-1" style={{ insetInlineStart: `calc(${v}% - var(--spacing) * 2)` }} />
      </div>
    </div>
  );
}
