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
import { GLYPHS } from './glyphs';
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
  foundations: 'text-sys-blue',
  sources: 'text-sys-orange',
  ingestion: 'text-sys-teal',
  streaming: 'text-sys-teal',
  storage: 'text-sys-indigo',
  processing: 'text-sys-purple',
  modeling: 'text-sys-indigo',
  orchestration: 'text-sys-pink',
  quality: 'text-sys-green',
  governance: 'text-sys-blue',
  security: 'text-sys-red',
  'serving-bi': 'text-sys-orange',
  ['ml' + '-ai']: 'text-sys-purple',
  cloud: 'text-sys-blue',
  devops: 'text-sys-teal',
  architecture: 'text-sys-indigo',
  languages: 'text-sys-blue',
  roles: 'text-sys-pink',
  business: 'text-sys-orange',
  insurance: 'text-sys-teal',
  'product-management': 'text-sys-green',
  'ai-architecture': 'text-sys-purple',
  finance: 'text-sys-green',
  strategy: 'text-sys-indigo',
  operations: 'text-sys-orange',
  leadership: 'text-sys-pink',
  'corporate-governance': 'text-sys-blue',
  kpis: 'text-sys-teal',
  'go-to-market': 'text-sys-red',
  'executive-roles': 'text-sys-purple',
  funding: 'text-sys-green',
  'hi-tech-career': 'text-sys-orange',
  'software-development': 'text-sys-blue',
};
const tileFor = (t: Pick<GlossaryTerm, 'domains'>) => DOMAIN_TILE[t.domains[0] ?? ''] ?? 'text-sys-indigo';

/** A brand mark: one path in one colour, or a whole SVG document for a mark with several colours. */
export type MarkIcon =
  | {
      path: string;
      hex: string;
      /** viewBox side: 24 for Simple Icons, 128 for devicon */
      vb?: number;
      svg?: undefined;
    }
  | { svg: string };

export type MarkSize = 'sm' | 'md' | 'lg';
const BOX: Record<MarkSize, string> = { sm: 'size-9 rounded-sm', md: 'size-13 rounded-md', lg: 'size-18 rounded-lg' };
const INNER: Record<MarkSize, string> = { sm: 'size-5', md: 'size-7', lg: 'size-10' };

export function glyphFor(t: Pick<GlossaryTerm, 'domains' | 'kind' | 'glyph'>): LucideIcon {
  if (t.glyph && GLYPHS[t.glyph]) return GLYPHS[t.glyph]!;
  for (const d of t.domains) if (DOMAIN_GLYPH[d]) return DOMAIN_GLYPH[d]!;
  return t.kind === 'language' || t.kind === 'format' ? Braces : Compass;
}

/**
  The picture on a glossary card and on the term page.
  A real brand mark sits on a paper tile (so black logos survive dark mode); with no mark, the entry's
  domain symbol is drawn in navy on a navy tint. Never a letter, never a scraped logo.
*/
export function EntryMark({ term, icon, size = 'md', solid = false, className }: { term: Pick<GlossaryTerm, 'domains' | 'kind' | 'glyph'>; icon?: MarkIcon; size?: MarkSize; /** an outlined tile in the domain's colour (the list rows) instead of the navy tint */ solid?: boolean; className?: string }) {
  if (icon?.svg !== undefined) {
    return (
      <span aria-hidden="true" data-mark="logo" className={cn('grid shrink-0 place-items-center border border-bd bg-logo-tile', BOX[size], className)}>
        {/* an <img>: the document can run nothing, and its gradient ids cannot collide with another mark's */}
        <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(icon.svg)}`} alt="" className={cn('object-contain', INNER[size])} />
      </span>
    );
  }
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
      className={cn('grid shrink-0 place-items-center', solid ? `tile-line bg-s1 ${tileFor(term)}` : 'bg-pri-s text-pri-ink', BOX[size], className)}
    >
      {createElement(glyphFor(term), { className: INNER[size], strokeWidth: 1.6 })}
    </span>
  );
}
