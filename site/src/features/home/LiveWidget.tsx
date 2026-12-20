import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, Flame, Target, Trophy } from 'lucide-react';
import { AppLink, IsoNode, Ltr, ProgressRing } from '@/ui';
import { cn } from '@/ui/cn';
import { Panel } from '@/ui/Panel';
import type { Tone } from '@/ui/shell/Nav';
import { Tag, Tile } from '@/ui/kit';
import type { GlossaryTerm } from '@/features/library/types';
import type { ArenaSummary } from '@/features/arena/problem';
import type { WeekBar } from './useHomeData';

/** Active days a week that fill the weekly goal ring. */
const WEEK_GOAL = 5;

interface Slide {
  id: string;
  label: string;
  icon: ReactNode;
  tone: Tone;
  body: ReactNode;
}

function Frame({ children, to, label }: { children: ReactNode; to?: string; label: string }) {
  const cls = 'flex h-full min-h-20 items-center gap-3.5 px-4 py-3 text-start text-t1 no-underline';
  return to ? (
    <AppLink to={to} aria-label={label} draggable={false} className={cls}>
      {children}
    </AppLink>
  ) : (
    <div className={cls}>{children}</div>
  );
}

function StreakSlide({ streak, best, bars }: { streak: number; best: number; bars: WeekBar[] }) {
  return (
    <Frame label="רצף ימים">
      <Tile icon={<Flame />} tone="orange" size="l" />
      <div className="grid min-w-0 flex-1 gap-1">
        {streak > 0 ? (
          <b className="text-lg leading-tight">
            <span className="tabular-nums">{streak}</span> ימים ברצף
          </b>
        ) : (
          <b className="text-base leading-tight">עוד לא התחיל רצף</b>
        )}
        <span className="text-sm text-t2">{streak > 0 ? (best > 0 && best >= streak ? `השיא שלך: ${best}` : `השיא שלך: ${best}`) : 'שיעור או תרגיל אחד היום פותחים אותו'}</span>
        <div className="flex gap-1.5" aria-hidden="true">
          {bars.map((b, i) => (
            <i key={i} className={cn('size-2.5 rounded-full', b.count > 0 ? 'bg-sys-orange' : 'bg-fill-2')} />
          ))}
        </div>
      </div>
    </Frame>
  );
}

function WeekSlide({ bars }: { bars: WeekBar[] }) {
  const active = bars.filter((b) => b.count > 0).length;
  const max = Math.max(1, ...bars.map((b) => b.count));
  return (
    <Frame label="השבוע שלך">
      <div className="grid min-w-0 flex-1 gap-1.5">
        <span className="text-sm font-bold text-pri-ink">{active} מתוך 7 ימים פעילים</span>
        <div className="flex h-9 w-full items-end gap-1.5" role="img" aria-label={`פעילות ב-${active} ימים מתוך 7 השבוע`}>
          {bars.map((b, i) => (
            <i key={i} className={cn('block min-h-1.5 flex-1 rounded-sm', b.count > 0 ? 'bg-pri' : b.future ? 'bg-fill-2' : 'bg-fill')} style={{ height: `${Math.max(16, (b.count / max) * 100)}%` }} />
          ))}
        </div>
        <div className="flex w-full justify-between text-xs text-t2" aria-hidden="true">
          {bars.map((b, i) => (
            <span key={i} className={cn('flex-1 text-center', b.today && 'font-bold text-t1')}>
              {b.letter}
            </span>
          ))}
        </div>
      </div>
    </Frame>
  );
}

function GoalSlide({ bars }: { bars: WeekBar[] }) {
  const active = bars.filter((b) => b.count > 0).length;
  const pct = Math.min(100, Math.round((active / WEEK_GOAL) * 100));
  return (
    <Frame label="יעד שבועי">
      <ProgressRing small value={pct} label={`יעד שבועי: ${active} מתוך ${WEEK_GOAL} ימי למידה`} />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <b className="text-lg leading-tight">{active >= WEEK_GOAL ? 'היעד הושג, כל הכבוד' : `${active} מתוך ${WEEK_GOAL} ימי למידה`}</b>
        <span className="text-sm text-t2">היעד השבועי שלך</span>
      </div>
    </Frame>
  );
}

function ChallengeSlide({ challenge }: { challenge?: ArenaSummary }) {
  if (!challenge) {
    return (
      <Frame label="אתגר היום">
        <Tile icon={<Target />} tone="orange" size="l" />
        <span className="text-sm text-t2">נטען…</span>
      </Frame>
    );
  }
  const tone = challenge.difficulty === 'easy' ? 'green' : challenge.difficulty === 'hard' ? 'red' : 'orange';
  const name = challenge.difficulty === 'easy' ? 'קל' : challenge.difficulty === 'hard' ? 'קשה' : 'בינוני';
  return (
    <Frame to={`/arena/${challenge.id}`} label="אתגר היום">
      <Tile icon={<Target />} tone="orange" size="l" />
      <div className="grid min-w-0 flex-1 gap-1">
        <b className="line-clamp-1 text-base leading-snug">
          <Ltr>{String(challenge.number).padStart(3, '0')}</Ltr> · <IsoNode>{challenge.title}</IsoNode>
        </b>
        <span>
          <Tag tone={tone}>{name}</Tag>
        </span>
      </div>
    </Frame>
  );
}

