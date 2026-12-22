import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, ChevronRight, Folder, FolderOpen } from 'lucide-react';
import { cn } from '@/ui';
import { extOf, nameOf, parentOf, type Row } from './model';

const BADGE: Record<string, { text: string; className: string }> = {
  py: { text: 'py', className: 'badge-python' },
  sql: { text: 'sql', className: 'badge-sql' },
  yml: { text: 'yml', className: 'badge-git' },
  yaml: { text: 'yml', className: 'badge-git' },
  md: { text: 'md', className: 'badge-cloud' },
  tf: { text: 'tf', className: 'badge-git' },
};

export function FileBadge({ path }: { path: string }) {
  const b = BADGE[extOf(path)] ?? { text: nameOf(path).startsWith('.git') ? 'git' : '··', className: 'text-t2' };
  return (
    <span aria-hidden="true" className={cn('w-5 shrink-0 text-center font-mono text-xs font-bold leading-none', b.className)}>
      {b.text}
    </span>
  );
}

/**
 * The explorer tree, like VS Code: left to right, arrows move, right opens a folder, left closes it or goes to its parent,
 * Enter shows the item. A click on a folder's chevron only opens or closes it.
 */
export function Tree({
  rows,
  selected,
  learned,
  touch = false,
  onSelect,
  onToggle,
}: {
  rows: Row[];
  selected: string;
  learned: ReadonlySet<string>;
  /** 44px rows for a finger */
  touch?: boolean;
  onSelect: (path: string) => void;
  onToggle: (path: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(selected);
  const tabStop = rows.some((r) => r.entry.id === focused) ? focused : rows.some((r) => r.entry.id === selected) ? selected : rows[0]?.entry.id;

  const item = (path: string) => ref.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`);
  // keep the open file in sight (a deep link, "next file", a search result)
  useEffect(() => {
    item(selected)?.scrollIntoView?.({ block: 'nearest' });
  }, [selected, rows.length]);

  const move = (path: string | undefined) => {
    if (path === undefined) return;
    setFocused(path);
    item(path)?.focus();
  };

  const onKey = (e: KeyboardEvent, i: number) => {
    const { entry, open } = rows[i]!;
    let used = true;
    if (e.key === 'ArrowDown') move(rows[i + 1]?.entry.id);
    else if (e.key === 'ArrowUp') move(rows[i - 1]?.entry.id);
    else if (e.key === 'Home') move(rows[0]?.entry.id);
    else if (e.key === 'End') move(rows[rows.length - 1]?.entry.id);
    else if (e.key === 'ArrowRight' && entry.dir) {
      if (open) move(rows[i + 1]?.entry.id);
      else onToggle(entry.id);
    } else if (e.key === 'ArrowLeft') {
      if (entry.dir && open) onToggle(entry.id);
      else if (parentOf(entry.id)) move(parentOf(entry.id));
    } else used = false;
    if (used) e.preventDefault();
  };

  return (
    <div ref={ref} role="tree" aria-label="תיקיות וקבצים" dir="ltr" className="grid content-start">
      {rows.map(({ entry, depth, open }, i) => {
        const on = entry.id === selected;
        const FolderIcon = open ? FolderOpen : Folder;
        const Chevron = open ? ChevronDown : ChevronRight;
        return (
          <button
            key={entry.id}
            type="button"
            role="treeitem"
            data-path={entry.id}
            aria-level={depth + 1}
            aria-selected={on}
            aria-expanded={entry.dir ? open : undefined}
            tabIndex={entry.id === tabStop ? 0 : -1}
            onFocus={() => setFocused(entry.id)}
            onKeyDown={(e) => onKey(e, i)}
            onClick={(e) => {
              if ((e.target as Element).closest('[data-chevron]')) onToggle(entry.id);
              else onSelect(entry.id);
            }}
            style={{ paddingInlineStart: `${0.25 + depth * (touch ? 0.875 : 0.75)}rem` }}
            className={cn(
              'flex w-full min-w-0 items-center gap-1.5 rounded-sm border-0 bg-transparent pe-2 text-start motion-state transition-colors',
              touch ? 'h-touch text-base' : 'h-7.5 text-sm',
              on ? 'sel-mark bg-pri-s font-semibold text-pri-ink' : 'text-t1 hover:bg-fill-2',
            )}
          >
            <span data-chevron={entry.dir ? '' : undefined} className={cn('grid h-full shrink-0 place-items-center text-t3', touch ? 'w-7' : 'w-4')}>
              {entry.dir && <Chevron aria-hidden="true" className="size-3.5" />}
            </span>
            {entry.dir ? <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-pri-ink" /> : <FileBadge path={entry.id} />}
            <span className="min-w-0 flex-1 truncate">{nameOf(entry.id)}</span>
            {learned.has(entry.id) && (
              <>
                <Check aria-hidden="true" className="size-3.5 shrink-0 text-ok-ink" />
                <span className="sr-only">נלמד</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
