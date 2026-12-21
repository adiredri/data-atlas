import { mergeTrees, applyMerge, assertNoLocalChanges, changedPaths, formatStat, hardResetTo, switchTree } from './merge';
import {
  GitError,
  ancestorsOf,
  commitOf,
  computeStatus,
  currentBranch,
  hasTrackedChanges,
  headId,
  isAncestor,
  mergeBases,
  mkCommit,
  moveHead,
  parseRev,
  pushReflog,
  setBranch,
  short,
  subject,
  topoLog,
  treeOf,
  type Commit,
  type Ctx,
  type Files,
  type PickItem,
  type Repo,
} from './model';

/** The high-level history operations: merge, cherry-pick, revert, rebase, reset. Each returns the text git would print. */

const eq = (a: Files, b: Files) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

export function needHead(r: Repo): string {
  const h = headId(r);
  if (!h) throw new GitError(`fatal: your current branch '${currentBranch(r) ?? 'main'}' does not have any commits yet`);
  return h;
}

function conflictLines(p: string, kind: string, label: string): string {
  switch (kind) {
    case 'both added':
      return `Auto-merging ${p}\nCONFLICT (add/add): Merge conflict in ${p}`;
    case 'deleted by us':
      return `CONFLICT (modify/delete): ${p} deleted in HEAD and modified in ${label}.  Version ${label} of ${p} left in tree.`;
    case 'deleted by them':
      return `CONFLICT (modify/delete): ${p} deleted in ${label} and modified in HEAD.  Version HEAD of ${p} left in tree.`;
    default:
      return `Auto-merging ${p}\nCONFLICT (content): Merge conflict in ${p}`;
  }
}

export function ahead(r: Repo, a: string, b: string): number {
  const inB = ancestorsOf(r, [b]);
  return topoLog(r, [a], inB).length;
}

export function guardNoOp(r: Repo, what: string): void {
  if (!r.op) return;
  if (r.op.kind === 'merge') throw new GitError(`fatal: You have not concluded your merge (MERGE_HEAD exists).\nPlease, commit your changes before you merge.`);
  const name = r.op.kind === 'rebase' ? 'rebase' : r.op.kind === 'pick' ? (r.op.revert ? 'revert' : 'cherry-pick') : 'bisect';
  throw new GitError(`error: ${what} is not possible: a ${name} is in progress.\nhint: finish it first (git ${name} --continue / --abort).`);
}

// ---------------------------------------------------------------------------------------------------------------
// merge

export interface MergeOpts {
  noFf?: boolean;
  ffOnly?: boolean;
  squash?: boolean;
  message?: string;
  /** text after "Merge branch '...'" e.g. "of https://..." used by pull */
  of?: string;
}

function mergeMessage(c: Ctx, spec: string, id: string, o: MergeOpts): string {
  if (o.message) return o.message;
  const r = c.r;
  const cur = currentBranch(r);
  const into = cur && cur !== 'main' && cur !== 'master' ? ` into ${cur}` : '';
  if (r.branches[spec]) return `Merge branch '${spec}'${o.of ? ` of ${o.of}` : ''}${into}`;
  if (r.remoteRefs[spec]) return `Merge remote-tracking branch '${spec}'${into}`;
  if (r.tags[spec]) return `Merge tag '${spec}'${into}`;
  return `Merge commit '${spec === id ? short(id) : spec}'${into}`;
}

