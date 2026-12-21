import { useId, useMemo, useState } from 'react';
import { Button, Chip, cn } from '@/ui';

/*
  Diagrams as code, in miniature. This is NOT Mermaid: it understands a small subset of its flowchart syntax
  (`flowchart LR|TD`, `A --> B`, `A -->|label| B`, `ID["text"]`, `ID[("text")]`, `\n` inside a label) and draws it
  as SVG with no dependency, so the lesson can show the idea (text in, diagram out, a one-line diff) while the
  initial bundle stays untouched. Lines it cannot draw (subgraph, style, other diagram types) are listed, not hidden.
*/

export interface DNode {
  id: string;
  label: string;
}
export interface DEdge {
  from: string;
  to: string;
  label?: string;
}
export interface Parsed {
  dir: 'LR' | 'TB';
  nodes: DNode[];
  edges: DEdge[];
  errors: { line: number; text: string }[];
  skipped: { line: number; text: string }[];
}

const HEADER = /^(?:flowchart|graph)\s*(LR|RL|TD|TB|BT)?$/i;
const SKIP = /^(subgraph\b|end$|classDef\b|class\b|style\b|linkStyle\b|direction\b)/;
const NODE = /^([A-Za-z_][\w]*)\s*(?:\[\(?\s*"?(.*?)"?\s*\)?\])?$/;

/** Parse the supported subset. Pure, so it can be tested. */
export function parseDiagram(text: string): Parsed {
  const out: Parsed = { dir: 'LR', nodes: [], edges: [], errors: [], skipped: [] };
  const byId = new Map<string, DNode>();
  const touch = (id: string, label?: string): void => {
    const known = byId.get(id);
    if (known) {
      if (label) known.label = label;
      return;
    }
    const node = { id, label: label || id };
    byId.set(id, node);
    out.nodes.push(node);
  };
  let sawHeader = false;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/%%.*$/, '').trim();
    const n = i + 1;
    if (!line) return;
    if (!sawHeader) {
      const m = HEADER.exec(line);
      sawHeader = true;
      if (!m) {
        out.errors.push({ line: n, text: 'השורה הראשונה צריכה להיות flowchart LR או flowchart TD' });
        return;
      }
      const d = (m[1] ?? 'LR').toUpperCase();
      out.dir = d === 'LR' || d === 'RL' ? 'LR' : 'TB';
      return;
    }
    if (SKIP.test(line)) {
      out.skipped.push({ line: n, text: line });
      return;
    }
    // "A --> B", "A -.-> B", "A -->|label| B", chains "A --> B --> C"; the capture group keeps each edge label
    const parts = line.split(/\s*(?:-->|-\.->)\s*(?:\|([^|]*)\|\s*)?/);
    const nodes: { id: string; label?: string }[] = [];
    const labels: (string | undefined)[] = [];
    let bad = false;
    for (let k = 0; k < parts.length; k += 2) {
      const m = NODE.exec((parts[k] ?? '').trim());
      if (!m) {
        bad = true;
        break;
      }
      nodes.push({ id: m[1] as string, label: m[2] });
      labels.push(parts[k + 1]);
    }
    if (bad || nodes.length === 0) {
      out.errors.push({ line: n, text: `לא הצלחתי לקרוא: ${line}` });
      return;
    }
    nodes.forEach((x) => touch(x.id, x.label?.replace(/\\n/g, '\n')));
    for (let k = 0; k + 1 < nodes.length; k++) {
      const from = nodes[k]?.id as string;
      const to = nodes[k + 1]?.id as string;
      const label = labels[k]?.trim().replace(/^"|"$/g, '');
      out.edges.push(label ? { from, to, label } : { from, to });
    }
  });
  return out;
}

export interface Placed {
  id: string;
  lines: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  rank: number;
}
export interface Laid {
  nodes: Placed[];
  edges: { d: string; label?: string; lx: number; ly: number }[];
  width: number;
  height: number;
}

