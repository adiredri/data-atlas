import { TermError, type FsNode, type Session, type TerminalSetup } from './types';

/** Path helpers and the operations on the in-memory filesystem. Paths are always absolute strings in `nodes`. */

export const HOME = (user: string) => `/home/${user}`;

export function normalize(path: string): string {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return `/${out.join('/')}`;
}

export function abs(s: Session, path: string): string {
  if (path === '~' || path.startsWith('~/')) return normalize(HOME(s.user) + path.slice(1));
  return normalize(path.startsWith('/') ? path : `${s.cwd}/${path}`);
}

export const parentOf = (p: string) => (p === '/' ? '/' : normalize(p.slice(0, p.lastIndexOf('/')) || '/'));
export const baseOf = (p: string) => (p === '/' ? '/' : p.slice(p.lastIndexOf('/') + 1));
export const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`);

/** Resolve symbolic links in the final component (and in the middle ones), at most 8 hops. */
export function resolveLinks(s: Session, path: string, follow = true): string {
  let p = normalize(path);
  for (let hop = 0; hop < 8; hop++) {
    const parts = p.split('/').filter(Boolean);
    let cur = '';
    let changed = false;
    for (let i = 0; i < parts.length; i++) {
      cur = `${cur}/${parts[i]}`;
      const n = s.nodes[cur];
      if (n && n.t === 'l' && (follow || i < parts.length - 1)) {
        const rest = parts.slice(i + 1).join('/');
        p = normalize(`${n.to.startsWith('/') ? n.to : `${parentOf(cur)}/${n.to}`}/${rest}`);
        changed = true;
        break;
      }
    }
    if (!changed) return p;
  }
  throw new TermError('Too many levels of symbolic links');
}

export function lookup(s: Session, path: string, follow = true): FsNode | undefined {
  try {
    return s.nodes[resolveLinks(s, path, follow)];
  } catch {
    return undefined;
  }
}

export const isDir = (n: FsNode | undefined): n is { t: 'd'; m: number } => n?.t === 'd';
export const isFile = (n: FsNode | undefined): n is { t: 'f'; c: string; m: number } => n?.t === 'f';

/** Names directly inside a directory, sorted. */
export function children(s: Session, dir: string): string[] {
  const prefix = dir === '/' ? '/' : `${dir}/`;
  const names: string[] = [];
  for (const k of Object.keys(s.nodes)) {
    if (k === dir || !k.startsWith(prefix)) continue;
    const rest = k.slice(prefix.length);
    if (!rest.includes('/')) names.push(rest);
  }
  return names.sort(compareNames);
}

/** `ls` order: case-insensitive, ignoring a leading dot, like the usual locales. */
export function compareNames(a: string, b: string): number {
  const ka = a.replace(/^\./, '').toLowerCase();
  const kb = b.replace(/^\./, '').toLowerCase();
  return ka < kb ? -1 : ka > kb ? 1 : a < b ? -1 : a > b ? 1 : 0;
}

/** Every path at or under `dir` (depth first, sorted), used by find, grep -r, rm -r and cp -r. */
export function walk(s: Session, dir: string): string[] {
  const out = [dir];
  const n = s.nodes[dir];
  if (n?.t === 'd') for (const c of children(s, dir)) out.push(...walk(s, join(dir, c)));
  return out;
}

export function mkdirs(s: Session, path: string): void {
  const parts = normalize(path).split('/').filter(Boolean);
  let cur = '';
  for (const p of parts) {
    cur = `${cur}/${p}`;
    if (!s.nodes[cur]) s.nodes[cur] = { t: 'd', m: 0o755 };
  }
}

export function putFile(s: Session, path: string, content: string, mode = 0o644): void {
  const p = normalize(path);
  mkdirs(s, parentOf(p));
  const old = s.nodes[p];
  s.nodes[p] = { t: 'f', c: content, m: old && old.t === 'f' ? old.m : mode };
}

export function removeTree(s: Session, path: string): void {
  const p = normalize(path);
  const prefix = `${p}/`;
  for (const k of Object.keys(s.nodes)) if (k === p || k.startsWith(prefix)) delete s.nodes[k];
}

/** Copy a node and everything under it to a new path. */
export function copyTree(s: Session, from: string, to: string): void {
  for (const k of walk(s, from)) {
    const node = s.nodes[k] as FsNode;
    const dest = normalize(to + k.slice(from.length));
    s.nodes[dest] = { ...node };
  }
}

export function moveTree(s: Session, from: string, to: string): void {
  copyTree(s, from, to);
  removeTree(s, from);
}

export function parseMode(m: string | number | undefined, fallback: number): number {
  if (m === undefined) return fallback;
  if (typeof m === 'number') return m;
  if (!/^[0-7]{3,4}$/.test(m)) throw new Error(`bad mode ${m}`);
  return parseInt(m, 8);
}

/** `rwxr-xr-x` for a mode. */
export function modeString(m: number): string {
  let out = '';
  for (let shift = 6; shift >= 0; shift -= 3) {
    const bits = (m >> shift) & 7;
    out += (bits & 4 ? 'r' : '-') + (bits & 2 ? 'w' : '-') + (bits & 1 ? 'x' : '-');
  }
  return out;
}

/** Build a fresh session from a setup description. The owner of every file is the session user. */
export function createSession(setup: TerminalSetup = {}): Session {
  const user = setup.user ?? 'learner';
  const s: Session = {
    nodes: { '/': { t: 'd', m: 0o755 } },
    cwd: HOME(user),
    user,
    env: { HOME: HOME(user), USER: user, PWD: HOME(user), SHELL: '/bin/bash', PATH: '/usr/local/bin:/usr/bin:/bin', ...(setup.env ?? {}) },
    exported: [],
    status: 0,
    log: [],
    used: [],
    steps: 0,
  };
  s.exported = Object.keys(s.env);
  mkdirs(s, HOME(user));
  mkdirs(s, '/tmp');
  mkdirs(s, '/etc');
  s.nodes['/tmp'] = { t: 'd', m: 0o777 };
  const start = abs(s, setup.cwd ?? HOME(user));
  for (const d of setup.dirs ?? []) mkdirs(s, abs(s, d));
  for (const [path, spec] of Object.entries(setup.files ?? {})) {
    const p = abs(s, path);
    if (typeof spec === 'string') putFile(s, p, spec);
    else {
      putFile(s, p, spec.content ?? '', parseMode(spec.mode, 0o644));
      const n = s.nodes[p];
      if (n && n.t === 'f') n.m = parseMode(spec.mode, 0o644);
    }
  }
  for (const [path, target] of Object.entries(setup.links ?? {})) {
    const p = abs(s, path);
    mkdirs(s, parentOf(p));
    s.nodes[p] = { t: 'l', to: target };
  }
  mkdirs(s, start);
  s.cwd = start;
  s.env.PWD = start;
  return s;
}

/** A tree for the "files" panel: `[path, kind, mode]` of everything under a directory. */
export function listTree(s: Session, root = '/'): Array<{ path: string; depth: number; kind: 'f' | 'd' | 'l'; mode: number; target?: string }> {
  const out: Array<{ path: string; depth: number; kind: 'f' | 'd' | 'l'; mode: number; target?: string }> = [];
  const visit = (dir: string, depth: number) => {
    for (const c of children(s, dir)) {
      const p = join(dir, c);
      const n = s.nodes[p] as FsNode;
      if (n.t === 'l') out.push({ path: p, depth, kind: 'l', mode: 0o777, target: n.to });
      else {
        out.push({ path: p, depth, kind: n.t, mode: n.m });
        if (n.t === 'd') visit(p, depth + 1);
      }
    }
  };
  visit(root, 0);
  return out;
}