export function mergeInto(c: Ctx, spec: string, id: string, o: MergeOpts = {}): string {
  const r = c.r;
  guardNoOp(r, 'merge');
  if (Object.keys(r.conflicts).length) throw new GitError('error: Merging is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use \'git add/rm <file>\'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.');
  const head = needHead(r);
  const label = spec;
  if (isAncestor(r, id, head)) return 'Already up to date.';
  const ours = treeOf(r, head);
  const theirs = treeOf(r, id);
  const canFf = isAncestor(r, head, id);
  if (canFf && !o.noFf && !o.squash) {
    switchTree(r, ours, theirs, 'merge');
    r.origHead = head;
    moveHead(r, id, `merge ${label}: Fast-forward`);
    return `Updating ${short(head)}..${short(id)}\nFast-forward\n${formatStat(ours, theirs)}`.trimEnd();
  }
  if (o.ffOnly) throw new GitError('fatal: Not possible to fast-forward, aborting.');
  const bases = mergeBases(r, head, id);
  if (!bases.length) throw new GitError('fatal: refusing to merge unrelated histories');
  const baseTree = treeOf(r, bases[0] ?? null);
  const merged = mergeTrees(baseTree, ours, theirs, { ours: 'HEAD', theirs: label });
  assertNoLocalChanges(r, ours, changedPaths(ours, merged.tree), 'merge', merged.tree);
  applyMerge(r, ours, merged);
  r.origHead = head;
  const conflictPaths = Object.keys(merged.conflicts);
  if (o.squash) {
    if (conflictPaths.length) {
      return `${conflictPaths.map((p) => conflictLines(p, merged.conflicts[p] as string, label)).join('\n')}\nSquash commit -- not updating HEAD\nAutomatic merge failed; fix conflicts and then commit the result.`;
    }
    return `Updating ${short(head)}..${short(id)}\nSquash commit -- not updating HEAD\n${formatStat(ours, merged.tree)}`.trimEnd();
  }
  const message = mergeMessage(c, spec, id, o);
  if (conflictPaths.length) {
    r.op = { kind: 'merge', other: id, label, message };
    return `${conflictPaths.map((p) => conflictLines(p, merged.conflicts[p] as string, label)).join('\n')}\nAutomatic merge failed; fix conflicts and then commit the result.`;
  }
  const commit = mkCommit(c, { parents: [head, id], tree: merged.tree, message });
  moveHead(r, commit.id, `merge ${label}: Merge made by the 'ort' strategy.`);
  return `Merge made by the 'ort' strategy.\n${formatStat(ours, merged.tree)}`.trimEnd();
}

export function abortMerge(r: Repo): string {
  if (r.op?.kind !== 'merge') throw new GitError('fatal: There is no merge to abort (MERGE_HEAD missing).');
  hardResetTo(r, treeOf(r, headId(r)));
  r.op = null;
  return '';
}

// ---------------------------------------------------------------------------------------------------------------
// commit from the index (used by `git commit`, --continue)

export function unmergedError(): GitError {
  return new GitError("error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.");
}

export function commitStat(c: Ctx, id: string, before: Files, rootCommit = false): string {
  const r = c.r;
  const cm = commitOf(r, id);
  const branch = currentBranch(r);
  const head = `[${branch ?? 'detached HEAD'}${rootCommit ? ' (root-commit)' : ''} ${short(id)}] ${subject(cm)}`;
  const st = formatStat(before, cm.tree);
  return st ? `${head}\n${st}` : head;
}

// ---------------------------------------------------------------------------------------------------------------
// cherry-pick and revert

function pickMessage(c: Commit, revert: boolean): string {
  return revert ? `Revert "${subject(c)}"\n\nThis reverts commit ${c.id}.` : c.message;
}

