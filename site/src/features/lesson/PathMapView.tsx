import { Check, ChevronDown } from 'lucide-react';
import { HoverCard } from 'radix-ui';
import { AppLink, Button, IsoNode, Menu, cn, usePortalContainer, type MenuEntry } from '@/ui';
import { GLASS_PANEL } from '@/ui/overlay';
import { ROLE_TRACKS, WEIGHT_HE, moduleTick } from './curriculum';
import { STATE_HE, type MapColumn, type Station, type StationState } from './pathMap';

/*
  The transit map. Every stage of the data lifecycle is a column, every module a station on its rail. The selected role's
  line is solid navy; stations outside it hang on a dashed branch. State is always a shape plus a word, never colour alone.
*/

const DOT: Record<StationState, string> = {
  done: 'border-pri bg-pri text-on-pri',
  progress: 'border-pri bg-s1 text-pri-ink',
  next: 'border-pri bg-s1 text-pri-ink ring-4 ring-pri-s',
  idle: 'border-t2 bg-s1 text-t2',
  soon: 'border-bd bg-s2 text-t2 border-dashed',
};

export function StationDot({ station, className }: { station: Station; className?: string }) {
  const { state, core } = station;
  return (
    <span aria-hidden="true" className={cn('relative grid size-5 shrink-0 place-items-center rounded-full border-2', DOT[state], !core && state !== 'done' && 'border-dashed', className)}>
      {state === 'done' && <Check className="size-3" strokeWidth={3} />}
      {state === 'progress' && <span className="size-2 rounded-full bg-pri" />}
      {state === 'next' && <span className="size-2.5 rounded-full bg-pri" />}
    </span>
  );
}

