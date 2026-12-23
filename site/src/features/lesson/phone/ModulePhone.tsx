import { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, Clock, Layers, Target } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, Ltr, PhoneActionBar, PhoneNavBar, ProgressRing, Sheet, SkeletonBlock, cn } from '@/ui';
import { ToggleChip } from '@/ui/FilterBar';
import { Station as StationMark } from '@/ui/Station';
import { loadArenaList } from '../../arena/content';
import { useProgress as useArenaProgress } from '../../arena/progress';
import type { ArenaSummary } from '../../arena/problem';
import { content } from '../content';
import { lessonStation } from '../LessonParts';
import type { PathModule } from '../order';
import { useTerms } from '../Parts';
import { statusOf, type ProgressState } from '../progress';
import { ResetButton } from '../ResetProgress';
import { lineOfModule } from '../trackMapData';
import { CARD, ICON, LinkRow, ROW } from './rows';

/** "110 דקות" in words, rounded: כשעה, כשעתיים, כ-3 שעות. */
export function lengthText(minutes: number): string {
  if (minutes < 50) return `${minutes} דק׳`;
  const h = Math.max(1, Math.round(minutes / 60));
  return h === 1 ? 'כשעה' : h === 2 ? 'כשעתיים' : `כ-${h} שעות`;
}

function arenaLink(moduleId: string, mine: ArenaSummary[]): string {
  const q = new URLSearchParams();
  if (mine[0]?.lang === 'python') q.set('l', 'py');
  if (mine[0]?.lang === 'git') q.set('l', 'git');
  q.set('m', moduleId);
  return `/arena?${q.toString()}`;
}