/** Applies one commit onto HEAD. Returns the printed text; sets r.op when it stops on a conflict. */
function applyOne(c: Ctx, id: string, revert: boolean, mainline: number, queue: string[], noCommit: boolean, carry = false): { out: string; stopped: boolean } {
  const r = c.r;
  const cm = commitOf(r, id);
  if (cm.parents.length > 1 && !mainline) throw new GitError(`error: commit ${id} is a merge but no -m option was given.\nfatal: ${revert ? 'revert' : 'cherry-pick'} failed`);
  const parent = cm.parents[(mainline || 1) - 1] ?? null;
  const parentTree = treeOf(r, parent);
  const head = needHead(r);
  // after a `-n` pick or revert of the same command, the changes made so far are in the index and count as "ours"
  const ours = carry ? { ...r.index } : treeOf(r, head);
  const base = revert ? cm.tree : parentTree;
  const theirs = revert ? parentTree : cm.tree;
  const label = revert ? `parent of ${short(id)} (${subject(cm)})` : `${short(id)} (${subject(cm)})`;
  const merged = mergeTrees(base, ours, theirs, { ours: 'HEAD', theirs: label });
  if (!carry) assertNoLocalChanges(r, ours, changedPaths(ours, merged.tree), revert ? 'revert' : 'cherry-pick', merged.tree);
  applyMerge(r, ours, merged);
  const message = pickMessage(cm, revert);
  const conflictPaths = Object.keys(merged.conflicts);
  if (conflictPaths.length) {
    r.op = { kind: 'pick', id, revert, message, author: cm.author, email: cm.email, queue, mainline };
    const verb = revert ? 'revert' : 'cherry-pick';
    return {
      out: `${conflictPaths.map((p) => conflictLines(p, merged.conflicts[p] as string, label)).join('\n')}\nerror: could not ${revert ? 'revert' : 'apply'} ${short(id)}... ${subject(cm)}\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git ${verb} --continue".\nhint: You can instead skip this commit with "git ${verb} --skip".\nhint: To abort and get back to the state before "git ${verb}",\nhint: run "git ${verb} --abort".`,
      stopped: true,
    };
  }
  if (noCommit) return { out: '', stopped: false };
  if (eq(merged.tree, ours)) {
    r.op = { kind: 'pick', id, revert, message, author: cm.author, email: cm.email, queue, mainline };
    const verb = revert ? 'revert' : 'cherry-pick';
    throw new GitError(
      `On branch ${currentBranch(r) ?? '(detached)'}\nYou are currently ${revert ? 'reverting' : 'cherry-picking'} commit ${short(id)}.\n\nnothing to commit, working tree clean\nThe previous ${verb} is now empty, possibly due to conflict resolution.\nIf you wish to commit it anyway, use:\n\n    git commit --allow-empty\n\nOtherwise, please use 'git ${verb} --skip'`,
    );
  }
  const nc = mkCommit(c, { parents: [head], tree: merged.tree, message, author: revert ? undefined : cm.author, email: revert ? undefined : cm.email });
  moveHead(r, nc.id, revert ? `revert: Revert "${subject(cm)}"` : `cherry-pick: ${subject(cm)}`);
  return { out: commitStat(c, nc.id, ours), stopped: false };
}

export function pickMany(c: Ctx, ids: string[], o: { revert: boolean; mainline: number; noCommit: boolean }): string {
  const r = c.r;
  guardNoOp(r, o.revert ? 'revert' : 'cherry-pick');
  if (Object.keys(r.conflicts).length) throw new GitError('error: your local changes would be overwritten by the operation.\nhint: commit your changes or stash them to proceed.');
  needHead(r);
  r.origHead = headId(r);
  return runQueue(c, ids, o);
}

function runQueue(c: Ctx, ids: string[], o: { revert: boolean; mainline: number; noCommit: boolean }): string {
  const out: string[] = [];
  for (let i = 0; i < ids.length; i++) {
    const res = applyOne(c, ids[i] as string, o.revert, o.mainline, ids.slice(i + 1), o.noCommit, o.noCommit && i > 0);
    if (res.out) out.push(res.out);
    if (res.stopped) break;
  }
  return out.join('\n');
}

export function continuePick(c: Ctx): string {
  const r = c.r;
  const op = r.op;
  if (op?.kind !== 'pick') throw new GitError(`error: no cherry-pick or revert in progress`);
  if (Object.keys(r.conflicts).length) throw unmergedError();
  const head = needHead(r);
  const ours = treeOf(r, head);
  const out: string[] = [];
  if (!eq(r.index, ours)) {
    const nc = mkCommit(c, { parents: [head], tree: { ...r.index }, message: op.message, author: op.revert ? undefined : op.author, email: op.revert ? undefined : op.email });
    moveHead(r, nc.id, op.revert ? `revert: ${subject(commitOf(r, op.id))}` : `cherry-pick: ${subject(commitOf(r, op.id))}`);
    out.push(commitStat(c, nc.id, ours));
  }
  const queue = op.queue;
  r.op = null;
  if (queue.length) out.push(runQueue(c, queue, { revert: op.revert, mainline: op.mainline, noCommit: false }));
  return out.join('\n');
}

