import { Anchor, BarChart3, Binary, Boxes, Cloud, Compass, Cpu, Database, GitBranch, Globe, Layers, Leaf, Map as MapIcon, Mountain, Orbit, Rocket, Sailboat, Sparkles, Sprout, Telescope, Terminal, Waves, Workflow, Zap, type LucideIcon } from 'lucide-react';
import { cn } from '@/ui';
import { AVATAR_PRESETS, avatarUrl } from '@/platform/profile';

const GLYPHS: LucideIcon[] = [Compass, MapIcon, Mountain, Anchor, Sailboat, Telescope, Orbit, Rocket, Database, Layers, Boxes, Binary, Cpu, Cloud, Terminal, GitBranch, Workflow, BarChart3, Zap, Sparkles, Waves, Leaf, Sprout, Globe];
const TONE = ['bg-pri-s text-pri-ink', 'bg-t1 text-bg', 'bg-pri text-on-pri', 'bg-s2 text-t1'] as const;
const SIZE = { sm: 'size-9', md: 'size-12', lg: 'size-24 sm:size-28', xl: 'size-24' } as const;
const GLYPH_SIZE = { sm: 'size-4', md: 'size-5', lg: 'size-10', xl: 'size-10' } as const;

export function presetIndex(id: string): number {
  const i = AVATAR_PRESETS.indexOf(id);
  return i < 0 ? 0 : i;
}

/** The member's photo when they uploaded one, otherwise the preset glyph. Decorative: the name is always written beside it. */
export function ProfileAvatar({ preset, path, size = 'md', className }: { preset: string; path?: string | null; size?: keyof typeof SIZE; className?: string }) {
  const url = avatarUrl(path);
  const i = presetIndex(preset);
  const Glyph = GLYPHS[i % GLYPHS.length]!;
  return (
    <span aria-hidden="true" className={cn('inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-bd', SIZE[size], !url && TONE[i % TONE.length], className)}>
      {url ? <img src={url} alt="" width={256} height={256} decoding="async" className="size-full object-cover" /> : <Glyph className={GLYPH_SIZE[size]} strokeWidth={1.6} />}
    </span>
  );
}
