import type { HTMLAttributes, ReactNode } from 'react';
import { Check, CircleX, TriangleAlert } from 'lucide-react';
import { cn } from './cn';
import { IsoNode } from './bidi';

export type Tone = 'neutral' | 'level' | 'ok' | 'warn' | 'bad';
export type Domain = 'foundations' | 'generation' | 'ingestion' | 'storage' | 'processing' | 'serving' | 'cross';

export const DOMAIN_LABEL: Record<Domain, string> = {
  foundations: 'יסודות',
  generation: 'יצירת נתונים',
  ingestion: 'קליטה',
  storage: 'אחסון',
  processing: 'עיבוד',
  serving: 'הגשה',
  cross: 'נושאים חוצים',
};

export const DOMAIN_BG: Record<Domain, string> = {
  foundations: 'bg-dom-foundations',
  generation: 'bg-dom-generation',
  ingestion: 'bg-dom-ingestion',
  storage: 'bg-dom-storage',
  processing: 'bg-dom-processing',
  serving: 'bg-dom-serving',
  cross: 'bg-dom-cross',
};

const TONE: Record<Tone, string> = {
  neutral: 'border-transparent bg-fill text-t2',
  level: 'border-transparent bg-pri-s text-pri-ink',
  ok: 'border-transparent bg-ok-s text-ok-ink',
  warn: 'border-transparent bg-warn-s text-warn',
  bad: 'border-transparent bg-bad-s text-bad-ink',
};

/** The coloured dot used by status chips and domain chips. Always paired with a word, never colour alone. */
export function StatusDot({ className, tone }: { className?: string; tone?: Tone }) {
  const color = tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : tone === 'bad' ? 'bg-bad' : 'bg-current';
  return <span aria-hidden="true" data-status-dot="" data-tone={tone} className={cn('inline-block size-dot shrink-0 rounded-full', color, className)} />;
}

/**
 * A status cue that does not depend on colour: a check (ok), a triangle (warn) or a cross (bad), each a different shape.
 * Neutral and level tones fall back to the dot, since they carry no good/bad meaning. Pair it with a word, like the dot.
 */
export function StatusMark({ tone, className }: { tone?: Tone; className?: string }) {
  const cls = cn('size-3.5 shrink-0', className);
  if (tone === 'ok') return <Check aria-hidden="true" data-status-mark="ok" strokeWidth={3} className={cls} />;
  if (tone === 'warn') return <TriangleAlert aria-hidden="true" data-status-mark="warn" strokeWidth={2.5} className={cls} />;
  if (tone === 'bad') return <CircleX aria-hidden="true" data-status-mark="bad" strokeWidth={2.5} className={cls} />;
  return <StatusDot tone={tone} className={className} />;
}

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  /** a status chip: shows a dot and, by convention, a word */
  dot?: boolean;
  /** a status chip that stays readable without colour: a check, triangle or cross instead of the dot (see StatusMark) */
  mark?: boolean;
  /** a domain chip: soft tint with the domain colour as the dot, so text keeps AA contrast on every domain */
  domain?: Domain;
  icon?: ReactNode;
}

/** A tag (round 7, G10: square-cornered, not a round pill). Status always carries a dot or mark and a word. */
export function Chip({ tone = 'neutral', dot, mark, domain, icon, className, children, ...rest }: ChipProps) {
  return (
    <span
      data-chip=""
      data-tone={tone}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
        domain ? 'border-transparent bg-fill text-t1' : TONE[tone],
        className,
      )}
      {...rest}
    >
      {domain ? <span aria-hidden="true" className={cn('inline-block size-dot rounded-full', DOMAIN_BG[domain])} /> : mark ? <StatusMark tone={tone} /> : dot ? <StatusDot tone={tone} /> : null}
      {icon}
      <IsoNode>{children}</IsoNode>
    </span>
  );
}

/** A smaller, squarer tag (radius 8): a layer name, "in the project", a popularity mark. */
export function Badge({ tone = 'neutral', className, children, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone | 'brand' | 'vio' }) {
  const t =
    tone === 'brand'
      ? 'bg-pri text-on-pri border-transparent'
      : tone === 'vio'
        ? 'bg-s2 text-vio border-transparent'
        : TONE[tone];
  return (
    <span className={cn('inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-semibold', t, className)} {...rest}>
      <IsoNode>{children}</IsoNode>
    </span>
  );
}
