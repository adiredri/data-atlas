import { useState } from 'react';
import { Check, ChevronDown, Waypoints } from 'lucide-react';
import { AppLink, IsoNode, LargeTitle, ProgressRing, SearchButton, Sheet, cn } from '@/ui';
import { LINE_LABEL, LINE_VAR, type LineId } from '@/ui/MapPanel';
import { Station as StationMark } from '@/ui/Station';
import { ROLE_TRACKS } from '../curriculum';
import type { MapColumn, Station } from '../pathMap';
import { stageState } from '../PathMapView';
import { progress } from '../progress';
import { ResetButton } from '../ResetProgress';
import { lineOfModule, type TrackMapData } from '../trackMapData';
import { PhoneMap } from './PhoneMap';
import { CARD, ROW } from './rows';

interface Props {
  track: string;
  trackMap: TrackMapData;
  columns: MapColumn[];
  cross: Station[];
  nextModuleId: string | null;
  next: { id: string; title_he: string } | null;
  done: number;
  total: number;
  modulesBuilt: number;
}

/** A line of the map opens its academy; the cloud line has none, so it opens its first unfinished chapter. */
function lineTarget(id: LineId, data: TrackMapData): string | null {
  if (id === 'sql' || id === 'python' || id === 'git') return `/${id}`;
  const l = data.lines.find((x) => x.def.id === id);
  const s = l?.stations.find((x) => x.state !== 'done') ?? l?.stations[0];
  return s ? `/path/${s.target}` : null;
}

/** One chapter on a stage's line. */
function ChapterRow({ s, current, first, last }: { s: Station; current: boolean; first: boolean; last: boolean }) {
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  return (
    <li>
      <AppLink to={`/path/${s.module.id}`} className={cn(ROW, 'py-0')}>
        <StationMark line={lineOfModule(s.module.id)} state={s.state === 'done' ? 'done' : current ? 'current' : s.state === 'progress' ? 'started' : 'open'} first={first} last={last} />
        <span className={cn('min-w-0 flex-1 py-2 text-md leading-snug', current && 'font-semibold')}>
          <IsoNode>{s.module.title_he}</IsoNode>
        </span>
        {s.state === 'soon' ? (
          <span className="shrink-0 text-xs text-t2">בקרוב</span>
        ) : current || (pct > 0 && pct < 100) ? (
          <ProgressRing small value={pct} label={`התקדמות ב${s.module.title_he}: ${pct}%`} />
        ) : null}
      </AppLink>
    </li>
  );
}

