import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Undo2 } from 'lucide-react';
import { PronounceButtons } from '@/features/library/PronounceButtons';
import { AppLink, Button, IsoNode, PhoneActionBar, PhoneNavBar } from '@/ui';
import { Segs } from '@/ui/kit';
import { cardKind } from './lib/srs';
import type { ReviewCard } from './lib/review';

/** A sideways swipe this long grades the card: to the right "knew", to the left "did not". */
export const SWIPE = 80;

/**
 * The daily review on a phone (ADR 0038): the whole screen is the card. A tap shows the answer, two buttons at the thumb grade it,
 * a swipe does the same, and the last grade can be taken back: it is sent only when the next card is graded or the screen is left.
 */
export function ReviewPhone({
  cards,
  at,
  skill,
  onGrade,
  onUndo,
  onSend,
  onClose,
}: {
  cards: ReviewCard[];
  at: number;
  /** the Hebrew name of the card's skill */
  skill?: string;
  onGrade: (correct: boolean) => void;
  onUndo: (correct: boolean) => void;
  onSend: (card: ReviewCard, correct: boolean) => void;
  onClose: () => void;
}) {
  const card = cards[at];
  const [shown, setShown] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const pending = useRef<{ card: ReviewCard; correct: boolean } | null>(null);
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  });
  const flush = useCallback(() => {
    const p = pending.current;
    pending.current = null;
    if (p) send.current(p.card, p.correct);
  }, []);
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  const grade = (correct: boolean) => {
    if (!card) return;
    flush();
    pending.current = { card, correct };
    setShown(false);
    setCanUndo(true);
    onGrade(correct);
  };
  const undo = () => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    setCanUndo(false);
    setShown(true);
    onUndo(p.correct);
  };

  const start = useRef<{ x: number; y: number } | null>(null);
  const down = (e: PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
  };
  const up = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (shown && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(e.clientY - s.y) * 2) grade(dx > 0);
  };

  if (!card) return null;
  const term = cardKind(card.id) === 'term' && card.sub ? { id: card.id.slice(2), en: card.sub, he: card.front.replace(/^מה זה |\?$/g, '') } : null;

  return (
    <>
      <PhoneNavBar
        title="חזרה יומית"
        heading
        close
        backLabel="לצאת מהחזרה"
        end={
          <bdi dir="ltr" className="self-center text-sm text-t2">
            {at + 1}/{cards.length}
          </bdi>
        }
        below={<Segs total={cards.length} done={at} className="px-2 pb-1.5" />}
      />
      <p className="sr-only" aria-live="polite">
        כרטיס {at + 1} מתוך {cards.length}
      </p>
      <div
        data-testid="review-card"
        onPointerDown={down}
        onPointerUp={up}
        onClick={(e) => {
          if (!(e.target as Element).closest('a,button,label,input')) setShown(true);
        }}
        className="flex min-h-[70dvh] touch-pan-y flex-col items-center justify-center gap-3 rounded-xl border border-bd bg-s1 p-5 text-center"
      >
        {skill && <span className="rounded-sm bg-fill px-2 py-0.5 text-xs font-semibold text-t2">{skill}</span>}
        {/* the front of a card is the question: its term card would be the answer */}
        <h2 data-no-terms={shown ? undefined : ''} className="m-0 text-xl font-bold leading-snug">
          <IsoNode>{card.front}</IsoNode>
        </h2>
        {card.sub && (
          <p data-no-terms={shown ? undefined : ''} className="m-0 text-t2">
            <IsoNode>{card.sub}</IsoNode>
          </p>
        )}
        {term && <PronounceButtons term={term} />}
        {shown ? (
          <>
            <hr className="m-0 w-15 border-0 border-t border-bd" />
            <p className="m-0 whitespace-pre-line text-base leading-relaxed">
              <IsoNode>{card.back}</IsoNode>
            </p>
            {card.rubric && (
              <fieldset className="grid gap-1 border-0 p-0 text-start">
                <legend className="mb-1 text-sm font-semibold">סמנו מה כיסיתם בתשובה</legend>
                {card.rubric.map((r, i) => (
                  <label key={`${card.id}:${i}`} className="flex min-h-touch items-center gap-2 text-sm">
                    <input type="checkbox" className="size-4 shrink-0" />
                    <span>
                      <IsoNode>{r}</IsoNode>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {card.link && (
              <AppLink to={card.link.to} className="hit-area text-sm font-semibold text-pri-ink">
                {card.link.label}
              </AppLink>
            )}
          </>
        ) : (
          <p className="m-0 text-sm text-t2">הקישו על הכרטיס כדי לראות את התשובה</p>
        )}
      </div>
      <div className="flex min-h-touch items-center justify-center">
        {canUndo && (
          <Button variant="quiet" onClick={undo} icon={<Undo2 className="size-4" aria-hidden="true" />}>
            לבטל את הסימון האחרון
          </Button>
        )}
      </div>
      <div aria-hidden="true" className="h-16" />
      <PhoneActionBar>
        {shown ? (
          <>
            <Button variant="secondary" className="flex-1" onClick={() => grade(false)}>
              לא ידעתי
            </Button>
            <Button className="flex-1" onClick={() => grade(true)}>
              ידעתי
            </Button>
          </>
        ) : (
          <>
            <Button variant="quiet" onClick={onClose}>
              לסקירה
            </Button>
            <Button className="flex-1" onClick={() => setShown(true)}>
              להציג תשובה
            </Button>
          </>
        )}
      </PhoneActionBar>
    </>
  );
}