const CHAR = 7.4;
const GAP_RANK = 64;
const GAP_CROSS = 22;
const PAD = 12;

/** Layered layout: rank = longest path from a source (back edges ignored), order by neighbours' position. */
export function layoutDiagram(p: Parsed): Laid {
  const ids = p.nodes.map((n) => n.id);
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  p.edges.forEach((e) => out.get(e.from)?.push(e.to));
  // find back edges with a depth-first walk so cycles do not stretch the diagram
  const state = new Map<string, 0 | 1 | 2>();
  const back = new Set<string>();
  const visit = (id: string): void => {
    state.set(id, 1);
    for (const t of out.get(id) ?? []) {
      const s = state.get(t) ?? 0;
      if (s === 1) back.add(`${id}>${t}`);
      else if (s === 0) visit(t);
    }
    state.set(id, 2);
  };
  ids.forEach((id) => {
    if (!state.get(id)) visit(id);
  });
  const rank = new Map<string, number>(ids.map((id) => [id, 0]));
  for (let pass = 0; pass < ids.length; pass++) {
    let changed = false;
    p.edges.forEach((e) => {
      if (back.has(`${e.from}>${e.to}`) || e.from === e.to) return;
      const r = (rank.get(e.from) ?? 0) + 1;
      if (r > (rank.get(e.to) ?? 0)) {
        rank.set(e.to, r);
        changed = true;
      }
    });
    if (!changed) break;
  }
  const maxRank = Math.max(0, ...rank.values());
  const sizeOf = (n: DNode) => {
    const lines = n.label.split('\n');
    const longest = Math.max(...lines.map((l) => l.length));
    return { lines, w: Math.max(76, Math.round(longest * CHAR + 28)), h: 22 + 17 * lines.length };
  };
  const columns: DNode[][] = Array.from({ length: maxRank + 1 }, () => []);
  p.nodes.forEach((n) => columns[rank.get(n.id) ?? 0]?.push(n));
  const pos = new Map<string, number>();
  columns.forEach((col, r) => {
    if (r > 0) {
      const mean = (n: DNode) => {
        const preds = p.edges.filter((e) => e.to === n.id && !back.has(`${e.from}>${e.to}`)).map((e) => pos.get(e.from) ?? 0);
        return preds.length ? preds.reduce((a, b) => a + b, 0) / preds.length : 0;
      };
      col.sort((a, b) => mean(a) - mean(b));
    }
    col.forEach((n, i) => pos.set(n.id, i));
  });
  const lr = p.dir === 'LR';
  const along = (s: { w: number; h: number }) => (lr ? s.w : s.h);
  const across = (s: { w: number; h: number }) => (lr ? s.h : s.w);
  const sized = columns.map((col) => col.map((n) => ({ n, ...sizeOf(n) })));
  const extent = sized.map((col) => col.reduce((a, s) => a + across(s), 0) + GAP_CROSS * Math.max(0, col.length - 1));
  const crossMax = Math.max(0, ...extent);
  const placed: Placed[] = [];
  let cursor = PAD;
  sized.forEach((col, r) => {
    const thick = Math.max(0, ...col.map(along));
    let c = PAD + (crossMax - (extent[r] ?? 0)) / 2;
    col.forEach((s) => {
      const a = cursor + (thick - along(s)) / 2;
      placed.push(lr ? { id: s.n.id, lines: s.lines, x: a, y: c, w: s.w, h: s.h, rank: r } : { id: s.n.id, lines: s.lines, x: c, y: a, w: s.w, h: s.h, rank: r });
      c += across(s) + GAP_CROSS;
    });
    cursor += thick + GAP_RANK;
  });
  const at = new Map(placed.map((q) => [q.id, q]));
  const edges = p.edges.flatMap((e) => {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) return [];
    const isBack = back.has(`${e.from}>${e.to}`) || e.from === e.to;
    const [sx, sy, tx, ty] = lr
      ? isBack
        ? [a.x + a.w / 2, a.y, b.x + b.w / 2, b.y]
        : [a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2]
      : isBack
        ? [a.x, a.y + a.h / 2, b.x, b.y + b.h / 2]
        : [a.x + a.w / 2, a.y + a.h, b.x + b.w / 2, b.y];
    let d: string;
    let lx = (sx + tx) / 2;
    let ly = (sy + ty) / 2;
    if (isBack) {
      // loop around the outside so a cycle stays readable
      const bend = lr ? -34 : -34;
      d = lr ? `M${sx},${sy} C${sx},${sy + bend} ${tx},${ty + bend} ${tx},${ty}` : `M${sx},${sy} C${sx + bend},${sy} ${tx + bend},${ty} ${tx},${ty}`;
      if (lr) ly += bend * 0.75;
      else lx += bend * 0.75;
    } else if (lr) {
      const m = (sx + tx) / 2;
      d = `M${sx},${sy} C${m},${sy} ${m},${ty} ${tx},${ty}`;
    } else {
      const m = (sy + ty) / 2;
      d = `M${sx},${sy} C${sx},${m} ${tx},${m} ${tx},${ty}`;
    }
    return [e.label ? { d, label: e.label, lx, ly } : { d, lx, ly }];
  });
  const width = Math.max(PAD * 2, ...placed.map((q) => q.x + q.w + PAD), 1);
  const height = Math.max(PAD * 2, ...placed.map((q) => q.y + q.h + PAD), 1);
  return { nodes: placed, edges, width, height };
}