function TermSlide({ term }: { term?: GlossaryTerm }) {
  if (!term) {
    return (
      <Frame label="מושג היום">
        <Tile icon={<BookOpen />} tone="pink" size="l" />
        <span className="text-sm text-t2">נטען…</span>
      </Frame>
    );
  }
  return (
    <Frame to={`/term/${term.id}`} label="מושג היום">
      <Tile icon={<BookOpen />} tone="pink" size="l" />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <b className="line-clamp-1 text-base">
          <IsoNode>{term.en}</IsoNode>
        </b>
        <span className="line-clamp-2 text-sm text-t2">
          <IsoNode>{term.short}</IsoNode>
        </span>
      </div>
    </Frame>
  );
}

/**
 * A live widget like the ones on an iPhone's home screen: a few small cards side by side that you swipe (or drag with the mouse, or step with
 * the arrows and the dots). Native scroll-snap does the swiping on a phone; a mouse drag moves the scroll position directly and the snap points
 * take over when the button is released. Direction-agnostic: scrollLeft is physical, so the same maths works in RTL.
 */
export function LiveWidget({
  streak,
  best,
  bars,
  challenge,
  term,
  className,
}: {
  streak: number;
  best: number;
  bars: WeekBar[];
  challenge?: ArenaSummary;
  term?: GlossaryTerm;
  className?: string;
}) {
  const slides: Slide[] = [
    { id: 'streak', label: 'רצף ימים', icon: <Flame />, tone: 'orange', body: <StreakSlide streak={streak} best={best} bars={bars} /> },
    { id: 'week', label: 'השבוע שלך', icon: <CalendarDays />, tone: 'indigo', body: <WeekSlide bars={bars} /> },
    { id: 'goal', label: 'יעד שבועי', icon: <Trophy />, tone: 'green', body: <GoalSlide bars={bars} /> },
    { id: 'challenge', label: 'אתגר היום', icon: <Target />, tone: 'red', body: <ChallengeSlide challenge={challenge} /> },
    { id: 'term', label: 'מושג היום', icon: <BookOpen />, tone: 'pink', body: <TermSlide term={term} /> },
  ];
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const suppress = useRef(false);

  const sync = useCallback(() => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    setIndex(Math.max(0, Math.min(slides.length - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth))));
  }, [slides.length]);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    el.addEventListener('scroll', sync, { passive: true });
    return () => el.removeEventListener('scroll', sync);
  }, [sync]);

  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const go = (to: number) => {
    const el = track.current;
    if (!el) return;
    const n = Math.max(0, Math.min(slides.length - 1, to));
    // in RTL the first slide is at scrollLeft 0 and the next ones are negative
    const dir = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    el.scrollTo({ left: dir * n * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return; // touch and pen already swipe natively
    const el = track.current;
    if (!el) return;
    drag.current = { x: e.clientX, left: el.scrollLeft, moved: false };
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = track.current;
    if (!d || !el) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true;
      setDragging(true);
      el.setPointerCapture(e.pointerId);
    }
    if (d.moved) el.scrollLeft = d.left - dx;
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    setDragging(false);
    suppress.current = true;
    setTimeout(() => (suppress.current = false), 0);
    // snap to the nearest slide
    const el = track.current;
    if (el) go(Math.round(Math.abs(el.scrollLeft) / el.clientWidth));
  };
  // a drag that ends on a link must not follow it
  const onClickCapture = (e: React.MouseEvent) => {
    if (suppress.current) e.preventDefault();
  };

  // the widget turns to the next card every 5 seconds; a pointer over it, focus inside it, a drag or reduced motion hold it
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (reduce || hold || dragging) return;
    const t = setInterval(() => go(index >= slides.length - 1 ? 0 : index + 1), 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, hold, dragging, index, slides.length]);

  const last = slides.length - 1;
  const current = slides[index] ?? slides[0]!;
  const controls = (
    <div className="flex items-center">
      <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="הווידג'ט הקודם" className="grid size-7 place-items-center rounded-full border-0 bg-transparent text-t2 enabled:hover:bg-fill disabled:opacity-30">
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
      {slides.map((s, i) => (
        <button key={s.id} type="button" onClick={() => go(i)} aria-label={s.label} aria-current={i === index ? 'true' : undefined} className="grid size-7 place-items-center border-0 bg-transparent p-0">
          <i className={cn('block rounded-full motion-state transition-[width,background-color]', i === index ? 'h-1.5 w-4 bg-pri' : 'size-1.5 bg-fill')} />
        </button>
      ))}
      <button type="button" onClick={() => go(index + 1)} disabled={index === last} aria-label="הווידג'ט הבא" className="grid size-7 place-items-center rounded-full border-0 bg-transparent text-t2 enabled:hover:bg-fill disabled:opacity-30">
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
  return (
    <div onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)} className={cn('grid', className)}>
      <Panel title={current.label} icon={current.icon} tone={current.tone} actions={controls} bodyClassName="flex p-0" className="flex flex-col [&>div]:flex-1">
        <div
          ref={track}
          tabIndex={0}
          role="region"
          aria-roledescription="קרוסלה"
          aria-label="ווידג'טים"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onClickCapture={onClickCapture}
          onKeyDown={(e) => {
            // physical arrows: the one on the left moves to the slide on the left, which is the next one in RTL
            const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
            if (e.key === 'ArrowLeft') go(index + (rtl ? 1 : -1));
            else if (e.key === 'ArrowRight') go(index + (rtl ? -1 : 1));
          }}
          className={cn(
            'flex min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            dragging ? 'cursor-grabbing select-none' : 'cursor-grab snap-x snap-mandatory',
          )}
        >
          {slides.map((s, i) => (
            <div key={s.id} role="group" aria-roledescription="שקופית" aria-label={`${s.label}, ${i + 1} מתוך ${slides.length}`} className="w-full shrink-0 snap-center">
              {s.body}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
