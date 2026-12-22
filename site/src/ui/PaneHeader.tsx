import { type ReactNode } from 'react';
import { cn } from './cn';
import { IsoNode } from './bidi';
import { NavTile, type Tone } from './shell/Nav';

/**
 * The header row of a pane (round 9, G8), instead of a big "hero" card: a colour tile, the title, one line under it, then at the
 * end a ring or a number (`meta`) and the main action. At most 96px tall on a desktop screen; the line is cut to one line, never
 * wrapped. On a phone the chips and the action move under the title when they do not fit beside it. Use it at the top of the content of a path, academy, module or guide area, before the boxes.
 */
export function PaneHeader({
  title,
  sub,
  icon,
  tone = 'navy',
  tile,
  meta,
  action,
  as: Heading = 'h2',
  className,
}: {
  title: ReactNode;
  /** one quiet line under the title */
  sub?: ReactNode;
  /** the icon on the colour tile */
  icon?: ReactNode;
  tone?: Tone;
  /** a finished tile (`<KindTile>` or an avatar) instead of `icon` + `tone` */
  tile?: ReactNode;
  /** a progress ring, a number or a few chips at the end */
  meta?: ReactNode;
  /** the main action (one button) */
  action?: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}) {
  return (
    <header data-pane-header className={cn('flex min-w-0 items-center gap-3 max-sm:flex-wrap rounded-lg border border-bd bg-s1 px-4 py-3 shadow-1 lg:max-h-24', className)}>
      {tile ?? (icon ? <NavTile tone={tone} className="size-10 [&_svg]:size-5">{icon}</NavTile> : null)}
      <div className="grid min-w-0 flex-1 gap-0.5 max-sm:min-w-40">
        <Heading className="m-0 truncate text-lg font-semibold leading-snug text-t1">{typeof title === 'string' ? <IsoNode>{title}</IsoNode> : title}</Heading>
        {sub && <p className="m-0 truncate text-sm text-t2">{typeof sub === 'string' ? <IsoNode>{sub}</IsoNode> : sub}</p>}
      </div>
      {meta && <div className="flex shrink-0 items-center gap-2">{meta}</div>}
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </header>
  );
}