/** Lines added and removed between two texts (as multisets), the way a Pull Request would count them. */
export function lineDiff(before: string, after: string): { added: number; removed: number } {
  const count = (s: string) => {
    const m = new Map<string, number>();
    s.split('\n')
      .map((l) => l.trimEnd())
      .filter(Boolean)
      .forEach((l) => m.set(l, (m.get(l) ?? 0) + 1));
    return m;
  };
  const a = count(before);
  const b = count(after);
  let added = 0;
  let removed = 0;
  new Set([...a.keys(), ...b.keys()]).forEach((l) => {
    const d = (b.get(l) ?? 0) - (a.get(l) ?? 0);
    if (d > 0) added += d;
    else removed -= d;
  });
  return { added, removed };
}

export const PRESETS: { id: string; label: string; text: string }[] = [
  {
    id: 'medallion',
    label: 'זרימת Medallion',
    text: `flowchart LR
    AMS["Agency Mgmt System"] --> RAW[("Raw landing")]
    PAS["Policy Admin System"] --> RAW
    CE["Commission Engine"] --> RAW
    FIN["Finance System"] --> RAW
    RAW --> BRONZE[("Bronze")]
    BRONZE --> SILVER[("Silver\\ncleaned, SCD2")]
    SILVER --> GOLD[("Gold marts")]
    GOLD --> BI["BI / Databricks SQL"]`,
  },
  {
    id: 'deploy',
    label: 'פריסה מ-GitHub',
    text: `flowchart TB
    GHA["GitHub Actions"] -->|"deploy bundle"| DBX["Databricks workspace"]
    GHA -->|"OIDC, no stored secret"| AZ["Azure"]
    DBX -->|"managed identity"| ADLS[("ADLS Gen2")]
    KV["Key Vault"] -.-> DBX`,
  },
];

