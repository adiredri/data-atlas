import type { ReactNode } from 'react';
import { cn } from './cn';
import { IsoNode } from './bidi';
import { NavTile, type Tone } from './shell/Nav';

/**
 * The head of one entry (round 8, mockup `termHead`): a big icon tile (or a logo) and the title with its subtitle on the
 * start side, tags and actions at the end. It is a container of its own, only as tall as its content; on a narrow screen the
 * tags drop under the title. Used by a library entry, a project table, a job, an ADR, a meeting, a document.
 */
export function EntryHeader({
  icon,
  tone = 'navy',
  logo,
  title,
  subtitle,
  tags,
  actions,
  as: Tag = 'h1',
  className,
}: {
  /** an icon on a coloured tile; ignored when `logo` is given */
  icon?: ReactNode;
  tone?: Tone;
  /** a brand logo or other picture, drawn in place of the tile */
  logo?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  tags?: ReactNode;
  actions?: ReactNode;
  as?: 'h1' | 'h2';
  className?: string;
}) {
  return (
    <header className={cn('flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-bd bg-s1 px-4 py-3.5 shadow-1', className)}>
      {logo ?? (icon && <NavTile tone={tone} className="size-12 rounded-lg [&_svg]:size-6">{icon}</NavTile>)}
      <div className="min-w-0 flex-1 basis-60">
        <Tag className="m-0 text-xl leading-tight font-semibold text-balance text-t1 [overflow-wrap:anywhere]">
          <IsoNode>{title}</IsoNode>
        </Tag>
        {subtitle && <p className="m-0 mt-0.5 text-sm leading-snug text-t2 [overflow-wrap:anywhere]">{subtitle}</p>}
      </div>
      {(tags || actions) && (
        <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5">
          {tags}
          {actions}
        </div>
      )}
    </header>
  );
}
