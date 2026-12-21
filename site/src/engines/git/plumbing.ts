import { has, normPath, opt, parseArgs } from './args';
import {
  GitError,
  blobId,
  commitOf,
  currentBranch,
  headId,
  mkCommit,
  moveHead,
  parseRev,
  setBranch,
  topoLog,
  treeOf,
  tryParseRev,
  ancestorsOf,
  type Ctx,
  type Files,
  type Repo,
} from './model';
import { sha1 } from './sha1';

/**
 * Plumbing: the low-level commands of m56 lesson 1 (`cat-file`, `ls-tree`, `hash-object`, `write-tree`, `commit-tree`,
 * `update-ref`, `symbolic-ref`, `rev-list`) and the housekeeping of lesson 6 (`fsck`, `gc`, `reflog expire`).
 *
 * The data model keeps a commit's tree as a flat path -> content map, so nested tree objects are *derived* here: a tree id is
 * the hash of its entries, and blob ids are the real Git formula (`sha1("blob <size>\0<content>")`, ASCII only). Tree and
 * commit ids are simulator ids, not the ones a real Git would print for the same content.
 */

type Handler = (c: Ctx, args: string[]) => string;

const fatal = (m: string) => new GitError(`fatal: ${m}`);

interface TreeEntry {
  mode: string;
  type: 'blob' | 'tree';
  id: string;
  name: string;
}

interface Built {
  root: string;
  trees: Record<string, TreeEntry[]>;
  /** subtree id -> the flat files below it, to walk back down */
  files: Record<string, Files>;
}

function buildTrees(files: Files): Built {
  const trees: Record<string, TreeEntry[]> = {};
  const byId: Record<string, Files> = {};
  const walk = (fs: Files): string => {
    const direct: Record<string, string> = {};
    const dirs: Record<string, Files> = {};
    for (const [path, content] of Object.entries(fs)) {
      const i = path.indexOf('/');
      if (i === -1) direct[path] = content;
      else (dirs[path.slice(0, i)] ??= {})[path.slice(i + 1)] = content;
    }
    const entries: TreeEntry[] = [
      ...Object.entries(direct).map(([name, content]): TreeEntry => ({ mode: '100644', type: 'blob', id: blobId(content), name })),
      ...Object.entries(dirs).map(([name, sub]): TreeEntry => ({ mode: '040000', type: 'tree', id: walk(sub), name })),
    ].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const body = entries.map((e) => `${e.mode} ${e.name}\0${e.id}`).join('');
    const id = sha1(`tree ${body.length}\0${body}`);
    trees[id] = entries;
    byId[id] = fs;
    return id;
  };
  const root = walk(files);
  return { root, trees, files: byId };
}

type Obj = { type: 'commit' | 'tree' | 'blob'; id: string; text: string; files?: Files };

function commitText(r: Repo, id: string): string {
  const cm = commitOf(r, id);
  const tree = buildTrees(cm.tree).root;
  return [
    `tree ${tree}`,
    ...cm.parents.map((p) => `parent ${p}`),
    `author ${cm.author} <${cm.email}> ${cm.time} +0000`,
    `committer ${cm.author} <${cm.email}> ${cm.time} +0000`,
    '',
    cm.message,
  ].join('\n');
}

function treeText(entries: TreeEntry[]): string {
  return entries.map((e) => `${e.mode} ${e.type} ${e.id}\t${e.name}`).join('\n');
}

/** Every tree and blob the repository knows about, for lookup by id. */
function allObjects(r: Repo): Map<string, Obj> {
  const out = new Map<string, Obj>();
  const addFiles = (files: Files) => {
    const b = buildTrees(files);
    for (const [id, entries] of Object.entries(b.trees)) out.set(id, { type: 'tree', id, text: treeText(entries), files: b.files[id] as Files });
    for (const content of Object.values(files)) {
      const id = blobId(content);
      if (!out.has(id)) out.set(id, { type: 'blob', id, text: content });
    }
  };
  for (const cm of Object.values(r.commits)) addFiles(cm.tree);
  addFiles(r.index);
  for (const t of Object.values(r.written?.trees ?? {})) addFiles(t);
  for (const [id, content] of Object.entries(r.written?.blobs ?? {})) out.set(id, { type: 'blob', id, text: content });
  return out;
}

