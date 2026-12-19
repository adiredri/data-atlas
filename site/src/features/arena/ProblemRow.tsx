import type { ComponentType } from 'react';
import { Check, Target } from 'lucide-react';
import { AppLink, Chip, IconEnter, IsoNode } from '@/ui';
import { cn } from '@/ui/cn';
import { DIFFICULTY_LABEL, type Difficulty } from './problem';
import { topicStyle } from './topicStyle';

const DIFF_TONE: Record<Difficulty, string> = {
  easy: 'bg-ok-s text-ok-ink',
  medium: 'bg-warn-s text-warn',
  hard: 'bg-bad-s text-bad-ink',
};

const DIFF_STEPS: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

/** A small coloured pill with the difficulty: the word, plus one, two or three filled dots, so it reads without colour (round 3). */
export function DifficultyPill({ difficulty }: { difficulty: Difficulty }) {
  const steps = DIFF_STEPS[difficulty];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold', DIFF_TONE[difficulty])}>
      <span aria-hidden="true" data-difficulty-dots={steps} className="flex gap-0.5">
        {[1, 2, 3].map((n) => (
          <i key={n} className={cn('size-1.5 rounded-full border border-current', n <= steps && 'bg-current')} />
        ))}
      </span>
      {DIFFICULTY_LABEL[difficulty]}
    </span>
  );
}

interface Props {
  to: string;
  number: number;
  title: string;
  difficulty: Difficulty;
  interview?: boolean;
  solved: boolean;
  /** the language's icon for an open exercise (SQL, Python, Git); falls back to a target */
  icon?: ComponentType<{ className?: string }>;
  /** the exercise's main topic: it picks the tile's colour and icon, so a list of exercises is not one colour */
  topic?: string;
  /** the topic's name for people (shown in the second line) */
  topicLabel?: string;
  className?: string;
}

/**
 * One exercise in the arena list (board P-14): the status tile sits on the right and is as tall as the two text lines
 * (a green check once solved, an orange target while open), then the title and a line with the difficulty and number,
 * and a chevron pointing left at the end.
 */
export function ProblemRow({ to, number, title, difficulty, interview, solved, icon: Icon = Target, topic, topicLabel, className }: Props) {
  const style = topicStyle(topic, Icon);
  const TileIcon = style.icon;
  return (
    <AppLink
      to={to}
      className={cn(
        'motion-state flex min-h-touch items-center gap-3 rounded-lg border border-bd bg-s1 p-3.5 text-t1 no-underline',
        'transition-[transform,box-shadow] hover:-translate-y-(--lift) hover:shadow-1',
        className,
      )}
    >
      <span aria-hidden="true" className={cn('grid size-12 shrink-0 place-items-center rounded-md text-on-sys', solved ? 'bg-sys-green' : style.tone)}>
        {solved ? <Check className="size-6" strokeWidth={3} /> : <TileIcon className="size-6" />}
      </span>
      <span className="grid min-w-0 flex-1 gap-1.5">
        <span className="text-md font-semibold leading-snug">
          <IsoNode>{title}</IsoNode>
        </span>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-t2">
          <DifficultyPill difficulty={difficulty} />
          <span className="[direction:ltr]">#{String(number).padStart(3, '0')}</span>
          {interview && <span className="font-semibold text-pri-ink">שאלת ראיון</span>}
          {solved ? (
            <Chip tone="ok" mark>
              נפתר
            </Chip>
          ) : (
            <span className="sr-only">עוד לא נפתר</span>
          )}
        </span>
        {topicLabel && <span className="min-w-0 truncate text-sm text-t2">{topicLabel}</span>}
      </span>
      <IconEnter className="size-5 shrink-0 text-t3" />
    </AppLink>
  );
}
