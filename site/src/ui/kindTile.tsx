import type { ReactNode } from 'react';
import {
  BookOpen,
  Bug,
  Briefcase,
  CheckCircle2,
  CircleDashed,
  Clock,
  Cloud,
  Code2,
  Database,
  FileCode2,
  FlaskConical,
  GitBranch,
  Languages,
  Layers,
  ListChecks,
  Loader,
  Map as MapIcon,
  MessagesSquare,
  MousePointerClick,
  Package,
  Palette,
  PauseCircle,
  Scale,
  Sparkles,
  Users,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';
import { NavTile, type Tone } from './shell/Nav';

/**
 * One central list of colour tiles by kind (round 9, G5). A row, a card or a box header that shows "a lesson", "a table", "a job"
 * takes its icon and colour from here, so the same kind looks the same on every screen and a list of different kinds is never
 * one repeated grey icon. Colour is identity only: the label always sits next to the tile.
 */
export interface KindStyle {
  icon: LucideIcon;
  tone: Tone;
  /** the kind in Hebrew, for a tooltip or a chip */
  label: string;
}

const K = (icon: LucideIcon, tone: Tone, label: string): KindStyle => ({ icon, tone, label });

export const KINDS = {
  /** what a lesson is mostly about (see `lessonKind`) */
  lesson: {
    read: K(BookOpen, 'blue', 'קריאה'),
    practice: K(Code2, 'green', 'תרגול'),
    lab: K(FlaskConical, 'teal', 'מעבדה'),
    quiz: K(ListChecks, 'purple', 'בוחן'),
    interview: K(MessagesSquare, 'orange', 'ראיון'),
    bug: K(Bug, 'red', 'ציד באגים'),
    english: K(Languages, 'pink', 'אנגלית'),
    widget: K(MousePointerClick, 'indigo', 'אינטראקטיבי'),
  },
  /** the academies and the path: SQL orange, Python green, Git violet, cloud cyan (the map lines) */
  academy: {
    path: K(MapIcon, 'blue', 'מסלול'),
    sql: K(Database, 'orange', 'SQL'),
    python: K(FileCode2, 'green', 'Python'),
    git: K(GitBranch, 'purple', 'Git'),
    cloud: K(Cloud, 'teal', 'ענן'),
  },
  /** a table by its medallion layer */
  layer: {
    raw: K(Package, 'blue', 'Raw'),
    bronze: K(Layers, 'orange', 'Bronze'),
    silver: K(Layers, 'indigo', 'Silver'),
    gold: K(Layers, 'yellow', 'Gold'),
  },
  /** a job or run by its status */
  status: {
    success: K(CheckCircle2, 'green', 'הצליח'),
    failed: K(XCircle, 'red', 'נכשל'),
    running: K(Loader, 'blue', 'רץ'),
    scheduled: K(Clock, 'indigo', 'מתוזמן'),
    paused: K(PauseCircle, 'yellow', 'מושהה'),
    unknown: K(CircleDashed, 'teal', 'לא ידוע'),
  },
  /** an ADR by its state */
  adr: {
    accepted: K(CheckCircle2, 'green', 'התקבלה'),
    proposed: K(Sparkles, 'yellow', 'מוצעת'),
    superseded: K(Scale, 'purple', 'הוחלפה'),
    deprecated: K(XCircle, 'red', 'בוטלה'),
  },
  /** a role by its family */
  role: {
    data: K(Database, 'blue', 'דאטה'),
    product: K(Sparkles, 'purple', 'מוצר'),
    engineering: K(Wrench, 'teal', 'הנדסה'),
    management: K(Users, 'navy', 'הנהלה'),
    business: K(Briefcase, 'orange', 'עסקים'),
    design: K(Palette, 'pink', 'עיצוב'),
  },
} as const satisfies Record<string, Record<string, KindStyle>>;

export type KindGroup = keyof typeof KINDS;
export type KindKey<G extends KindGroup> = keyof (typeof KINDS)[G];

const FALLBACK: Record<KindGroup, string> = { lesson: 'read', academy: 'path', layer: 'raw', status: 'unknown', adr: 'accepted', role: 'data' };

/** The tile style for a kind; an unknown key falls back to the group's first, quiet kind instead of throwing. */
export function kindStyle<G extends KindGroup>(group: G, key: string | undefined | null): KindStyle {
  const g = KINDS[group] as Record<string, KindStyle>;
  const k = (key ?? '').toLowerCase();
  return g[k] ?? g[FALLBACK[group]]!;
}

/** What a lesson is mostly about, from the parts it carries (an exercise wins over a quiz, a quiz over plain reading). */
export function lessonKind(l: { exercise?: unknown; interview?: unknown; bug_hunt?: unknown; quiz?: unknown; widget?: unknown; english?: unknown }): KindKey<'lesson'> {
  if (l.bug_hunt) return 'bug';
  if (l.exercise) return 'practice';
  if (l.interview) return 'interview';
  if (l.widget) return 'lab';
  if (l.english) return 'english';
  if (l.quiz) return 'quiz';
  return 'read';
}

/** A colour tile for a kind: 28px by default (the rail row size in the mockups), `sm` 24px for box headers, `lg` 36px for a pane header. */
export function KindTile<G extends KindGroup>({ group, kind, size = 'md', className }: { group: G; kind: string | undefined | null; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = kindStyle(group, kind);
  const Icon = s.icon;
  return (
    <NavTile
      tone={s.tone}
      className={cn(
        'rounded-sm',
        size === 'sm' && 'size-6 [&_svg]:size-3.5',
        size === 'md' && 'size-8 [&_svg]:size-4.5',
        size === 'lg' && 'size-10 rounded-md [&_svg]:size-5',
        className,
      )}
    >
      <Icon />
    </NavTile>
  );
}

/** The icon node alone, for a `RailItem` (`{ icon: kindIcon('layer', t.layer), tone: kindStyle('layer', t.layer).tone }`). */
export function kindIcon(group: KindGroup, key: string | undefined | null): ReactNode {
  const Icon = kindStyle(group, key).icon;
  return <Icon />;
}

/** Ready-made `icon` + `tone` for a `RailItem` or `SideItem`. */
export function kindItem(group: KindGroup, key: string | undefined | null): { icon: ReactNode; tone: Tone } {
  return { icon: kindIcon(group, key), tone: kindStyle(group, key).tone };
}
