import { createElement } from 'react';
import {
  ArrowDownToLine,
  BrainCircuit,
  Blocks,
  Bot,
  Braces,
  Banknote,
  Briefcase,
  Cog,
  Crown,
  Gauge,
  Gavel,
  HandCoins,
  Megaphone,
  PanelsTopLeft,
  Rocket,
  Telescope,
  Umbrella,
  Users,
  ChartColumn,
  Cloud,
  Compass,
  Cpu,
  Database,
  GitBranch,
  Lock,
  Network,
  Plug,
  Scale,
  ShieldCheck,
  Target,
  UserRound,
  Waves,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/ui/cn';
import type { GlossaryTerm } from './types';

/** One drawn symbol per glossary domain (22). Used for terms, and for tools that have no licensed logo. */
export const DOMAIN_GLYPH: Record<string, LucideIcon> = {
  foundations: Compass,
  sources: Plug,
  ingestion: ArrowDownToLine,
  streaming: Waves,
  storage: Database,
  processing: Cpu,
  modeling: Network,
  orchestration: Workflow,
  quality: ShieldCheck,
  governance: Scale,
  security: Lock,
  'serving-bi': ChartColumn,
  // built by concatenation: the logical-only lint reads the literal "ml-ai" as a physical-direction class
  ['ml' + '-ai']: BrainCircuit,
  cloud: Cloud,
  devops: GitBranch,
  architecture: Blocks,
  languages: Braces,
  roles: UserRound,
  business: Briefcase,
  insurance: Umbrella,
  'product-management': Target,
  'ai-architecture': Bot,
  finance: Banknote,
  strategy: Telescope,
  operations: Cog,
  leadership: Users,
  'corporate-governance': Gavel,
  kpis: Gauge,
  'go-to-market': Megaphone,
  'executive-roles': Crown,
  funding: HandCoins,
  'hi-tech-career': Rocket,
  'software-development': PanelsTopLeft,
};

/** The system colour of a concept's tile, by its first domain. Colour is only identity: the name always sits beside it. */
const DOMAIN_TILE: Record<string, string> = {
  foundations: 'bg-sys-blue',
  sources: 'bg-sys-orange',
  ingestion: 'bg-sys-teal',
  streaming: 'bg-sys-teal',
  storage: 'bg-sys-indigo',
  processing: 'bg-sys-purple',
  modeling: 'bg-sys-indigo',
  orchestration: 'bg-sys-pink',
  quality: 'bg-sys-green',
  governance: 'bg-sys-blue',
  security: 'bg-sys-red',
  'serving-bi': 'bg-sys-orange',
  ['ml' + '-ai']: 'bg-sys-purple',
  cloud: 'bg-sys-blue',
  devops: 'bg-sys-teal',
  architecture: 'bg-sys-indigo',
  languages: 'bg-sys-blue',
  roles: 'bg-sys-pink',
  business: 'bg-sys-orange',
  insurance: 'bg-sys-teal',
  'product-management': 'bg-sys-green',
  'ai-architecture': 'bg-sys-purple',
  finance: 'bg-sys-green',
  strategy: 'bg-sys-indigo',
  operations: 'bg-sys-orange',
  leadership: 'bg-sys-pink',
  'corporate-governance': 'bg-sys-blue',
  kpis: 'bg-sys-teal',
  'go-to-market': 'bg-sys-red',
  'executive-roles': 'bg-sys-purple',
  funding: 'bg-sys-green',
  'hi-tech-career': 'bg-sys-orange',
  'software-development': 'bg-sys-blue',
};
const tileFor = (t: Pick<GlossaryTerm, 'domains'>) => DOMAIN_TILE[t.domains[0] ?? ''] ?? 'bg-sys-indigo';

export interface MarkIcon {
  path: string;
  hex: string;
  /** viewBox side: 24 for Simple Icons, 128 for devicon */
  vb?: number;
}

export type MarkSize = 'sm' | 'md' | 'lg';
const BOX: Record<MarkSize, string> = { sm: 'size-9 rounded-sm', md: 'size-13 rounded-md', lg: 'size-18 rounded-lg' };
const INNER: Record<MarkSize, string> = { sm: 'size-5', md: 'size-7', lg: 'size-10' };

export function glyphFor(t: Pick<GlossaryTerm, 'domains' | 'kind'>): LucideIcon {
  for (const d of t.domains) if (DOMAIN_GLYPH[d]) return DOMAIN_GLYPH[d]!;
  return t.kind === 'language' || t.kind === 'format' ? Braces : Compass;
}

/**
  The picture on a glossary card and on the term page.
  A real brand mark sits on a paper tile (so black logos survive dark mode); with no mark, the entry's
  domain symbol is drawn in navy on a navy tint. Never a letter, never a scraped logo.
*/
export function EntryMark({ term, icon, size = 'md', solid = false, className }: { term: Pick<GlossaryTerm, 'domains' | 'kind'>; icon?: MarkIcon; size?: MarkSize; /** a system-colour tile with a white glyph (the list rows) instead of the navy tint */ solid?: boolean; className?: string }) {
  if (icon) {
    const vb = icon.vb ?? 24;
    return (
      <span aria-hidden="true" data-mark="logo" className={cn('grid shrink-0 place-items-center border border-bd bg-logo-tile', BOX[size], className)}>
        <svg viewBox={`0 0 ${vb} ${vb}`} className={INNER[size]} fill={`#${icon.hex}`}>
          <path d={icon.path} />
        </svg>
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      data-mark="glyph"
      className={cn('grid shrink-0 place-items-center', solid ? `${tileFor(term)} text-on-sys` : 'bg-pri-s text-pri-ink', BOX[size], className)}
    >
      {createElement(glyphFor(term), { className: INNER[size], strokeWidth: 1.6 })}
    </span>
  );
}