/** The terms of all the lessons of a chapter, read from the lessons themselves. */
function useModuleTerms(ids: string[]): string[] {
  const key = ids.join(',');
  const [terms, setTerms] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all(key.split(',').filter(Boolean).map((id) => content.lesson(id).catch(() => null))).then((list) => {
      if (live) setTerms([...new Set(list.flatMap((l) => l?.terms ?? []))]);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return terms;
}

function TermList({ ids, onPick }: { ids: string[]; onPick: () => void }) {
  const terms = useTerms(ids);
  if (Object.keys(terms).length === 0) return <SkeletonBlock lines={4} />;
  return (
    <ul className="m-0 list-none p-0">
      {ids.map((id) => (
        <li key={id} className="border-t border-bd first:border-t-0">
          <AppLink to={`/term/${id}`} onClick={onPick} className={cn(ROW, 'px-0')}>
            <span className="grid min-w-0 flex-1">
              <span className="text-md font-semibold">{terms[id] ? <Ltr>{terms[id]!.en}</Ltr> : <Ltr>{id}</Ltr>}</span>
              {terms[id] && (
                <span className="truncate text-sm text-t2">
                  <IsoNode>{terms[id]!.he}</IsoNode>
                </span>
              )}
            </span>
            <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0 text-t3" />
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

/**
 * A chapter (or an academy level) as its own screen on a phone: a short head with progress, the lessons as stations, the chapter's
 * exercises and terms one tap away, and the one action at the thumb.
 */
export function ModulePhone({ module: m, stage, back, p }: { module: PathModule; stage?: string; back: string; p: ProgressState }) {
  const [problems, setProblems] = useState<ArenaSummary[]>([]);
  const [termsOpen, setTermsOpen] = useState(false);
  const [levels, setLevels] = useState<Array<'beginner' | 'advanced'>>([]);
  const solved = useArenaProgress();
  useEffect(() => {
    let live = true;
    loadArenaList().then((all) => live && setProblems(all), () => undefined);
    return () => {
      live = false;
    };
  }, []);
  const terms = useModuleTerms(m.lessons.map((l) => l.id));
  const done = m.lessons.filter((l) => p.lessons[l.id]?.completed).length;
  const pct = m.lessons.length ? Math.round((done / m.lessons.length) * 100) : 0;
  const at = m.lessons.findIndex((l) => !p.lessons[l.id]?.completed);
  const nextId = m.lessons[at]?.id;
  const mine = problems.filter((x) => x.lessons.some((l) => l.startsWith(`${m.id}-`)));
  const line = lineOfModule(m.id);
  const shown = m.lessons.filter((l) => levels.length === 0 || levels.includes(l.level <= 2 ? 'beginner' : 'advanced'));
  const flip = (l: 'beginner' | 'advanced') => setLevels((c) => (c.includes(l) ? c.filter((x) => x !== l) : [...c, l]));
  const started = done > 0 || (nextId ? Boolean(p.lessons[nextId]?.reached) : false);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <PhoneNavBar heading title={<IsoNode>{m.title_he}</IsoNode>} to={back} backLabel="חזרה למפת הלמידה" />
      <header className="flex items-center gap-3">
        <span aria-hidden="true" className={ICON}>
          <Layers />
        </span>
        <p className="m-0 min-w-0 flex-1 text-sm text-t2">
          {stage ? `שלב ${stage} · ` : ''}
          {m.lessons.length} שיעורים{m.lessons.length > 0 && ` · ${lengthText(m.lessons.reduce((n, l) => n + l.minutes, 0))}`}
        </p>
        <ProgressRing small value={pct} label={`התקדמות בפרק: ${pct}%`} />
      </header>
      {m.summary && (
        <p className="m-0 text-sm text-t2">
          <IsoNode>{m.summary}</IsoNode>
        </p>
      )}
      {m.academy && m.academy !== 'git' && (
        <div role="group" aria-label="רמה" className="flex gap-2">
          <ToggleChip pressed={levels.includes('beginner')} onPressedChange={() => flip('beginner')}>
            מתחילים
          </ToggleChip>
          <ToggleChip pressed={levels.includes('advanced')} onPressedChange={() => flip('advanced')}>
            מתקדמים
          </ToggleChip>
        </div>
      )}
      {m.lessons.length === 0 ? (
        <EmptyState icon={<Clock />} title="המודול הזה עוד בכתיבה" hint="השיעורים שלו מתווספים בהדרגה." />
      ) : shown.length === 0 ? (
        <p className="m-0 text-sm text-t2">אין בפרק הזה שיעורים ברמה שבחרתם.</p>
      ) : (
        <ol aria-label="השיעורים בפרק" className={CARD}>
          {shown.map((l, i) => {
            const isNext = l.id === nextId;
            const ex = mine.filter((x) => x.lessons.includes(l.id));
            return (
              <li key={l.id}>
                <AppLink to={`/lesson/${l.id}`} className={cn(ROW, 'py-0')}>
                  <StationMark line={line} state={lessonStation(statusOf(p.lessons[l.id]), isNext)} first={i === 0} last={i === shown.length - 1} />
                  <span className="grid min-w-0 flex-1 py-2">
                    <span className={cn('text-md leading-snug', isNext && 'font-semibold')}>
                      <IsoNode>{l.title_he}</IsoNode>
                    </span>
                    <span className="text-xs text-t2">
                      {l.minutes} דק׳{isNext ? ' · אתם כאן' : ''}
                      {ex.length > 0 ? ` · ${ex.filter((x) => solved[x.id]?.passed).length} מתוך ${ex.length} תרגילים` : ''}
                    </span>
                  </span>
                  <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0 text-t3" />
                </AppLink>
              </li>
            );
          })}
        </ol>
      )}
      {(mine.length > 0 || terms.length > 0) && (
        <ul className={CARD}>
          {mine.length > 0 && (
            <li>
              <LinkRow to={arenaLink(m.id, mine)} icon={<Target />} title="תרגילים לפרק" sub={mine.length === 1 ? 'תרגיל אחד בזירה' : `${mine.length} תרגילים בזירה`} />
            </li>
          )}
          {terms.length > 0 && (
            <li className="border-t border-bd first:border-t-0">
              <LinkRow onClick={() => setTermsOpen(true)} icon={<BookOpen />} title="מונחים בפרק" sub={`${terms.length} מונחים`} />
            </li>
          )}
        </ul>
      )}
      <ResetButton scope={{ name: `הפרק ${m.title_he}`, lessonIds: m.lessons.map((l) => l.id) }} label="איפוס הפרק" variant="quiet" className="w-full" />
      <Sheet open={termsOpen} onOpenChange={setTermsOpen} title="מונחים בפרק" detents={['full']}>
        {termsOpen && <TermList ids={terms} onPick={() => setTermsOpen(false)} />}
      </Sheet>
      {nextId && (
        <PhoneActionBar>
          <AppLink to={`/lesson/${nextId}`} className="flex-1 no-underline">
            <Button tabIndex={-1} className="w-full">
              {started ? `להמשיך בשיעור ${at + 1}` : `להתחיל את שיעור ${at + 1}`}
            </Button>
          </AppLink>
        </PhoneActionBar>
      )}
    </div>
  );
}