function lookup(r: Repo, spec: string): Obj {
  const tree = /^(.*)\^\{tree\}$/.exec(spec);
  if (tree) {
    const id = parseRev(r, tree[1] as string);
    const b = buildTrees(treeOf(r, id));
    return { type: 'tree', id: b.root, text: treeText(b.trees[b.root] as TreeEntry[]), files: treeOf(r, id) };
  }
  const colon = spec.indexOf(':');
  if (colon > 0) {
    const files = treeOf(r, parseRev(r, spec.slice(0, colon)));
    const path = normPath(spec.slice(colon + 1));
    if (files[path] !== undefined) return { type: 'blob', id: blobId(files[path] as string), text: files[path] as string };
    const sub: Files = {};
    for (const [k, v] of Object.entries(files)) if (k.startsWith(`${path}/`)) sub[k.slice(path.length + 1)] = v;
    if (Object.keys(sub).length) {
      const b = buildTrees(sub);
      return { type: 'tree', id: b.root, text: treeText(b.trees[b.root] as TreeEntry[]), files: sub };
    }
    throw fatal(`path '${path}' does not exist in '${spec.slice(0, colon)}'`);
  }
  const commit = tryParseRev(r, spec);
  if (commit) return { type: 'commit', id: commit, text: commitText(r, commit) };
  if (/^[0-9a-f]{4,64}$/.test(spec)) {
    const hits = [...allObjects(r).values()].filter((o) => o.id.startsWith(spec));
    if (hits.length === 1) return hits[0] as Obj;
    if (hits.length > 1) throw fatal(`ambiguous argument '${spec}': more than one object starts with it`);
  }
  throw fatal(`Not a valid object name ${spec}`);
}

function requireRepo(c: Ctx) {
  if (!c.r.initialised) throw fatal('not a git repository (or any of the parent directories): .git');
}

// ---------------------------------------------------------------------------------------------------------------

export const catFile: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args);
  const spec = p.pos[0];
  if (!spec) throw new GitError('usage: git cat-file (-t | -s | -e | -p) <object>');
  let o: Obj;
  try {
    o = lookup(c.r, spec);
  } catch (e) {
    if (has(p, '-e')) throw new GitError('');
    throw e;
  }
  if (has(p, '-e')) return '';
  if (has(p, '-t')) return o.type;
  if (has(p, '-s')) return String(o.text.length);
  if (has(p, '-p')) return o.text.replace(/\n$/, '');
  // `git cat-file <type> <object>`
  return o.text.replace(/\n$/, '');
};

export const lsTree: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args);
  const spec = p.pos[0] ?? 'HEAD';
  const o = lookup(c.r, spec);
  if (o.type === 'blob') throw fatal(`not a tree object`);
  const files = o.type === 'commit' ? treeOf(c.r, o.id) : (o.files as Files);
  const recursive = has(p, '-r');
  const nameOnly = has(p, '--name-only');
  const rows: string[] = [];
  const walk = (fs: Files, prefix: string) => {
    const b = buildTrees(fs);
    for (const e of b.trees[b.root] as TreeEntry[]) {
      const full = `${prefix}${e.name}`;
      if (e.type === 'tree' && recursive) {
        walk(b.files[e.id] as Files, `${full}/`);
        continue;
      }
      rows.push(nameOnly ? full : `${e.mode} ${e.type} ${e.id}\t${full}`);
    }
  };
  walk(files, '');
  return rows.join('\n');
};

export const hashObject: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args, ['-t', '--stdin-path']);
  const file = p.pos[0];
  if (!file) throw new GitError('usage: git hash-object [-w] <file>');
  const content = c.r.worktree[normPath(file)];
  if (content === undefined) throw fatal(`could not open '${file}' for reading: No such file or directory`);
  const id = blobId(content);
  if (has(p, '-w')) (c.r.written ??= { blobs: {}, trees: {} }).blobs[id] = content;
  return id;
};