/** The path on a phone: the role as the title, the small map, the five lines, then the stages; a chapter opens as its own screen. */
export function PathPhone({ track, trackMap, columns, cross, nextModuleId, next, done, total, modulesBuilt }: Props) {
  const [roles, setRoles] = useState(false);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const role = ROLE_TRACKS.find((t) => t.id === track) ?? ROLE_TRACKS[0]!;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const groups = [
    ...columns.map((c) => ({ id: c.stage.id, n: c.index as number | null, title: c.stage.he, stations: c.stations, state: stageState(c, nextModuleId) })),
    ...(cross.length ? [{ id: 'cross', n: null, title: 'נושאים חוצים', stations: cross, state: cross.some((s) => s.module.id === nextModuleId) ? ('current' as const) : ('upcoming' as const) }] : []),
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <LargeTitle
        title={
          <button type="button" aria-haspopup="dialog" aria-expanded={roles} onClick={() => setRoles(true)} className="flex h-touch max-w-full items-center gap-1.5 border-0 bg-transparent p-0 text-start font-bold">
            <span className="sr-only">מפת הלמידה, מסלול </span>
            <span className="truncate">
              <IsoNode>{role.label}</IsoNode>
            </span>
            <ChevronDown aria-hidden="true" className="size-4.5 shrink-0" />
          </button>
        }
        end={<SearchButton />}
      />
      <PhoneMap data={trackMap} />
      <ul aria-label="קווי הלימוד" className="-mx-4 m-0 flex list-none gap-1.5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none]">
        {trackMap.lines.map((l) => {
          const to = lineTarget(l.def.id, trackMap);
          return (
            <li key={l.def.id} className="shrink-0">
              <AppLink to={to ?? '/path'} className="hit-area flex h-9 items-center gap-2 rounded-md border border-bd px-3 text-sm font-semibold text-t2 no-underline">
                <i aria-hidden="true" className="h-1 w-3.5 rounded-full" style={{ background: LINE_VAR[l.def.id] }} />
                {LINE_LABEL[l.def.id]}
                <span dir="ltr" className="font-normal">
                  {l.percent}%
                </span>
              </AppLink>
            </li>
          );
        })}
      </ul>
      <ol aria-label="שלבי המסלול" className={CARD}>
        {groups.map((g) => {
          const current = g.state === 'current';
          const open = opened[g.id] ?? current;
          const finished = g.stations.filter((s) => s.state === 'done').length;
          const ids = g.stations.flatMap((s) => s.module.lessons.map((l) => l.id));
          return (
            <li key={g.id} className="border-t border-bd first:border-t-0">
              <button type="button" aria-expanded={open} onClick={() => setOpened((o) => ({ ...o, [g.id]: !open }))} className={cn(ROW, 'min-h-13', current && 'bg-pri-s')}>
                <span
                  aria-hidden="true"
                  className={cn('grid size-6 shrink-0 place-items-center rounded-full border-2 border-line-core text-xs font-bold', (g.state === 'done' || current) && 'bg-line-core text-on-pri')}
                >
                  {g.state === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : (g.n ?? <Waypoints className="size-3.5" />)}
                </span>
                <span className="min-w-0 flex-1 text-md font-semibold">{g.title}</span>
                <span className="shrink-0 text-sm text-t2">{current ? `${finished} מתוך ${g.stations.length} פרקים` : g.stations.length === 1 ? 'פרק אחד' : `${g.stations.length} פרקים`}</span>
              </button>
              {open && (
                <div className="border-t border-bd">
                  <ol className="m-0 list-none p-0">
                    {g.stations.map((s, i) => (
                      <ChapterRow key={s.module.id} s={s} current={s.module.id === nextModuleId} first={i === 0} last={i === g.stations.length - 1} />
                    ))}
                  </ol>
                  {ids.some((id) => progress.get().lessons[id]) && (
                    <div className="px-3 pb-2">
                      <ResetButton scope={{ name: g.title, lessonIds: ids }} label="איפוס השלב" variant="quiet" />
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <Sheet open={roles} onOpenChange={setRoles} title="המסלול שלי" fit>
        <p className="m-0 mb-2 text-sm text-t2">
          {modulesBuilt} פרקים · {done} מתוך {total} שיעורים הושלמו ({pct}%)
        </p>
        {next && (
          <AppLink to={`/lesson/${next.id}`} onClick={() => setRoles(false)} className="mb-2 flex min-h-touch items-center text-md font-semibold text-pri-ink">
            <span>
              השיעור הבא: <IsoNode>{next.title_he}</IsoNode>
            </span>
          </AppLink>
        )}
        <ul role="radiogroup" aria-label="בחירת תפקיד" className="m-0 list-none p-0">
          {ROLE_TRACKS.map((t) => (
            <li key={t.id} role="presentation" className="border-t border-bd">
              <button
                type="button"
                role="radio"
                aria-checked={t.id === track}
                onClick={() => {
                  progress.setTrack(t.id);
                  setRoles(false);
                }}
                className={cn(ROW, 'px-1')}
              >
                <span className={cn('min-w-0 flex-1 text-md', t.id === track && 'font-semibold')}>
                  <IsoNode>{t.label}</IsoNode>
                </span>
                {t.id === track && <Check aria-hidden="true" className="size-4.5 text-pri-ink" />}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}
