import type { ComponentType } from 'react';
import {
  ArrowDownUp,
  Braces,
  CalendarDays,
  Clock,
  Combine,
  Database,
  Filter,
  GitBranch,
  GitMerge,
  Layers,
  ListOrdered,
  Repeat,
  ShieldCheck,
  Sigma,
  Table2,
  Type,
  Zap,
} from 'lucide-react';

export interface TopicStyle {
  icon: ComponentType<{ className?: string }>;
  /** a background class for the tile; a topic always gets the same colour */
  tone: string;
}

const TONES = ['bg-sys-blue', 'bg-sys-indigo', 'bg-sys-teal', 'bg-sys-purple', 'bg-sys-pink', 'bg-sys-orange'] as const;

/** Keyword (a part of a topic id) to icon, first match wins. */
const ICONS: [RegExp, TopicStyle['icon']][] = [
  [/join|merge-/, Combine],
  [/window|ranking|running|order|sorting/, ListOrdered],
  [/group|aggregate|having|pivot/, Sigma],
  [/date|time|watermark|late|history-rewriting/, CalendarDays],
  [/cte|subquery|recursive/, Layers],
  [/where|filter|distinct|limit|dedup|null/, Filter],
  [/string|regex|casting|data-type/, Type],
  [/pandas|dataframe|fact|dimension|star|grain|scd|surrogate/, Table2],
  [/dict|list|generator|variable|module|function|exception|loop|comprehension/, Braces],
  [/quality|contract|quarantine|reconciliation|idempoten|schema/, ShieldCheck],
  [/skew|shuffle|broadcast|partition|sargable|cost|retry/, Zap],
  [/branch|rebase|remote|upstream|staging|conflict|git-/, GitBranch],
  [/upsert|merge/, GitMerge],
  [/gaps|spine|as-of|window/, Clock],
  [/union|case/, Repeat],
  [/postmortem|sort/, ArrowDownUp],
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** The look of an exercise by its main topic: a stable colour and an icon that says what it is about. Falls back to the language icon. */
export function topicStyle(topic: string | undefined, fallback: TopicStyle['icon'] = Database): TopicStyle {
  if (!topic) return { icon: fallback, tone: TONES[0] };
  const icon = ICONS.find(([re]) => re.test(topic))?.[1] ?? fallback;
  return { icon, tone: TONES[hash(topic) % TONES.length]! };
}