export const writeTree: Handler = (c) => {
  requireRepo(c);
  if (Object.keys(c.r.conflicts).length) throw new GitError('error: unmerged files in the index\nfatal: git-write-tree: error building trees');
  const b = buildTrees(c.r.index);
  (c.r.written ??= { blobs: {}, trees: {} }).trees[b.root] = { ...c.r.index };
  return b.root;
};

export const commitTree: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args, ['-p', '-m']);
  const treeId = p.pos[0];
  if (!treeId) throw new GitError('usage: git commit-tree <tree> [(-p <parent>)...] -m <message>');
  const r = c.r;
  const o = lookup(r, treeId);
  if (o.type !== 'tree') throw fatal(`${treeId} is not a valid 'tree' object`);
  const files = o.files as Files;
  const parents = (p.all['-p'] ?? []).map((x) => parseRev(r, x));
  const message = (p.all['-m'] ?? []).join('\n\n');
  if (!message) throw new GitError('fatal: commit-tree needs a message here: use -m "text" (the simulator has no stdin).');
  return mkCommit(c, { parents, tree: files, message }).id;
};

export const updateRef: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args, ['-m']);
  const r = c.r;
  const [ref, value, old] = p.pos;
  if (!ref) throw new GitError('usage: git update-ref [-d] [-m <reason>] <ref> <new-oid> [<old-oid>]');
  const msg = opt(p, '-m') ?? 'update-ref';
  const branch = /^refs\/heads\/(.+)$/.exec(ref);
  const tag = /^refs\/tags\/(.+)$/.exec(ref);
  const isHead = ref === 'HEAD';
  if (!branch && !tag && !isHead) throw fatal(`update-ref: only HEAD, refs/heads/* and refs/tags/* are simulated, got '${ref}'`);
  if (has(p, '-d')) {
    if (branch) {
      if (!r.branches[branch[1] as string]) throw fatal(`update_ref failed for ref '${ref}': ref does not exist`);
      if (currentBranch(r) === branch[1]) throw fatal(`cannot delete the checked-out branch ${branch[1]}`);
      delete r.branches[branch[1] as string];
      delete r.reflog[ref];
    } else if (tag) {
      if (!r.tags[tag[1] as string]) throw fatal(`update_ref failed for ref '${ref}': ref does not exist`);
      delete r.tags[tag[1] as string];
    } else throw fatal('cannot delete HEAD');
    return '';
  }
  if (!value) throw new GitError('usage: git update-ref [-d] [-m <reason>] <ref> <new-oid> [<old-oid>]');
  const id = parseRev(r, value);
  if (!r.commits[id]) throw fatal(`update-ref: ${value} is not a commit`);
  if (old !== undefined) {
    const cur = branch ? r.branches[branch[1] as string] : tag ? r.tags[tag[1] as string]?.target : headId(r);
    if (cur !== parseRev(r, old)) throw fatal(`cannot lock ref '${ref}': is at ${cur ?? 'nothing'} but expected ${old}`);
  }
  if (branch) {
    // moving the checked-out branch with update-ref does not touch the index or the files (that is the point of the lesson)
    setBranch(r, branch[1] as string, id, msg);
  } else if (tag) r.tags[tag[1] as string] = { target: id, annotated: null };
  else moveHead(r, id, msg);
  return '';
};

export const symbolicRef: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args);
  const r = c.r;
  const [name, target] = p.pos;
  if (name !== 'HEAD') throw new GitError('usage: git symbolic-ref HEAD [refs/heads/<branch>]');
  if (target === undefined) {
    if ('detached' in r.head) throw fatal('ref HEAD is not a symbolic ref');
    return has(p, '--short') ? r.head.branch : `refs/heads/${r.head.branch}`;
  }
  const m = /^refs\/heads\/(.+)$/.exec(target);
  if (!m) throw fatal(`Refusing to point HEAD outside of refs/: ${target}`);
  r.head = { branch: m[1] as string };
  return '';
};