function StationCard({ s }: { s: Station }) {
  const m = s.module;
  const minutes = m.lessons.reduce((a, l) => a + l.minutes, 0);
  return (
    <div className="grid gap-2">
      <p className="text-xs text-t2" dir="ltr" lang="en">
        {m.title_en}
      </p>
      <p className="text-sm">
        <IsoNode>{m.summary}</IsoNode>
      </p>
      {m.built && (
        <>
          <p className="text-xs text-t2">
            {m.lessons.length} שיעורים · כ-{minutes} דקות
          </p>
          <ol className="m-0 grid list-none gap-1 p-0 text-sm">
            {m.lessons.slice(0, 3).map((l, i) => (
              <li key={l.id} className="truncate">
                {i + 1}. <IsoNode>{l.title_he}</IsoNode>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

function StationRow({ s, selected, last, nextCore }: { s: Station; selected: boolean; last: boolean; nextCore: boolean }) {
  const container = usePortalContainer();
  const m = s.module;
  const railSolid = s.core && nextCore;
  return (
    <li className="grid grid-cols-[calc(var(--spacing)*5)_minmax(0,1fr)] gap-x-3">
      <div className="relative grid justify-items-center">
        <StationDot station={s} className="mt-2.5" />
        {!last && <span aria-hidden="true" className={cn('absolute inset-x-0 top-5 bottom-0 mx-auto w-0 border-s-2', railSolid ? 'border-pri' : 'border-dashed border-t2/60')} />}
      </div>
      <HoverCard.Root openDelay={250} closeDelay={80}>
        <HoverCard.Trigger asChild>
          <AppLink
            to={`/path/${m.id}`}
            aria-current={selected ? 'true' : undefined}
            className={cn(
              'mb-1.5 grid min-h-touch content-center gap-0.5 rounded-md px-2.5 py-1.5 text-t1 no-underline lg:min-h-0 lg:py-1',
              selected ? 'bg-pri-s' : 'hover:bg-s2',
              s.state === 'soon' && 'text-t2',
            )}
          >
            <span className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
              <IsoNode>{m.title_he}</IsoNode>
              {s.state === 'next' && <span className="rounded-sm bg-pri px-1.5 text-xs font-bold text-on-pri">הבא</span>}
            </span>
            <span className="text-xs text-t2">
              <span className="me-1.5">{moduleTick(m.id) === 'יסודות' ? 'יסודות' : `מודול ${moduleTick(m.id)}`}</span>·
              <span className="ms-1.5">{m.built && s.total ? `${s.done}/${s.total} שיעורים` : 'בקרוב'}</span>
            </span>
            <span className="sr-only">
              {STATE_HE[s.state]}. {s.core ? 'על הקו שלך' : 'ענף אופציונלי'}. חשיבות: {WEIGHT_HE[s.weight]}
            </span>
          </AppLink>
        </HoverCard.Trigger>
        <HoverCard.Portal container={container}>
          <HoverCard.Content side="bottom" align="start" sideOffset={6} collisionPadding={12} className={cn(GLASS_PANEL, 'w-72 max-w-(--radix-hover-card-content-available-width) p-3.5')}>
            <StationCard s={s} />
          </HoverCard.Content>
        </HoverCard.Portal>
      </HoverCard.Root>
    </li>
  );
}

export function TransitMap({ columns, cross, selected }: { columns: MapColumn[]; cross: Station[]; selected: string }) {
  return (
    <section aria-label="מפת המסלול" className="grid gap-6">
      <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        {columns.map((c) => (
          <div key={c.stage.id} className="grid content-start gap-2">
            <header className="sticky top-(--spacing-topbar) z-10 flex items-baseline gap-2 border-b-2 border-t1 bg-bg py-1.5 lg:static">
              <span aria-hidden="true" className="font-display text-lg font-bold text-pri-ink">
                {c.index}
              </span>
              <h2 className="m-0 text-md font-bold">{c.stage.he}</h2>
              <small className="ms-auto text-xs text-t2" dir="ltr" lang="en">
                {c.stage.en}
              </small>
            </header>
            <ol className="m-0 grid list-none p-0">
              {c.stations.map((s, i) => (
                <StationRow key={s.module.id} s={s} selected={s.module.id === selected} last={i === c.stations.length - 1} nextCore={c.stations[i + 1]?.core ?? false} />
              ))}
            </ol>
          </div>
        ))}
      </div>

      {cross.length > 0 && (
        <div className="grid gap-2">
          <header className="flex items-baseline gap-2 border-b-2 border-t1 py-1.5">
            <h2 className="m-0 text-md font-bold">נושאים חוצים</h2>
            <small className="text-xs text-t2">עוברים לאורך כל השלבים</small>
          </header>
          <ol className="m-0 grid list-none gap-x-6 p-0 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
            {cross.map((s) => (
              <StationRow key={s.module.id} s={s} selected={s.module.id === selected} last nextCore={false} />
            ))}
          </ol>
        </div>
      )}

      <Legend />
    </section>
  );
}

function Legend() {
  const item = (state: StationState, text: string, core = true) => (
    <li className="flex items-center gap-2">
      <StationDot station={{ state, core } as Station} />
      {text}
    </li>
  );
  return (
    <ul aria-label="מקרא" className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 border-t border-bd p-0 pt-3 text-xs text-t2">
      {item('done', 'הושלם')}
      {item('progress', 'בתהליך')}
      {item('next', 'הבא בתור')}
      {item('idle', 'עוד לא התחלתם')}
      {item('idle', 'ענף אופציונלי לתפקיד', false)}
      {item('soon', 'בקרוב')}
    </ul>
  );
}

export function RoleMenu({ track, onChange }: { track: string; onChange: (id: (typeof ROLE_TRACKS)[number]['id']) => void }) {
  const current = ROLE_TRACKS.find((t) => t.id === track) ?? ROLE_TRACKS[0]!;
  const entries: MenuEntry[] = ROLE_TRACKS.map((t) => ({
    type: 'item',
    label: t.label,
    icon: t.id === track ? <Check className="size-4" aria-hidden="true" /> : <span className="size-4" aria-hidden="true" />,
    onSelect: () => onChange(t.id),
  }));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="text-sm text-t2">המסלול שלי</span>
      <Menu
        label="בחירת תפקיד"
        entries={entries}
        trigger={
          <Button variant="secondary" aria-label={`המסלול שלי: ${current.label}. לחצו כדי לשנות תפקיד`} icon={<ChevronDown className="size-4" aria-hidden="true" />}>
            <IsoNode>{current.label}</IsoNode>
          </Button>
        }
      />
    </div>
  );
}
