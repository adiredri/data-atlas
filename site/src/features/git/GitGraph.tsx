import { useMemo } from 'react';
import { visualGraph } from '@/engines/git/visual';
import type { Repo } from '@/engines/git/model';

const ROW = 36;
const COL = 24;
const PAD = 16;
const LANE_COLORS = ['var(--color-pri)', 'var(--color-vio)', 'var(--color-ok)', 'var(--color-warn)', 'var(--color-cy)'];

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * The commit graph, drawn from the repository. Newest commit on top, one lane per line of work, branch names and HEAD
 * as labels. The SVG is decoration for sighted users; the list below it carries the same facts as text.
 */
export function GitGraph({ repo, version }: { repo: Repo; version: number }) {
  // `version` changes after every command: the repository object itself is mutated in place.
  const model = useMemo(() => visualGraph(repo), [repo, version]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!repo.initialised) {
    return <p className="m-0 rounded-md border border-bd bg-s2 p-3 text-sm text-t2">עוד אין ריפו. הריצו git init והגרף יופיע כאן.</p>;
  }
  if (model.nodes.length === 0) {
    return <p className="m-0 rounded-md border border-bd bg-s2 p-3 text-sm text-t2">אין עדיין קומיטים. אחרי הקומיט הראשון יופיע כאן הגרף.</p>;
  }
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const x = (col: number) => PAD + col * COL;
  const y = (row: number) => PAD + row * ROW;
  const labelX = x(model.cols) + 8;
  const longest = Math.max(...model.nodes.map((n) => 8 + Math.min(n.subject.length, 34) + n.refs.join(' ').length + (n.isHead ? 8 : 0)));
  const width = labelX + longest * 7.4 + 24;
  const height = y(model.nodes.length - 1) + PAD;
  const head = 'branch' in repo.head ? repo.head.branch : null;
  return (
    <div className="grid gap-2">
      <div role="region" aria-label="גרף הקומיטים" tabIndex={0} className="max-h-96 overflow-auto rounded-md border border-bd bg-s1" dir="ltr">
        <svg width={width} height={height} aria-hidden="true" className="block" style={{ minWidth: width }}>
          {model.edges.map((e, i) => {
            const a = byId.get(e.from);
            const b = byId.get(e.to);
            if (!a || !b) return null;
            const x1 = x(a.col);
            const y1 = y(a.row);
            const x2 = x(b.col);
            const y2 = y(b.row);
            const d = x1 === x2 ? `M${x1} ${y1} L${x2} ${y2}` : `M${x1} ${y1} C${x1} ${y1 + ROW * 0.7} ${x2} ${y2 - ROW * 0.7} ${x2} ${y2}`;
            return <path key={i} d={d} fill="none" strokeWidth={2} strokeDasharray={e.second ? '4 3' : undefined} style={{ stroke: LANE_COLORS[(e.second ? b.col : a.col) % LANE_COLORS.length] }} />;
          })}
          {model.nodes.map((n) => (
            <g key={n.id}>
              <circle cx={x(n.col)} cy={y(n.row)} r={n.merge ? 7 : 6} style={{ fill: n.merge ? 'var(--color-s1)' : LANE_COLORS[n.col % LANE_COLORS.length], stroke: LANE_COLORS[n.col % LANE_COLORS.length] }} strokeWidth={2.5} />
              {n.isHead && <circle cx={x(n.col)} cy={y(n.row)} r={11} fill="none" strokeWidth={1.5} style={{ stroke: 'var(--color-t1)' }} />}
              <RefsAndText n={n} x={labelX} y={y(n.row)} head={head} />
            </g>
          ))}
        </svg>
      </div>
      <ol className="sr-only" aria-label="הקומיטים, מהחדש לישן">
        {model.nodes.map((n) => (
          <li key={n.id}>
            {n.short} {n.subject}
            {n.refs.length ? `, ענפים ותגים: ${n.refs.join(', ')}` : ''}
            {n.isHead ? ', כאן HEAD' : ''}
            {n.merge ? ', קומיט מיזוג' : ''}
          </li>
        ))}
      </ol>
    </div>
  );
}

function RefsAndText({ n, x, y, head }: { n: ReturnType<typeof visualGraph>['nodes'][number]; x: number; y: number; head: string | null }) {
  let cx = x;
  const chips: Array<{ label: string; w: number; cur: boolean; tag: boolean; remote: boolean }> = [];
  const labels = n.isHead && !head ? ['HEAD', ...n.refs] : n.refs;
  for (const r of labels) {
    const w = r.length * 7 + 14;
    chips.push({ label: r, w, cur: r === head || r === 'HEAD', tag: r.startsWith('tag:'), remote: r.includes('/') && !r.startsWith('tag:') });
  }
  const items = chips.map((c) => {
    const at = cx;
    cx += c.w + 5;
    return { ...c, at };
  });
  return (
    <>
      {items.map((c) => (
        <g key={c.label}>
          <rect x={c.at} y={y - 10} width={c.w} height={20} rx={10} strokeWidth={1.5} style={{ fill: c.cur ? 'var(--color-pri)' : 'var(--color-s2)', stroke: c.cur ? 'var(--color-pri)' : c.tag ? 'var(--color-warn)' : c.remote ? 'var(--color-vio)' : 'var(--color-bd)' }} />
          <text x={c.at + c.w / 2} y={y + 4} textAnchor="middle" fontSize={12} fontFamily="var(--font-mono, monospace)" style={{ fill: c.cur ? 'var(--color-on-pri)' : 'var(--color-t1)' }}>
            {c.label}
          </text>
        </g>
      ))}
      <text x={cx + 2} y={y + 4} fontSize={13} fontFamily="var(--font-mono, monospace)" style={{ fill: 'var(--color-t1)', unicodeBidi: 'plaintext' }}>
        <tspan style={{ fill: 'var(--color-t2)' }}>{n.short}</tspan> {clip(n.subject, 34)}
      </text>
    </>
  );
}
