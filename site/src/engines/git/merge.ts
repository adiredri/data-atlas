import { countChanges, diff3Merge } from './diff';
import { GitError, type Files, type Repo } from './model';

/** Result of a three-way merge of whole trees. Conflicted files hold git-style markers in `tree`. */
export interface TreeMerge {
  tree: Files;
  /** path -> kind ("both modified", "both added", "deleted by us", "deleted by them") */
  conflicts: Record<string, string>;
}

export function mergeTrees(base: Files, ours: Files, theirs: Files, labels: { ours: string; theirs: string }): TreeMerge {
  const tree: Files = {};
  const conflicts: Record<string, string> = {};
  const paths = new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]);
  for (const p of [...paths].sort()) {
    const b = base[p];
    const o = ours[p];
    const t = theirs[p];
    if (o === t) {
      if (o !== undefined) tree[p] = o;
    } else if (b === o) {
      if (t !== undefined) tree[p] = t;
    } else if (b === t) {
      if (o !== undefined) tree[p] = o;
    } else if (o === undefined) {
      conflicts[p] = 'deleted by us';
      tree[p] = t as string;
    } else if (t === undefined) {
      conflicts[p] = 'deleted by them';
      tree[p] = o;
    } else {
      const m = diff3Merge(b ?? '', o, t, labels);
      tree[p] = m.text;
      if (m.conflict) conflicts[p] = b === undefined ? 'both added' : 'both modified';
    }
  }
  return { tree, conflicts };
}

/** Write a merge result into the index and working tree of `r`. `ours` is the tree of the current commit. */
export function applyMerge(r: Repo, ours: Files, m: TreeMerge): void {
  for (const p of new Set([...Object.keys(ours), ...Object.keys(m.tree)])) {
    const merged = m.tree[p];
    if (merged === undefined) {
      delete r.index[p];
      delete r.worktree[p];
      continue;
    }
    r.worktree[p] = merged;
    const kind = m.conflicts[p];
    if (!kind) {
      r.index[p] = merged;
    } else {
      r.conflicts[p] = kind;
      if (ours[p] === undefined) delete r.index[p];
      else r.index[p] = ours[p] as string;
    }
  }
}

/** Paths a merge result changes compared with `ours`. */
export function changedPaths(ours: Files, merged: Files): string[] {
  return [...new Set([...Object.keys(ours), ...Object.keys(merged)])].filter((p) => ours[p] !== merged[p]).sort();
}

/** Refuse when a path that is about to change has uncommitted work in it. */
export function assertNoLocalChanges(r: Repo, current: Files, paths: string[], verb: 'merge' | 'checkout' | 'cherry-pick' | 'revert' | 'rebase', target: Files): void {
  const dirty: string[] = [];
  const untracked: string[] = [];
  for (const p of paths) {
    const tracked = current[p] !== undefined || r.index[p] !== undefined;
    if (!tracked) {
      if (r.worktree[p] !== undefined && r.worktree[p] !== target[p]) untracked.push(p);
      continue;
    }
    if ((r.index[p] !== current[p] || r.worktree[p] !== current[p]) && !(r.index[p] === target[p] && r.worktree[p] === target[p])) dirty.push(p);
  }
  if (untracked.length) {
    throw new GitError(
      `error: The following untracked working tree files would be overwritten by ${verb}:\n${untracked.map((p) => `\t${p}`).join('\n')}\nPlease move or remove them before you ${verb === 'checkout' ? 'switch branches' : verb}.\nAborting`,
    );
  }
  if (dirty.length) {
    throw new GitError(
      `error: Your local changes to the following files would be overwritten by ${verb}:\n${dirty.map((p) => `\t${p}`).join('\n')}\n${
        verb === 'checkout' ? 'Please commit your changes or stash them before you switch branches.' : `Please commit your changes or stash them before you ${verb}.`
      }\nAborting`,
    );
  }
}

/** Make index and working tree match `target`, keeping local work in files that do not differ. Throws when work would be lost. */
export function switchTree(r: Repo, current: Files, target: Files, verb: 'checkout' | 'merge' | 'rebase' = 'checkout'): void {
  const paths = [...new Set([...Object.keys(current), ...Object.keys(target)])].filter((p) => current[p] !== target[p]);
  assertNoLocalChanges(r, current, paths, verb, target);
  for (const p of paths) {
    const t = target[p];
    if (t === undefined) {
      delete r.index[p];
      delete r.worktree[p];
    } else {
      r.index[p] = t;
      r.worktree[p] = t;
    }
  }
}

/** git reset --hard: index and working tree become `target`; untracked files stay. */
export function hardResetTo(r: Repo, target: Files): void {
  for (const p of Object.keys(r.index)) if (target[p] === undefined) {
    delete r.index[p];
    delete r.worktree[p];
  }
  for (const [p, v] of Object.entries(target)) {
    r.index[p] = v;
    r.worktree[p] = v;
  }
  r.conflicts = {};
}

// ---------------------------------------------------------------------------------------------------------------
// diffstat

export function formatStat(a: Files, b: Files): string {
  const paths = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]).sort();
  if (!paths.length) return '';
  const rows = paths.map((p) => ({ p, ...countChanges(a[p] ?? '', b[p] ?? '') }));
  const w = Math.max(...rows.map((x) => x.p.length));
  const nw = Math.max(...rows.map((x) => String(x.add + x.del).length));
  const lines = rows.map((x) => ` ${x.p.padEnd(w)} | ${String(x.add + x.del).padStart(nw)} ${'+'.repeat(Math.min(x.add, 30))}${'-'.repeat(Math.min(x.del, 30))}`);
  const add = rows.reduce((n, x) => n + x.add, 0);
  const del = rows.reduce((n, x) => n + x.del, 0);
  const parts = [`${rows.length} file${rows.length === 1 ? '' : 's'} changed`];
  if (add) parts.push(`${add} insertion${add === 1 ? '' : 's'}(+)`);
  if (del) parts.push(`${del} deletion${del === 1 ? '' : 's'}(-)`);
  if (!add && !del) parts.push('0 insertions(+)');
  lines.push(` ${parts.join(', ')}`);
  for (const p of paths) {
    if (a[p] === undefined) lines.push(` create mode 100644 ${p}`);
    else if (b[p] === undefined) lines.push(` delete mode 100644 ${p}`);
  }
  return lines.join('\n');
}

