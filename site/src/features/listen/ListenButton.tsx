import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pause, Play, SkipForward, Volume2 } from 'lucide-react';
import { canPronounce, pickVoice, useVoices } from '@/features/library/pronounce';
import { content } from '@/features/lesson/content';
import type { Lesson } from '@/features/lesson/types';
import { Button, SegmentedControl, Sheet, usePhone } from '@/ui';
import { Player, SPEEDS } from './player';
import { lessonPieces } from './text';

function Controls({ lesson, player }: { lesson: Lesson; player: Player }) {
  const { playing, at, rate } = useSyncExternalStore(player.subscribe, player.get);
  const pieces = useMemo(() => lessonPieces(lesson.sections), [lesson]);
  const piece = pieces[at];
  return (
    <div className="grid gap-4 px-4 pb-4">
      <p role="status" className="m-0 text-sm text-t2">
        {`חלק ${(piece?.part ?? 0) + 1} מתוך ${lesson.sections.length}: ${lesson.sections[piece?.part ?? 0]?.heading ?? ''}`}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={playing ? player.pause : player.play} icon={playing ? <Pause className="size-4" /> : <Play className="size-4" />}>
          {playing ? 'השהייה' : 'הפעלה'}
        </Button>
        <Button variant="outline" onClick={player.nextPart} icon={<SkipForward className="size-4" />}>
          החלק הבא
        </Button>
      </div>
      <SegmentedControl label="מהירות ההקראה" value={String(rate)} onValueChange={(v) => player.setRate(Number(v))} items={SPEEDS.map((s) => ({ value: String(s), label: `${s}x` }))} />
      <p className="m-0 text-sm text-t2">באייפון ההקראה עלולה להיעצר כשהמסך ננעל.</p>
    </div>
  );
}

function Listen({ lessonId, part }: { lessonId: string; part: number }) {
  const [open, setOpen] = useState(false);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  useEffect(() => {
    let live = true;
    content.lesson(lessonId).then(
      (l) => live && setLesson(l),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [lessonId]);
  const player = useMemo(() => (lesson ? new Player(lessonPieces(lesson.sections)) : null), [lesson]);
  // another lesson, or leaving the page, stops the reading; closing the sheet does not
  useEffect(() => () => player?.stop(), [player]);
  if (!lesson || !player) return null;
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="hit-area relative"
        icon={<Volume2 className="size-4" aria-hidden="true" />}
        onClick={() => {
          player.startAt(part - 1);
          setOpen(true);
        }}
      >
        האזנה לשיעור
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title="האזנה לשיעור" fit>
        <Controls lesson={lesson} player={player} />
      </Sheet>
    </>
  );
}

/** The listen button of a lesson, on a phone that has a Hebrew voice. Elsewhere it draws nothing. */
export default function ListenButton({ lessonId, part = 1 }: { lessonId: string; /** the open part, 1 and up: a new reading starts there */ part?: number }) {
  const phone = usePhone();
  const voices = useVoices();
  if (!phone || !canPronounce() || !pickVoice(voices, 'he')) return null;
  return <Listen key={lessonId} lessonId={lessonId} part={part} />;
}
