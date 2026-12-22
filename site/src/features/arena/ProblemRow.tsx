import { AppLink, IsoNode } from '@/ui';
import { cn } from '@/ui/cn';
import type { LineId } from '@/ui/MapPanel';
import { CheckCell } from './Cells';
import { DIFFICULTY_LABEL, type Difficulty } from './problem';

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
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-semibold', DIFF_TONE[difficulty])}>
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
  title: string;
  difficulty: Difficulty;
  interview?: boolean;
  solved: boolean;
  /** the map line of the exercise's language: it colours the square */
  line: LineId;
  /** the main topic's name for people (shown in the second line) */
  topicLabel?: string;
}

/** One exercise in the phone's arena list: its square (filled with a check once solved), the title and topic, and the difficulty at the end. */
export function ProblemRow({ to, title, difficulty, interview, solved, line, topicLabel }: Props) {
  return (
    <AppLink to={to} className="motion-state flex min-h-touch items-center gap-3 rounded-lg p-2.5 text-t1 no-underline transition-colors hover:bg-fill-2">
      <CheckCell line={line} solved={solved} />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-base leading-snug font-semibold">
          <IsoNode>{title}</IsoNode>
        </span>
        <span className="truncate text-sm text-t2">
          {topicLabel && <IsoNode>{topicLabel}</IsoNode>}
          {interview && (topicLabel ? ', שאלת ראיון' : 'שאלת ראיון')}
          <span className="sr-only">{solved ? ', נפתר' : ', עוד לא נפתר'}</span>
        </span>
      </span>
      <DifficultyPill difficulty={difficulty} />
    </AppLink>
  );
}
