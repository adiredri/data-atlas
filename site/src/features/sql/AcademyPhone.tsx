import { ChevronLeft, type LucideIcon } from 'lucide-react';
import { AppLink, Button, IsoNode, PhoneActionBar, PhoneNavBar, ProgressRing, cn } from '@/ui';
import { lineOf } from '@/ui/MapPanel';
import { Station as StationMark } from '@/ui/Station';
import { CARD, ICON, ROW } from '../lesson/phone/rows';
import type { AcademyConfig } from './SqlAcademyPage';

interface Props {
  config: AcademyConfig;
  chapters: Array<{ id: string; title: string; done: number; total: number }>;
  done: number;
  total: number;
  exercises: number;
  solved: number;
  nextLesson: string | null;
  Icon: LucideIcon;
}

/** An academy on a phone: a short head with progress, its levels as stations (each one a screen), and practise or continue at the thumb. */
export function AcademyPhone({ config, chapters, done, total, exercises, solved, nextLesson, Icon }: Props) {
  const line = lineOf(config.id);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const current = chapters.find((c) => c.done < c.total)?.id;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <PhoneNavBar heading title={config.title} to="/path" backLabel="חזרה למפת הלמידה" />
      <header className="flex items-center gap-3">
        <span aria-hidden="true" className={ICON}>
          <Icon />
        </span>
        <p className="m-0 min-w-0 flex-1 text-sm text-t2">
          {chapters.length} {config.unit === 'רמה' ? 'פרקים' : 'חלקים'} · {done} מתוך {total} שיעורים · {solved} מתוך {exercises} תרגילים
        </p>
        <ProgressRing small value={pct} label={`התקדמות ב${config.title}`} />
      </header>
      <p className="m-0 text-sm text-t2">{config.intro}</p>
      <ol aria-label="פרקים" className={CARD}>
        {chapters.map((c, i) => {
          const finished = c.total > 0 && c.done === c.total;
          return (
            <li key={c.id}>
              <AppLink to={`/path/${c.id}`} className={cn(ROW, 'py-0')}>
                <StationMark line={line} state={finished ? 'done' : c.id === current ? 'current' : c.done > 0 ? 'started' : 'open'} first={i === 0} last={i === chapters.length - 1} />
                <span className="grid min-w-0 flex-1 py-2">
                  <span className="text-md leading-snug font-semibold">
                    <IsoNode>{c.title}</IsoNode>
                  </span>
                  <span className="text-xs text-t2">{finished ? 'הושלם' : c.done > 0 ? `${c.done} מתוך ${c.total} שיעורים` : 'עוד לא התחלת'}</span>
                </span>
                <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0 text-t3" />
              </AppLink>
            </li>
          );
        })}
      </ol>
      <PhoneActionBar>
        <AppLink to={`/arena${config.arenaQuery}`} className="flex-1 no-underline">
          <Button tabIndex={-1} variant="secondary" className="w-full">
            לתרגל
          </Button>
        </AppLink>
        {nextLesson && (
          <AppLink to={`/lesson/${nextLesson}`} className="flex-1 no-underline">
            <Button tabIndex={-1} className="w-full">
              להמשיך
            </Button>
          </AppLink>
        )}
      </PhoneActionBar>
    </div>
  );
}
