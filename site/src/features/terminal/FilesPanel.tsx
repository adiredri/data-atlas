import { useMemo } from 'react';
import { File, Folder, Link2 } from 'lucide-react';
import { listTree, modeString } from '@/engines/terminal';
import type { Session } from '@/engines/terminal';

/** The live file tree under the learner's home, with each entry's permissions. It redraws after every command (`version`). */
export function FilesPanel({ session, version }: { session: Session; version: number }) {
  const rows = useMemo(() => {
    void version;
    const home = session.env.HOME ?? '/';
    const all = listTree(session, home);
    // the folder the learner is in first matters most: show the whole home, capped so a big tree stays readable
    return all.slice(0, 80).map((r) => ({ ...r, name: r.path.slice(r.path.lastIndexOf('/') + 1), isCwd: r.path === session.cwd }));
  }, [session, version]);
  return (
    <section aria-label="הקבצים במחשב המדומה" className="grid gap-1">
      <h3 className="m-0 text-sm font-semibold">הקבצים בתיקיית הבית (מדומה)</h3>
      <ul className="m-0 max-h-64 list-none overflow-auto rounded-md border border-bd bg-s1 p-2 font-mono text-xs" dir="ltr">
        {rows.map((r) => (
          <li key={r.path} className={`flex items-center gap-2 py-0.5 ${r.isCwd ? 'font-semibold text-pri' : ''}`} style={{ paddingInlineStart: `${r.depth * 14}px` }}>
            {r.kind === 'd' ? <Folder className="size-3.5 shrink-0" aria-hidden="true" /> : r.kind === 'l' ? <Link2 className="size-3.5 shrink-0" aria-hidden="true" /> : <File className="size-3.5 shrink-0" aria-hidden="true" />}
            <span className="truncate">{r.name}{r.kind === 'd' ? '/' : ''}{r.target ? ` -> ${r.target}` : ''}</span>
            <span className="ms-auto shrink-0 text-t2">{r.kind === 'l' ? '' : `${modeString(r.mode)} ${r.mode.toString(8)}`}</span>
          </li>
        ))}
        {rows.length === 0 && <li className="text-t2">אין קבצים</li>}
      </ul>
    </section>
  );
}
