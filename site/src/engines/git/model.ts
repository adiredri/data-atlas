import { sha1 } from './sha1';
import type { Hub } from '../github/types';

/**
 * The data model of the Git simulator. Everything is plain JSON (Maps and classes are avoided on purpose), so a
 * repository can be copied with structuredClone and compared in tests.
 *
 * A simplification worth knowing: a "tree" is a flat map path -> file content, and a commit stores its tree
 * directly. Real Git stores blobs and nested trees by hash; the observable behaviour is the same for lessons.
 */

export type Files = Record<string, string>;

export interface Commit {
  id: string;
  parents: string[];
  tree: Files;
  message: string;
  author: string;
  email: string;
  /** seconds since epoch (simulated clock) */
  time: number;
}

export interface ReflogEntry {
  id: string;
  msg: string;
}

export type Head = { branch: string } | { detached: string };

export interface StashEntry {
  message: string;
  base: string;
  index: Files;
  work: Files;
  untracked: Files;
}

export interface PickItem {
  id: string;
  action: 'pick' | 'fixup' | 'squash';
}

export type Op =
  | { kind: 'merge'; other: string; label: string; message: string }
  | { kind: 'rebase'; branch: string | null; origHead: string; onto: string; todo: PickItem[]; current: PickItem | null }
  | { kind: 'pick'; id: string; revert: boolean; message: string; author: string; email: string; queue: string[]; mainline: number }
  | { kind: 'bisect'; bad: string | null; good: string[]; start: string; branch: string | null };

export interface RemoteConfig {
  url: string;
}

