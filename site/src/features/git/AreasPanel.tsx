import { computeStatus, headId, treeOf, short, type Repo } from '@/engines/git/model';

function Box({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-md border border-bd bg-s1 p-2.5">
      <h4 className="m-0 text-sm font-semibold">{title}</h4>
      <p className="m-0 mb-1.5 text-xs text-t2">{sub}</p>
      <ul className="m-0 grid list-none gap-1 p-0 text-sm" dir="ltr">
        {children}
      </ul>
    </section>
  );
}

const TONE = { ok: 'text-ok-ink', bad: 'text-bad-ink', warn: 'text-warn', mut: 'text-t2' } as const;

function Row({ name, note, tone = 'mut' }: { name: string; note?: string; tone?: keyof typeof TONE }) {
  return (
    <li className="flex items-center justify-between gap-2 font-mono">
      <span className="min-w-0 truncate">{name}</span>
      {note && (
        <span dir="rtl" className={`shrink-0 text-xs ${TONE[tone]}`}>
          {note}
        </span>
      )}
    </li>
  );
}

/** The three places a file can be: working folder, staging area, repository. Updates after every command. */
export function AreasPanel({ repo, version }: { repo: Repo; version: number }) {
  void version;
  if (!repo.initialised) return null;
  const st = computeStatus(repo);
  const head = headId(repo);
  const tree = treeOf(repo, head);
  const work = Object.keys(repo.worktree).sort();
  const staged = Object.keys(st.staged).sort();
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      <Box title="תיקיית עבודה" sub="הקבצים שאתם רואים">
        {work.length === 0 && <li className="text-t2" dir="rtl">ריקה</li>}
        {work.map((f) => (
          <Row key={f} name={f} {...(st.untracked.includes(f) ? { note: 'חדש', tone: 'warn' as const } : st.unstaged[f] ? { note: 'שונה', tone: 'warn' as const } : st.conflicts[f] ? { note: 'קונפליקט', tone: 'bad' as const } : {})} />
        ))}
        {Object.keys(st.unstaged).filter((f) => st.unstaged[f] === 'D').map((f) => (
          <Row key={`d-${f}`} name={f} note="נמחק" tone="bad" />
        ))}
      </Box>
      <Box title="Staging" sub="מה ייכנס לקומיט הבא">
        {staged.length === 0 && <li className="text-t2" dir="rtl">ריק</li>}
        {staged.map((f) => (
          <Row key={f} name={f} note={st.staged[f] === 'A' ? 'חדש' : st.staged[f] === 'D' ? 'נמחק' : st.staged[f] === 'R' ? 'שם חדש' : 'שונה'} tone="ok" />
        ))}
      </Box>
      <Box title="ריפו (HEAD)" sub={head ? `הקומיט ${short(head)}` : 'עוד אין קומיטים'}>
        {Object.keys(tree).length === 0 && <li className="text-t2" dir="rtl">ריק</li>}
        {Object.keys(tree).sort().map((f) => (
          <Row key={f} name={f} />
        ))}
      </Box>
    </div>
  );
}
