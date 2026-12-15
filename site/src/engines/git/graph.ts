import { type Repo } from './model';

/**
 * Lane assignment for commit graphs. One stepping function feeds both the ASCII `git log --graph` output and the
 * SVG layout of the commit-graph widget, so the two always agree.
 */

export interface LaneStep {
  id: string;
  col: number;
  /** lanes while the commit row is printed (a commit at `col`, other lanes still open) */
  row: Array<string | null>;
  /** lanes after the parents are placed, before duplicate lanes collapse */
  mid: Array<string | null>;
  /** lanes after collapsing duplicates */
  after: Array<string | null>;
  /** columns (in `mid`) of parent lanes that were opened by this commit (a merge opens more than one) */
  opened: number[];
  /** columns (in `mid`) of lanes that merged into an earlier lane */
  collapsed: number[];
  /** column in `after` where each parent can be found */
  parentCols: number[];
}

export function assignLanes(r: Repo, ids: string[]): LaneStep[] {
  const steps: LaneStep[] = [];
  let lanes: Array<string | null> = [];
  for (const id of ids) {
    let col = lanes.indexOf(id);
    if (col === -1) {
      col = lanes.indexOf(null);
      if (col === -1) {
        lanes.push(id);
        col = lanes.length - 1;
      } else lanes[col] = id;
    }
    const row = lanes.slice();
    const parents = (r.commits[id]?.parents ?? []).filter((p) => Boolean(r.commits[p]));
    const mid = lanes.slice();
    const opened: number[] = [];
    mid[col] = parents[0] ?? null;
    let insertAt = col + 1;
    for (const p of parents.slice(1)) {
      if (mid.includes(p)) continue;
      mid.splice(insertAt, 0, p);
      opened.push(insertAt);
      insertAt++;
    }
    // collapse duplicate lanes (two children waiting for the same parent)
    const after = mid.slice();
    const collapsed: number[] = [];
    for (let j = after.length - 1; j > 0; j--) {
      const v = after[j];
      if (v !== null && v !== undefined && after.indexOf(v) < j) {
        collapsed.push(j);
        after.splice(j, 1);
      }
    }
    while (after.length && after[after.length - 1] === null) after.pop();
    const parentCols = parents.map((p) => after.indexOf(p));
    steps.push({ id, col, row, mid, after, opened, collapsed: collapsed.reverse(), parentCols });
    lanes = after;
  }
  return steps;
}

/** ASCII graph prefixes for each commit: the lines of `text(id)` are printed after the drawing. */
export function renderGraph(r: Repo, ids: string[], text: (id: string) => string[]): string[] {
  const out: string[] = [];
  const steps = assignLanes(r, ids);
  for (let si = 0; si < steps.length; si++) {
    const st = steps[si] as LaneStep;
    const width = Math.max(st.row.length, st.mid.length, st.col + 1);
    const cells: string[] = [];
    for (let k = 0; k < width; k++) cells.push(k === st.col ? '*' : st.row[k] != null ? '|' : ' ');
    const body = text(st.id);
    const merge = st.opened.length > 0 || (r.commits[st.id]?.parents.length ?? 0) > 1;
    const rowPrefix = cells.join(' ') + (merge && width <= st.mid.length ? ' '.repeat(2 * (st.mid.length - width)) : '');
    out.push(`${rowPrefix} ${body[0] ?? ''}`.trimEnd());
    const contCells = Array.from({ length: Math.max(st.mid.length, 1) }, (_, k) => (st.mid[k] != null || k === st.col ? '|' : ' '));
    const cont = contCells.join(' ');
    for (const extra of body.slice(1)) out.push(`${cont} ${extra}`.trimEnd());
    if (st.opened.length) {
      const first = st.opened[0] as number;
      const chars: string[] = Array.from({ length: st.mid.length * 2 }, () => ' ');
      for (let k = 0; k < st.mid.length; k++) {
        if (k < first) chars[2 * k] = st.mid[k] != null || k === st.col ? '|' : ' ';
        else chars[2 * k - 1] = st.mid[k] != null ? '\\' : ' ';
      }
      out.push(chars.join('').trimEnd());
    }
    for (const j of st.collapsed) {
      const chars: string[] = Array.from({ length: st.mid.length * 2 }, () => ' ');
      for (let k = 0; k < st.mid.length; k++) {
        if (k < j) chars[2 * k] = st.mid[k] != null ? '|' : ' ';
        else chars[2 * k - 1] = st.mid[k] != null ? '/' : ' ';
      }
      out.push(chars.join('').trimEnd());
    }
    const next = steps[si + 1];
    if (body.length > 1 && next) out.push(st.after.map((v) => (v != null ? '|' : ' ')).join(' ').trimEnd());
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Visual model for the SVG widget

export interface GraphNode {
  id: string;
  short: string;
  subject: string;
  row: number;
  col: number;
  parents: string[];
  refs: string[];
  isHead: boolean;
  merge: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  /** true for the second and later parents of a merge */
  second: boolean;
}

export interface GraphModel {
  nodes: GraphNode[];
  edges: GraphEdge[];
  cols: number;
}
