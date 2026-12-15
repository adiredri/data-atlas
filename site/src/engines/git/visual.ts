import { assignLanes, type GraphEdge, type GraphModel, type GraphNode } from './graph';
import { currentBranch, headId, short, subject, topoLog, type Repo } from './model';

/** The commit graph as plain data for the SVG widget: one row per commit (newest first), one column per lane. */
export function visualGraph(r: Repo, limit = 40): GraphModel {
  const tips = new Set<string>();
  for (const id of Object.values(r.branches)) tips.add(id);
  for (const id of Object.values(r.remoteRefs)) tips.add(id);
  for (const t of Object.values(r.tags)) tips.add(t.target);
  const head = headId(r);
  if (head) tips.add(head);
  const ids = topoLog(r, [...tips]).slice(0, limit);
  const steps = assignLanes(r, ids);
  const shown = new Set(ids);
  const refsOf = new Map<string, string[]>();
  const add = (id: string, label: string) => {
    const l = refsOf.get(id) ?? [];
    l.push(label);
    refsOf.set(id, l);
  };
  const cur = currentBranch(r);
  for (const [n, id] of Object.entries(r.branches).sort()) add(id, n);
  for (const [n, id] of Object.entries(r.remoteRefs).sort()) add(id, n);
  for (const [n, t] of Object.entries(r.tags).sort()) add(t.target, `tag: ${n}`);
  const nodes: GraphNode[] = ids.map((id, row) => {
    const cm = r.commits[id]!;
    return {
      id,
      short: short(id),
      subject: subject(cm),
      row,
      col: steps[row]?.col ?? 0,
      parents: cm.parents.filter((p) => shown.has(p)),
      refs: refsOf.get(id) ?? [],
      isHead: id === head,
      merge: cm.parents.length > 1,
    };
  });
  const edges: GraphEdge[] = [];
  for (const n of nodes) n.parents.forEach((p, i) => edges.push({ from: n.id, to: p, second: i > 0 }));
  const cols = Math.max(1, ...steps.map((s) => Math.max(s.col + 1, s.mid.length)));
  void cur;
  return { nodes, edges, cols };
}