export function skipPick(c: Ctx): string {
  const r = c.r;
  const op = r.op;
  if (op?.kind !== 'pick') throw new GitError('error: no cherry-pick or revert in progress');
  hardResetTo(r, treeOf(r, headId(r)));
  r.op = null;
  return op.queue.length ? runQueue(c, op.queue, { revert: op.revert, mainline: op.mainline, noCommit: false }) : '';
}

export function abortPick(c: Ctx): string {
  const r = c.r;
  if (r.op?.kind !== 'pick') throw new GitError('error: no cherry-pick or revert in progress');
  const orig = r.origHead ?? headId(r);
  r.op = null;
  if (orig && orig !== headId(r)) moveHead(r, orig, 'cherry-pick: abort');
  hardResetTo(r, treeOf(r, headId(r)));
  return '';
}

// ---------------------------------------------------------------------------------------------------------------
// rebase

const patchKey = (r: Repo, cm: Commit) => {
  const before = treeOf(r, cm.parents[0] ?? null);
  const paths = [...new Set([...Object.keys(before), ...Object.keys(cm.tree)])].filter((p) => before[p] !== cm.tree[p]).sort();
  return JSON.stringify(paths.map((p) => [p, before[p] ?? null, cm.tree[p] ?? null]));
};

export interface RebaseOpts {
  onto?: string;
  interactive?: boolean;
  autosquash?: boolean;
  branch?: string;
}

function autosquashOrder(r: Repo, ids: string[]): PickItem[] {
  const items: PickItem[] = ids.map((id) => ({ id, action: 'pick' }));
  const out: PickItem[] = [];
  const placed = new Set<string>();
  for (const it of items) {
    if (placed.has(it.id)) continue;
    const subj = subject(commitOf(r, it.id));
    if (/^(fixup|squash)! /.test(subj)) {
      const target = subj.replace(/^(fixup|squash)! /, '');
      const idx = out.findIndex((x) => {
        const s = subject(commitOf(r, x.id));
        return x.action === 'pick' && (s === target || s.startsWith(target) || x.id.startsWith(target));
      });
      if (idx !== -1) {
        let at = idx + 1;
        while (out[at] && out[at]?.action !== 'pick') at++;
        out.splice(at, 0, { id: it.id, action: subj.startsWith('fixup!') ? 'fixup' : 'squash' });
        placed.add(it.id);
        continue;
      }
    }
    out.push(it);
    placed.add(it.id);
  }
  return out;
}