export const revList: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args);
  const r = c.r;
  const tips: string[] = [];
  const excl: string[] = [];
  for (const a of p.pos) {
    if (a.startsWith('^')) excl.push(parseRev(r, a.slice(1)));
    else if (a.includes('..')) {
      const [x, y] = a.split('..');
      excl.push(parseRev(r, x || 'HEAD'));
      tips.push(parseRev(r, y || 'HEAD'));
    } else tips.push(parseRev(r, a));
  }
  if (has(p, '--all')) tips.push(...Object.values(r.branches), ...Object.values(r.tags).map((t) => t.target));
  if (!tips.length) tips.push(parseRev(r, 'HEAD'));
  const ids = topoLog(r, [...new Set(tips)], ancestorsOf(r, excl), has(p, '--first-parent'));
  if (has(p, '--count')) return String(ids.length);
  return ids.join('\n');
};

// ---------------------------------------------------------------------------------------------------------------
// housekeeping

/** Commits reachable from refs (and, unless `withReflogs` is false, from the reflogs, the stash and the operation in progress). */
function reachable(r: Repo, withReflogs: boolean): Set<string> {
  const roots: string[] = [...Object.values(r.branches), ...Object.values(r.remoteRefs), ...Object.values(r.tags).map((t) => t.target)];
  const h = headId(r);
  if (h) roots.push(h);
  if (withReflogs) {
    for (const entries of Object.values(r.reflog)) roots.push(...entries.map((e) => e.id));
    for (const s of r.stash) roots.push(s.base);
    if (r.op && 'origHead' in r.op) roots.push(r.op.origHead);
  }
  return ancestorsOf(r, roots.filter((x) => r.commits[x]));
}

export const fsck: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args);
  const r = c.r;
  const keep = reachable(r, !has(p, '--no-reflogs'));
  // a dangling commit is an unreachable commit that no other unreachable commit points at
  const lost = Object.keys(r.commits).filter((id) => !keep.has(id));
  const lostSet = new Set(lost);
  const referenced = new Set<string>();
  for (const id of lost) for (const par of commitOf(r, id).parents) if (lostSet.has(par)) referenced.add(par);
  const tips = lost.filter((id) => !referenced.has(id)).sort();
  const lines = ['Checking object directories: 100% (256/256), done.', ...tips.map((id) => `dangling commit ${id}`)];
  if (has(p, '--lost-found') && tips.length) lines.push(...tips.map((id) => `(the real command also writes ${id} to .git/lost-found/commit/)`));
  return lines.join('\n');
};

export const gc: Handler = (c, args) => {
  requireRepo(c);
  const p = parseArgs(args, ['--prune']);
  const r = c.r;
  const prune = opt(p, '--prune');
  const n = Object.keys(r.commits).length;
  const lines = [`Enumerating objects: ${n * 3}, done.`, `Counting objects: 100% (${n * 3}/${n * 3}), done.`, `Writing objects: 100% (${n * 3}/${n * 3}), done.`];
  if (prune === 'now') {
    const keep = reachable(r, true);
    const gone = Object.keys(r.commits).filter((id) => !keep.has(id));
    for (const id of gone) delete r.commits[id];
    lines.push(`Pruned ${gone.length} unreachable commit${gone.length === 1 ? '' : 's'}.`);
  } else lines.push('(default grace period: unreachable objects younger than two weeks are kept, and the simulated clock is only hours old)');
  return lines.join('\n');
};

/** `git reflog expire --expire=now [--expire-unreachable=now] --all` */
export function reflogExpire(c: Ctx, args: string[]): string {
  requireRepo(c);
  const p = parseArgs(args, ['--expire', '--expire-unreachable']);
  const r = c.r;
  const all = has(p, '--all');
  const keys = all ? Object.keys(r.reflog) : p.pos.map((x) => (x === 'HEAD' ? 'HEAD' : `refs/heads/${x}`));
  const expireAll = opt(p, '--expire') === 'now';
  const expireUnreachable = opt(p, '--expire-unreachable') === 'now';
  if (!expireAll && !expireUnreachable) return '';
  for (const key of keys) {
    const entries = r.reflog[key];
    if (!entries) continue;
    if (expireAll) {
      r.reflog[key] = [];
      continue;
    }
    const tip = key === 'HEAD' ? headId(r) : r.branches[key.replace('refs/heads/', '')];
    const keep = tip ? ancestorsOf(r, [tip]) : new Set<string>();
    r.reflog[key] = entries.filter((e) => keep.has(e.id));
  }
  return '';
}