export interface PullRequest {
  n: number;
  title: string;
  base: string;
  head: string;
  state: 'open' | 'merged' | 'closed';
  /** everything below is filled in by the GitHub layer (engines/github); a bare `gh pr create` leaves it unset */
  author?: string;
  body?: string;
  draft?: boolean;
  labels?: string[];
  assignees?: string[];
  /** requested reviewers: user names, or `org/team` */
  reviewers?: string[];
  reviews?: Array<{ user: string; state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED'; sha: string; body: string }>;
  comments?: Array<{ user: string; body: string }>;
  /** auto-merge enabled with this method */
  auto?: 'merge' | 'squash' | 'rebase' | null;
  method?: 'merge' | 'squash' | 'rebase';
  mergedSha?: string;
  mergedBy?: string;
}

export interface Repo {
  commits: Record<string, Commit>;
  branches: Record<string, string>;
  tags: Record<string, { target: string; annotated: string | null }>;
  remotes: Record<string, RemoteConfig>;
  /** remote-tracking refs: "origin/main" -> commit id */
  remoteRefs: Record<string, string>;
  /** local branch -> "origin/main" */
  upstream: Record<string, string>;
  head: Head;
  index: Files;
  worktree: Files;
  reflog: Record<string, ReflogEntry[]>;
  stash: StashEntry[];
  config: Record<string, string>;
  op: Op | null;
  conflicts: Record<string, string>;
  origHead: string | null;
  prs: PullRequest[];
  /** names of branches that refuse direct pushes (set on a remote repository) */
  protectedBranches: string[];
  /** names of branches (in a remote) the last push to which was done by the learner; used by gh */
  initialised: boolean;
  /** the simulated GitHub side (issues, protection rules, Actions runs); created on first use, see engines/github */
  hub?: Hub;
  /** objects written by plumbing commands (`hash-object -w`, `write-tree`), see plumbing.ts */
  written?: { blobs: Record<string, string>; trees: Record<string, Files> };
}

export interface Session {
  repo: Repo;
  /** the remote repositories, by remote name */
  remotes: Record<string, Repo>;
  /** shared simulated clock (ticks) so commits made in different repositories sort sensibly */
  tick: number;
  /** commands the learner ran (the terminal replays these) */
  log: string[];
  /** who is acting on GitHub for the current command (`@actor alice gh ...` in a setup); unset = the learner */
  actor?: string;
}

export interface Ctx {
  s: Session;
  r: Repo;
}

export class GitError extends Error {}

export const BASE_TIME = Date.UTC(2026, 0, 5, 9, 0, 0) / 1000;

export function emptyRepo(defaultBranch = 'main'): Repo {
  return {
    commits: {},
    branches: {},
    tags: {},
    remotes: {},
    remoteRefs: {},
    upstream: {},
    head: { branch: defaultBranch },
    index: {},
    worktree: {},
    reflog: {},
    stash: [],
    config: { 'user.name': 'You', 'user.email': 'you@example.com' },
    op: null,
    conflicts: {},
    origHead: null,
    prs: [],
    protectedBranches: [],
    initialised: false,
  };
}

export function newSession(): Session {
  return { repo: emptyRepo(), remotes: {}, tick: 0, log: [] };
}

export const short = (id: string) => id.slice(0, 7);

export function headId(r: Repo): string | null {
  if ('detached' in r.head) return r.head.detached;
  return r.branches[r.head.branch] ?? null;
}

export function currentBranch(r: Repo): string | null {
  return 'branch' in r.head ? r.head.branch : null;
}

export function treeOf(r: Repo, id: string | null): Files {
  return id ? (r.commits[id]?.tree ?? {}) : {};
}

export function commitOf(r: Repo, id: string): Commit {
  const c = r.commits[id];
  if (!c) throw new GitError(`fatal: bad object ${id}`);
  return c;
}

export function subject(c: Commit): string {
  return c.message.split('\n')[0] ?? '';
}

export function sortedEntries(f: Files): Array<[string, string]> {
  return Object.entries(f).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

export function blobId(content: string): string {
  return sha1(`blob ${content.length}\0${content}`);
}

/** Create and store a commit. Time comes from the session clock. */
export function mkCommit(c: Ctx, o: { parents: string[]; tree: Files; message: string; author?: string | undefined; email?: string | undefined }): Commit {
  c.s.tick += 1;
  const time = BASE_TIME + c.s.tick * 3600;
  const author = o.author ?? c.r.config['user.name'] ?? 'You';
  const email = o.email ?? c.r.config['user.email'] ?? 'you@example.com';
  const treeSig = sortedEntries(o.tree).map(([p, v]) => `${p}\0${blobId(v)}`).join('\n');
  const id = sha1(`commit\n${sha1(treeSig)}\n${o.parents.join(',')}\n${author} <${email}> ${time}\n${o.message}`);
  const commit: Commit = { id, parents: o.parents, tree: { ...o.tree }, message: o.message, author, email, time };
  c.r.commits[id] = commit;
  return commit;
}

export function pushReflog(r: Repo, key: string, id: string, msg: string): void {
  (r.reflog[key] ??= []).push({ id, msg });
}

/** Move whatever HEAD points at (the current branch, or HEAD itself when detached) and record it in the reflogs. */
export function moveHead(r: Repo, id: string, msg: string): void {
  if ('branch' in r.head) {
    r.branches[r.head.branch] = id;
    pushReflog(r, `refs/heads/${r.head.branch}`, id, msg);
  } else {
    r.head = { detached: id };
  }
  pushReflog(r, 'HEAD', id, msg);
}

export function setBranch(r: Repo, name: string, id: string, msg: string): void {
  r.branches[name] = id;
  pushReflog(r, `refs/heads/${name}`, id, msg);
  if ('branch' in r.head && r.head.branch === name) pushReflog(r, 'HEAD', id, msg);
}

// ---------------------------------------------------------------------------------------------------------------
// History walking

export function ancestorsOf(r: Repo, ids: string[]): Set<string> {
  const seen = new Set<string>();
  const stack = [...ids];
  while (stack.length) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    const c = r.commits[id];
    if (!c) continue;
    seen.add(id);
    stack.push(...c.parents);
  }
  return seen;
}

export function isAncestor(r: Repo, maybeAncestor: string, of: string): boolean {
  return ancestorsOf(r, [of]).has(maybeAncestor);
}

/** The best common ancestors of a and b (usually one). */
export function mergeBases(r: Repo, a: string, b: string): string[] {
  const aa = ancestorsOf(r, [a]);
  const common = [...ancestorsOf(r, [b])].filter((x) => aa.has(x));
  const commonSet = new Set(common);
  const best = common.filter((x) => !common.some((y) => y !== x && commonSet.has(y) && isAncestor(r, x, y)));
  return best.sort((x, y) => (r.commits[y]?.time ?? 0) - (r.commits[x]?.time ?? 0));
}

/**
 * Commits reachable from `tips` and not from `exclude`, newest first, children always before their parents
 * (the order `git log` prints).
 */
export function topoLog(r: Repo, tips: string[], exclude: Set<string> = new Set(), firstParent = false): string[] {
  const inSet = new Set<string>();
  const stack = [...tips];
  while (stack.length) {
    const id = stack.pop() as string;
    if (inSet.has(id) || exclude.has(id) || !r.commits[id]) continue;
    inSet.add(id);
    const ps = (r.commits[id] as Commit).parents;
    stack.push(...(firstParent ? ps.slice(0, 1) : ps));
  }
  const children = new Map<string, number>();
  for (const id of inSet) {
    const ps = (r.commits[id] as Commit).parents;
    for (const p of firstParent ? ps.slice(0, 1) : ps) if (inSet.has(p)) children.set(p, (children.get(p) ?? 0) + 1);
  }
  const ready = [...inSet].filter((id) => !children.get(id));
  const out: string[] = [];
  while (ready.length) {
    ready.sort((x, y) => (r.commits[y]?.time ?? 0) - (r.commits[x]?.time ?? 0) || (x < y ? -1 : 1));
    const id = ready.shift() as string;
    out.push(id);
    const ps = (r.commits[id] as Commit).parents;
    for (const p of firstParent ? ps.slice(0, 1) : ps) {
      if (!inSet.has(p)) continue;
      const n = (children.get(p) ?? 1) - 1;
      children.set(p, n);
      if (n === 0) ready.push(p);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Revisions

function unknownRev(spec: string): GitError {
  return new GitError(`fatal: ambiguous argument '${spec}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'`);
}

function resolveBase(r: Repo, name: string): string | null {
  if (name === 'HEAD' || name === '@') return headId(r);
  if (name === 'ORIG_HEAD') return r.origHead;
  const reflogM = /^(.+)@\{(\d+)\}$/.exec(name);
  if (reflogM) {
    const ref = reflogM[1] as string;
    const key = ref === 'HEAD' || ref === '@' ? 'HEAD' : `refs/heads/${ref}`;
    const log = r.reflog[key] ?? [];
    const e = log[log.length - 1 - Number(reflogM[2])];
    return e ? e.id : null;
  }
  if (r.branches[name]) return r.branches[name] as string;
  const tag = r.tags[name];
  if (tag) return tag.target;
  const rr = r.remoteRefs[name];
  if (rr) return rr;
  if (/^[0-9a-f]{4,40}$/.test(name)) {
    const hits = Object.keys(r.commits).filter((id) => id.startsWith(name));
    if (hits.length === 1) return hits[0] as string;
  }
  return null;
}

/** `HEAD~2`, `main^`, `abc1234`, `v1.0`, `origin/main`, `HEAD@{1}`. Returns a commit id or throws. */
export function parseRev(r: Repo, spec: string): string {
  const m = /^(.*?)((?:[~^]\d*)*)$/.exec(spec);
  let base = m?.[1] ?? spec;
  let suffix = m?.[2] ?? '';
  if (base === '' && suffix) base = 'HEAD';
  let id = resolveBase(r, base);
  if (!id && suffix === '') throw unknownRev(spec);
  if (!id) {
    // names that legitimately end in ^ or ~ do not exist; try the whole spec as a name
    id = resolveBase(r, spec);
    suffix = '';
    if (!id) throw unknownRev(spec);
  }
  for (const part of suffix.match(/[~^]\d*/g) ?? []) {
    const n = part.length > 1 ? Number(part.slice(1)) : 1;
    const c: Commit | undefined = r.commits[id as string];
    if (!c) throw unknownRev(spec);
    if (part[0] === '~') {
      for (let i = 0; i < n; i++) {
        const cc: Commit | undefined = r.commits[id as string];
        const p: string | undefined = cc?.parents[0];
        if (!p) throw unknownRev(spec);
        id = p;
      }
    } else {
      const p: string | undefined = n === 0 ? c.id : c.parents[n - 1];
      if (!p) throw unknownRev(spec);
      id = p;
    }
  }
  return id as string;
}

export function tryParseRev(r: Repo, spec: string): string | null {
  try {
    return parseRev(r, spec);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Ignore rules

function globToRegex(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i] as string;
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        re += '.*';
        i++;
      } else re += '[^/]*';
    } else if (ch === '?') re += '[^/]';
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function isIgnored(r: Repo, path: string): boolean {
  const src = r.worktree['.gitignore'];
  if (!src) return false;
  if (r.index[path] !== undefined) return false;
  let ignored = false;
  for (let raw of src.split('\n')) {
    raw = raw.trim();
    if (!raw || raw.startsWith('#')) continue;
    const negate = raw.startsWith('!');
    if (negate) raw = raw.slice(1);
    const dirOnly = raw.endsWith('/');
    if (dirOnly) raw = raw.slice(0, -1);
    const anchored = raw.includes('/');
    if (raw.startsWith('/')) raw = raw.slice(1);
    const re = globToRegex(raw);
    const segs = path.split('/');
    let hit = false;
    for (let i = 0; i < segs.length && !hit; i++) {
      const isLast = i === segs.length - 1;
      if (dirOnly && isLast) continue;
      if (anchored) hit = re.test(segs.slice(0, i + 1).join('/'));
      else hit = re.test(segs[i] as string);
    }
    if (hit) ignored = !negate;
  }
  return ignored;
}

// ---------------------------------------------------------------------------------------------------------------
// Status

export type StatusCode = 'A' | 'M' | 'D' | 'R';

export interface Status {
  staged: Record<string, StatusCode>;
  renamed: Record<string, string>;
  unstaged: Record<string, 'M' | 'D'>;
  untracked: string[];
  conflicts: Record<string, string>;
}

export function computeStatus(r: Repo): Status {
  const T = treeOf(r, headId(r));
  const I = r.index;
  const W = r.worktree;
  const staged: Record<string, StatusCode> = {};
  const renamed: Record<string, string> = {};
  const unstaged: Record<string, 'M' | 'D'> = {};
  const untracked: string[] = [];
  for (const p of new Set([...Object.keys(T), ...Object.keys(I)])) {
    if (r.conflicts[p]) continue;
    if (T[p] === I[p]) continue;
    staged[p] = T[p] === undefined ? 'A' : I[p] === undefined ? 'D' : 'M';
  }
  // detect renames: a deleted path and an added path with identical content
  for (const [dp, code] of Object.entries(staged)) {
    if (code !== 'D') continue;
    const ap = Object.keys(staged).find((x) => staged[x] === 'A' && I[x] === T[dp] && !renamed[x]);
    if (ap) {
      renamed[ap] = dp;
      delete staged[dp];
      staged[ap] = 'R';
    }
  }
  for (const p of Object.keys(I)) {
    if (r.conflicts[p]) continue;
    if (W[p] !== I[p]) unstaged[p] = W[p] === undefined ? 'D' : 'M';
  }
  for (const p of Object.keys(W)) if (I[p] === undefined && !isIgnored(r, p)) untracked.push(p);
  untracked.sort();
  return { staged, renamed, unstaged, untracked, conflicts: { ...r.conflicts } };
}

export function isClean(r: Repo): boolean {
  const s = computeStatus(r);
  return !Object.keys(s.staged).length && !Object.keys(s.unstaged).length && !s.untracked.length && !Object.keys(s.conflicts).length;
}

export function hasTrackedChanges(r: Repo): boolean {
  const s = computeStatus(r);
  return Boolean(Object.keys(s.staged).length || Object.keys(s.unstaged).length || Object.keys(s.conflicts).length);
}
