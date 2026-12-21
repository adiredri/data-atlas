import { Check, Undo2 } from 'lucide-react';
import { Button, Chip, useToast } from '@/ui';
import { progress } from './progress';
import { ResetButton } from './ResetProgress';

/**
 * The one place where a lesson becomes "done": the learner presses "mark as done". Opening a lesson, scrolling, answering a quiz and
 * moving between parts never complete it (the position is remembered as "in progress"). It is deliberately not next to the
 * Previous / Next buttons, so a tap on Next can never complete a lesson by accident.
 */
export function useMarkDone(lessonId: string, title: string) {
  const { show } = useToast();
  return {
    mark: () => progress.complete(lessonId),
    unmark: () => {
      const snap = progress.uncomplete(lessonId);
      show({ title: 'הסימון הוסר', description: title, action: { label: 'ביטול', onClick: () => progress.restore(snap) }, duration: 9000 });
    },
  };
}

/** The compact form for a lesson's header on desktop: just the toggle. */
export function DoneToggle({ lessonId, title, completed }: { lessonId: string; title: string; completed: boolean }) {
  const { mark, unmark } = useMarkDone(lessonId, title);
  return completed ? (
    <Button variant="secondary" size="sm" icon={<Undo2 className="size-4" aria-hidden="true" />} onClick={unmark}>
      בטל סימון כהושלם
    </Button>
  ) : (
    <Button variant="outline" size="sm" icon={<Check className="size-4" aria-hidden="true" />} onClick={mark}>
      סמן כהושלם
    </Button>
  );
}

/** The card at the end of a lesson: what "done" means, the mark, and a reset of this lesson. */
export function LessonDone({ lessonId, title, completed }: { lessonId: string; title: string; completed: boolean }) {
  const { mark, unmark } = useMarkDone(lessonId, title);
  return (
    <section aria-label="סימון השיעור" className="grid gap-3 rounded-lg border border-bd bg-s1 p-4 shadow-1" data-testid="lesson-done">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <b className="text-base">{completed ? 'השיעור מסומן כהושלם' : 'סיימתם ללמוד?'}</b>
        {completed && (
          <Chip tone="ok" dot>
            הושלם
          </Chip>
        )}
      </div>
      <p className="m-0 text-sm text-t2">
        {completed
          ? 'אפשר להסיר את הסימון או להתחיל את השיעור מחדש.'
          : 'ההתקדמות מתעדכנת רק כשתסמנו כאן. פתיחה וגלילה של שיעור לא מסמנות אותו.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {completed ? (
          <Button variant="secondary" icon={<Undo2 className="size-4" aria-hidden="true" />} onClick={unmark}>
            בטל סימון כהושלם
          </Button>
        ) : (
          <Button variant="brand" icon={<Check className="size-4" aria-hidden="true" />} onClick={mark}>
            סמן כהושלם
          </Button>
        )}
        <ResetButton scope={{ name: 'השיעור הזה', lessonIds: [lessonId] }} label="להתחיל את השיעור מחדש" />
      </div>
    </section>
  );
}