export function startRebase(c: Ctx, upstreamId: string, upstreamName: string, o: RebaseOpts = {}): string {
  const r = c.r;
  guardNoOp(r, 'rebase');
  const head = needHead(r);
  const branch = currentBranch(r);
  if (o.interactive && !o.autosquash) {
    throw new GitError(
      "hint: the simulator has no text editor, so `git rebase -i` cannot open a todo list.\nhint: Try one of these instead:\nhint:   git commit --fixup <commit>  then  git rebase -i --autosquash <base>\nhint:   git reset --soft <base>  then  git commit -m \"...\"   (squash everything after <base>)\nfatal: no editor available",
    );
  }
  if (hasTrackedChanges(r)) {
    const s = computeStatus(r);
    throw new GitError(Object.keys(s.unstaged).length ? 'error: cannot rebase: You have unstaged changes.\nerror: Please commit or stash them.' : 'error: cannot rebase: Your index contains uncommitted changes.\nerror: Please commit or stash them.');
  }
  const ontoId = o.onto ? parseRev(r, o.onto) : upstreamId;
  const upSet = ancestorsOf(r, [upstreamId]);
  let ids = topoLog(r, [head], upSet)
    .reverse()
    .filter((id) => (commitOf(r, id).parents.length ?? 0) < 2);
  // commits that are already on the new base (same change) are dropped, like git's patch-id check
  const upstreamOnly = [...ancestorsOf(r, [ontoId])].filter((id) => !ancestorsOf(r, [head]).has(id));
  const seen = new Set(upstreamOnly.map((id) => patchKey(r, commitOf(r, id))));
  ids = ids.filter((id) => !seen.has(patchKey(r, commitOf(r, id))));
  const todo: PickItem[] = o.autosquash ? autosquashOrder(r, ids) : ids.map((id) => ({ id, action: 'pick' }));
  const name = branch ?? 'HEAD';
  if (!todo.length) {
    if (ontoId !== head && isAncestor(r, head, ontoId)) {
      switchTree(r, treeOf(r, head), treeOf(r, ontoId), 'rebase');
      r.origHead = head;
      moveHead(r, ontoId, `rebase (finish): refs/heads/${name} onto ${ontoId}`);
      return `Successfully rebased and updated refs/heads/${name}.`;
    }
    return `Current branch ${name} is up to date.`;
  }
  if (!o.autosquash && isAncestor(r, ontoId, head) && todo.length === topoLog(r, [head], ancestorsOf(r, [ontoId])).length) {
    return `Current branch ${name} is up to date.`;
  }
  r.origHead = head;
  switchTree(r, treeOf(r, head), treeOf(r, ontoId), 'rebase');
  r.head = { detached: ontoId };
  pushReflog(r, 'HEAD', ontoId, `rebase (start): checkout ${o.onto ?? upstreamName}`);
  r.op = { kind: 'rebase', branch, origHead: head, onto: ontoId, todo, current: null };
  return runRebase(c);
}

function rebasePick(c: Ctx, item: PickItem): { stopped: boolean; out: string } {
  const r = c.r;
  const cm = commitOf(r, item.id);
  const head = needHead(r);
  const ours = treeOf(r, head);
  const parentTree = treeOf(r, cm.parents[0] ?? null);
  const merged = mergeTrees(parentTree, ours, cm.tree, { ours: 'HEAD', theirs: `${short(cm.id)} (${subject(cm)})` });
  applyMerge(r, ours, merged);
  const conflictPaths = Object.keys(merged.conflicts);
  if (conflictPaths.length) {
    return {
      stopped: true,
      out: `${conflictPaths.map((p) => conflictLines(p, merged.conflicts[p] as string, `${short(cm.id)} (${subject(cm)})`)).join('\n')}\nerror: could not apply ${short(cm.id)}... ${subject(cm)}\nhint: Resolve all conflicts manually, mark them as resolved with\nhint: "git add/rm <conflicted_files>", then run "git rebase --continue".\nhint: You can instead skip this commit: run "git rebase --skip".\nhint: To abort and get back to the state before "git rebase", run "git rebase --abort".\nCould not apply ${short(cm.id)}... ${subject(cm)}`,
    };
  }
  finishPick(c, item, cm, merged.tree);
  return { stopped: false, out: '' };
}

function finishPick(c: Ctx, item: PickItem, cm: Commit, tree: Files): void {
  const r = c.r;
  const head = needHead(r);
  if (item.action === 'pick') {
    const nc = mkCommit(c, { parents: [head], tree, message: cm.message, author: cm.author, email: cm.email });
    moveHead(r, nc.id, `rebase (pick): ${subject(cm)}`);
  } else {
    const prev = commitOf(r, head);
    const message = item.action === 'fixup' ? prev.message : `${prev.message}\n\n${cm.message.replace(/^(fixup|squash)! /, '')}`;
    const nc = mkCommit(c, { parents: prev.parents, tree, message, author: prev.author, email: prev.email });
    moveHead(r, nc.id, `rebase (${item.action}): ${subject(prev)}`);
  }
}