export default function DiagramFromText() {
  const mark = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [presetId, setPresetId] = useState(PRESETS[0]?.id ?? 'medallion');
  const preset = PRESETS.find((p) => p.id === presetId) ?? (PRESETS[0] as (typeof PRESETS)[number]);
  const [text, setText] = useState(preset.text);
  const parsed = useMemo(() => parseDiagram(text), [text]);
  const laid = useMemo(() => layoutDiagram(parsed), [parsed]);
  const diff = useMemo(() => lineDiff(preset.text, text), [preset, text]);
  const choose = (id: string) => {
    const next = PRESETS.find((p) => p.id === id);
    if (!next) return;
    setPresetId(id);
    setText(next.text);
  };
  return (
    <div className="grid gap-3.5 rounded-lg border border-bd bg-s1 p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <Button key={p.id} variant={p.id === presetId ? 'primary' : 'secondary'} size="sm" aria-pressed={p.id === presetId} onClick={() => choose(p.id)}>
            {p.label}
          </Button>
        ))}
        <Button variant="quiet" size="sm" onClick={() => setText(preset.text)}>
          איפוס
        </Button>
      </div>
      <label className="grid gap-1.5">
        <span className="font-semibold">הטקסט (עורכים כאן ורואים את התרשים משתנה)</span>
        <textarea
          dir="ltr"
          spellCheck={false}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          className="w-full rounded-md border border-bd bg-s2 p-2.5 font-mono text-sm text-t1"
        />
      </label>
      <div className="overflow-x-auto rounded-md border border-bd bg-s2 p-2" dir="ltr">
        {parsed.nodes.length === 0 ? (
          <p className="p-3 text-sm text-t2" dir="rtl">
            אין צמתים לצייר.
          </p>
        ) : (
          <svg
            role="img"
            aria-label={`תרשים עם ${parsed.nodes.length} צמתים ו-${parsed.edges.length} חיצים`}
            width={laid.width}
            height={laid.height}
            viewBox={`0 0 ${laid.width} ${laid.height}`}
            className="mx-auto max-w-none"
          >
            <defs>
              <marker id={`${mark}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" className="fill-pri" />
              </marker>
            </defs>
            {laid.edges.map((e, i) => (
              <g key={i}>
                <path d={e.d} fill="none" className="stroke-pri" strokeWidth={1.6} markerEnd={`url(#${mark}-arrow)`} />
                {e.label && (
                  <text x={e.lx} y={e.ly - 4} textAnchor="middle" fontSize="11" className="fill-t2">
                    {e.label}
                  </text>
                )}
              </g>
            ))}
            {laid.nodes.map((n) => (
              <g key={n.id}>
                <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={9} className="fill-s1 stroke-bd" strokeWidth={1.2} />
                <text textAnchor="middle" fontSize="13" className="fill-t1">
                  {n.lines.map((l, i) => (
                    <tspan key={i} x={n.x + n.w / 2} y={n.y + 22 + i * 17}>
                      {l}
                    </tspan>
                  ))}
                </text>
              </g>
            ))}
          </svg>
        )}
      </div>
      <ul className="sr-only">
        {parsed.edges.map((e, i) => (
          <li key={i}>
            {e.from} אל {e.to}
            {e.label ? `: ${e.label}` : ''}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2" role="status" aria-live="polite">
        <Chip>
          <bdi dir="ltr">
            +{diff.added} −{diff.removed}
          </bdi>{' '}
          שורות מול המקור: כך נראה השינוי ב-Pull Request
        </Chip>
        <Chip>
          <bdi dir="ltr">{parsed.nodes.length}</bdi> צמתים, <bdi dir="ltr">{parsed.edges.length}</bdi> חיצים
        </Chip>
      </div>
      {parsed.errors.length > 0 && (
        <ul role="alert" className={cn('grid gap-1 rounded-lg bg-bad-s p-3 text-base text-bad-ink')}>
          {parsed.errors.map((e) => (
            <li key={e.line}>
              שורה <bdi dir="ltr">{e.line}</bdi>: {e.text}
            </li>
          ))}
        </ul>
      )}
      {parsed.skipped.length > 0 && (
        <p className="text-sm text-t2">
          שורות שהמצייר הזעיר מדלג עליהן (Mermaid אמיתי מצייר אותן): <bdi dir="ltr">{parsed.skipped.map((s) => s.line).join(', ')}</bdi>
        </p>
      )}
      <p className="text-sm text-t2">המצייר הזה תומך בתת-קבוצה קטנה של flowchart בלבד. זה לא Mermaid: אין בו subgraph, צורות, סגנונות או סוגי תרשימים אחרים.</p>
    </div>
  );
}
