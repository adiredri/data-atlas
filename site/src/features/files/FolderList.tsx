import { ChevronLeft, Folder } from 'lucide-react';
import { AppLink, Ltr } from '@/ui';
import { Rich } from './Rich';
import { FileBadge } from './Tree';
import { fileHref } from './href';
import { nameOf, type Entry, type Project } from './model';

const countFiles = (project: Project, dir: string): number => (project.children.get(dir) ?? []).reduce((n, e) => n + (e.dir ? countFiles(project, e.id) : 1), 0);

/** What a folder holds: one row per child, with its one-line explanation. */
export function FolderList({ project, dir }: { project: Project; dir: string }) {
  return (
    <ul className="m-0 list-none p-0">
      {(project.children.get(dir) ?? []).map((e: Entry) => (
        <li key={e.id} className="border-b border-bd">
          <AppLink to={fileHref(e.id)} className="flex min-h-touch items-center gap-3 px-3 py-2 text-t1 no-underline hover:bg-fill-2">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-md border border-bd text-pri-ink">
              {e.dir ? <Folder className="size-4" /> : <FileBadge path={e.id} />}
            </span>
            <span className="grid min-w-0 flex-1">
              <Ltr mono className="justify-self-start font-semibold">
                {nameOf(e.id)}
              </Ltr>
              {e.summary && (
                <span className="text-sm text-t2">
                  <Rich text={e.summary} />
                </span>
              )}
            </span>
            {e.dir && <span className="shrink-0 text-xs text-t2">{countFiles(project, e.id)} קבצים</span>}
            <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-t3" />
          </AppLink>
        </li>
      ))}
    </ul>
  );
}