function runRebase(c: Ctx): string {
  const r = c.r;
  const op = r.op;
  if (op?.kind !== 'rebase') throw new GitError('fatal: No rebase in progress?');
  const out: string[] = [];
  while (op.todo.length) {
    const item = op.todo.shift() as PickItem;
    op.current = item;
    const res = rebasePick(c, item);
    if (res.out) out.push(res.out);
    if (res.stopped) return out.join('\n');
    op.current = null;
  }
  const finalId = needHead(r);
  const branch = op.branch;
  if (branch) {
    setBranch(r, branch, finalId, `rebase (finish): refs/heads/${branch} onto ${op.onto}`);
    r.head = { branch };
    pushReflog(r, 'HEAD', finalId, `rebase (finish): returning to refs/heads/${branch}`);
  }
  r.op = null;
  out.push(`Successfully rebased and updated refs/heads/${branch ?? 'HEAD'}.`);
  return out.join('\n');
}

export function continueRebase(c: Ctx): string {
  const r = c.r;
  const op = r.op;
  if (op?.kind !== 'rebase') throw new GitError('fatal: No rebase in progress?');
  if (Object.keys(r.conflicts).length) throw new GitError(`${Object.keys(r.conflicts)[0]}: needs merge\nYou must edit all merge conflicts and then\nmark them as resolved using git add`);
  if (op.current) {
    const cm = commitOf(r, op.current.id);
    const head = needHead(r);
    if (eq(r.index, treeOf(r, head))) {
      throw new GitError("No changes - did you forget to use 'git add'?\nIf there is nothing left to stage, chances are that something else\nalready introduced the same changes; you might want to skip this patch.");
    }
    finishPick(c, op.current, cm, { ...r.index });
    op.current = null;
  }
  return runRebase(c);
}

export function skipRebase(c: Ctx): string {
  const r = c.r;
  const op = r.op;
  if (op?.kind !== 'rebase') throw new GitError('fatal: No rebase in progress?');
  hardResetTo(r, treeOf(r, headId(r)));
  op.current = null;
  return runRebase(c);
}

export function abortRebase(c: Ctx): string {
  const r = c.r;
  const op = r.op;
  if (op?.kind !== 'rebase') throw new GitError('fatal: No rebase in progress?');
  r.op = null;
  if (op.branch) {
    r.head = { branch: op.branch };
    pushReflog(r, 'HEAD', op.origHead, `rebase (abort): returning to refs/heads/${op.branch}`);
  } else r.head = { detached: op.origHead };
  hardResetTo(r, treeOf(r, op.origHead));
  r.conflicts = {};
  return '';
}

// ---------------------------------------------------------------------------------------------------------------
// reset

export function resetTo(c: Ctx, spec: string, mode: 'soft' | 'mixed' | 'hard'): string {
  const r = c.r;
  const id = parseRev(r, spec);
  const before = headId(r);
  const beforeIndex = { ...r.index };
  if (before) r.origHead = before;
  moveHead(r, id, `reset: moving to ${spec}`);
  const tree = treeOf(r, id);
  if (mode === 'hard') {
    hardResetTo(r, tree);
    r.op = r.op?.kind === 'bisect' ? r.op : null;
    return `HEAD is now at ${short(id)} ${subject(commitOf(r, id))}`;
  }
  if (mode === 'mixed') {
    r.index = { ...tree };
    r.conflicts = {};
    if (r.op?.kind === 'merge') r.op = null;
    void beforeIndex;
    const lines = [...new Set([...Object.keys(r.index), ...Object.keys(r.worktree)])]
      .sort()
      .filter((p) => r.index[p] !== undefined && r.worktree[p] !== r.index[p])
      .map((p) => `${r.worktree[p] === undefined ? 'D' : 'M'}\t${p}`);
    return lines.length ? `Unstaged changes after reset:\n${lines.join('\n')}` : '';
  }
  return '';
}
