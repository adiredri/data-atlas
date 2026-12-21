import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button, Modal, useToast } from '@/ui';
import { progress, useProgress } from './progress';

/**
 * Resets (content2 UI3). One confirm dialog and one undo toast for every scope: a lesson, a chapter, a stage, a topic, everything.
 * A reset starts the lessons over (position, answers and the "done" mark). Exercises, notes, points and the study log stay.
 * Nothing here runs on its own: a reset happens only after the learner confirms in the dialog.
 */
export interface ResetScope {
  /** shown in the dialog and the toast: "הפרק X", "כל ההתקדמות" */
  name: string;
  lessonIds: readonly string[];
}

/** What a reset of these lessons would touch: lessons that have any state, and how many of them are marked done. */
export function useResetCounts(ids: readonly string[]): { touched: number; done: number } {
  const p = useProgress();
  return useMemo(() => {
    let touched = 0;
    let done = 0;
    for (const id of ids) {
      const s = p.lessons[id];
      if (!s) continue;
      if (s.completed || s.reached > 0 || s.quiz || s.bug || s.answer || s.revealed || s.rubric) touched++;
      if (s.completed) done++;
    }
    return { touched, done };
  }, [p, ids]);
}

/** The confirm dialog + undo toast, for a button that lives anywhere. */
export function useReset(scope: ResetScope) {
  const [open, setOpen] = useState(false);
  const { show } = useToast();
  const counts = useResetCounts(scope.lessonIds);
  const confirm = () => {
    setOpen(false);
    const snap = progress.resetLessons(scope.lessonIds, 'all');
    const n = Object.keys(snap.before).length;
    show({
      title: `${scope.name}: ${n === 1 ? 'שיעור אחד התחיל מחדש' : `${n} שיעורים התחילו מחדש`}`,
      action: { label: 'ביטול', onClick: () => progress.restore(snap) },
      duration: 9000,
    });
  };
  const dialog = (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title={`לאפס את ${scope.name}?`}
      description={
        counts.done > 0
          ? `${counts.touched} שיעורים יתחילו מחדש, ${counts.done} מהם מסומנים כהושלמו. אפשר לבטל מיד אחרי האיפוס.`
          : `${counts.touched} שיעורים יתחילו מחדש: המקום שהגעתם אליו והתשובות שלכם יימחקו. אפשר לבטל מיד אחרי האיפוס.`
      }
    >
      <p className="m-0 mb-4 text-sm text-t2">תרגילים, הערות, נקודות ויומן הלמידה לא משתנים.</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => setOpen(false)}>
          להשאיר
        </Button>
        <Button variant="danger" icon={<RotateCcw className="size-4" aria-hidden="true" />} onClick={confirm}>
          לאפס
        </Button>
      </div>
    </Modal>
  );
  return { openDialog: () => setOpen(true), dialog, counts };
}

/** A button that resets one scope. Disabled while there is nothing to reset. */
export function ResetButton({
  scope,
  label,
  size = 'sm',
  variant = 'outline',
  className,
}: {
  scope: ResetScope;
  label: string;
  size?: 'sm' | 'md';
  variant?: 'outline' | 'quiet' | 'secondary';
  className?: string;
}) {
  const { openDialog, dialog, counts } = useReset(scope);
  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={className}
        disabled={counts.touched === 0}
        onClick={openDialog}
        icon={<RotateCcw className="size-4" aria-hidden="true" />}
        title={counts.touched === 0 ? 'אין עדיין מה לאפס' : undefined}
      >
        {label}
      </Button>
      {dialog}
    </>
  );
}
