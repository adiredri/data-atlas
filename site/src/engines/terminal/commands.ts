import { abs, baseOf, children, compareNames, copyTree, isDir, isFile, join, lookup, modeString, mkdirs, moveTree, normalize, parentOf, putFile, removeTree, resolveLinks, walk } from './fs';
import { globToRegExp } from './glob';
import { breToJs } from './re';
import { opts } from './opts';
import { curl, dig, ipcalc, ssh, sshKeygen } from './net';
import { awk, sed } from './text';
import type { FsNode, Session } from './types';

/** The commands. Each gets its arguments, standard input (or null) and writes to `out` and `err`; the return value is the exit status. */

export interface Ctx {
  s: Session;
  args: string[];
  stdin: string | null;
  out: (t: string) => void;
  err: (t: string) => void;
  /** run another command by name (for xargs and scripts); returns stdout and status */
  exec: (argv: string[], stdin: string | null) => { stdout: string; status: number };
  /** run a script text in the same session (bash file, source) */
  script: (src: string, args: string[], sameShell?: boolean) => number;
}
export type Command = (c: Ctx) => number;

const R = 0o400;
const W = 0o200;
const X = 0o100;
const q = (t: string) => `'${t}'`;

/** Read a file for a command; prints the GNU-style error and returns null on failure. */
function readOrErr(c: Ctx, cmd: string, path: string): string | null {
  const p = abs(c.s, path);
  let node: FsNode | undefined;
  try {
    node = lookup(c.s, p);
  } catch {
    node = undefined;
  }
  if (!node) {
    c.err(`${cmd}: ${path}: No such file or directory\n`);
    return null;
  }
  if (node.t === 'd') {
    c.err(`${cmd}: ${path}: Is a directory\n`);
    return null;
  }
  if (node.t === 'f' && !(node.m & R)) {
    c.err(`${cmd}: ${path}: Permission denied\n`);
    return null;
  }
  return node.t === 'f' ? node.c : '';
}

/** Input of a text filter: the named files joined, or stdin. Returns null when a file was unreadable (status 1 already decided). */
function input(c: Ctx, cmd: string, files: string[]): { text: string; bad: boolean } {
  if (files.length === 0) return { text: c.stdin ?? '', bad: false };
  let text = '';
  let bad = false;
  for (const f of files) {
    if (f === '-') {
      text += c.stdin ?? '';
      continue;
    }
    const t = readOrErr(c, cmd, f);
    if (t === null) bad = true;
    else text += t.endsWith('\n') || t === '' ? t : `${t}\n`;
  }
  return { text, bad };
}

const lines = (t: string): string[] => {
  if (t === '') return [];
  const l = t.split('\n');
  if (l[l.length - 1] === '') l.pop();
  return l;
};
const joinLines = (l: string[]) => (l.length ? `${l.join('\n')}\n` : '');

function canWriteDir(c: Ctx, dir: string): boolean {
  const n = lookup(c.s, dir);
  return !!n && n.t === 'd' && (n.m & W) !== 0;
}

// ---------------------------------------------------------------------------------------------------------------------

const pwd: Command = (c) => (c.out(`${c.s.cwd}\n`), 0);

const cd: Command = (c) => {
  const target = c.args[0] === undefined ? c.s.env.HOME : c.args[0] === '-' ? (c.s.env.OLDPWD ?? c.s.cwd) : c.args[0];
  const p = abs(c.s, target as string);
  const n = lookup(c.s, p);
  if (!n) return c.err(`bash: cd: ${target}: No such file or directory\n`), 1;
  if (n.t !== 'd') return c.err(`bash: cd: ${target}: Not a directory\n`), 1;
  if (!(n.m & X)) return c.err(`bash: cd: ${target}: Permission denied\n`), 1;
  c.s.env.OLDPWD = c.s.cwd;
  c.s.cwd = resolveLinks(c.s, p);
  c.s.env.PWD = c.s.cwd;
  if (c.args[0] === '-') c.out(`${c.s.cwd}\n`);
  return 0;
};

const echo: Command = (c) => {
  let nl = true;
  let esc = false;
  const a = [...c.args];
  while (a[0] && /^-[neE]+$/.test(a[0])) {
    const f = a.shift() as string;
    if (f.includes('n')) nl = false;
    if (f.includes('e')) esc = true;
  }
  let text = a.join(' ');
  if (esc) text = text.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\');
  c.out(text + (nl ? '\n' : ''));
  return 0;
};

const printf: Command = (c) => {
  const [fmt = '', ...rest] = c.args;
  let i = 0;
  const once = () =>
    fmt.replace(/%([sdf%])|\\([nt\\])/g, (_m, spec: string | undefined, e: string | undefined) => {
      if (e) return e === 'n' ? '\n' : e === 't' ? '\t' : '\\';
      if (spec === '%') return '%';
      const v = rest[i++] ?? '';
      return spec === 'd' ? String(parseInt(v, 10) || 0) : spec === 'f' ? (parseFloat(v) || 0).toFixed(6) : v;
    });
  let text = once();
  // like the real printf, the format is reused while arguments remain
  while (i < rest.length && /%[sdf]/.test(fmt)) text += once();
  c.out(text);
  return 0;
};

const cat: Command = (c) => {
  const { flags, pos } = opts(c.args);
  const { text, bad } = input(c, 'cat', pos);
  if (flags.has('-n')) c.out(lines(text).map((l, i) => `${String(i + 1).padStart(6)}\t${l}`).join('\n') + (text ? '\n' : ''));
  else c.out(text);
  return bad ? 1 : 0;
};

const touch: Command = (c) => {
  let st = 0;
  for (const f of opts(c.args).pos) {
    const p = abs(c.s, f);
    if (lookup(c.s, p)) continue;
    const parent = lookup(c.s, parentOf(p));
    if (!parent || parent.t !== 'd') {
      c.err(`touch: cannot touch ${q(f)}: No such file or directory\n`);
      st = 1;
    } else if (!(parent.m & W)) {
      c.err(`touch: cannot touch ${q(f)}: Permission denied\n`);
      st = 1;
    } else putFile(c.s, p, '');
  }
  return st;
};

const mkdir: Command = (c) => {
  const { flags, pos } = opts(c.args);
  let st = 0;
  for (const f of pos) {
    const p = abs(c.s, f);
    if (lookup(c.s, p, false)) {
      if (!flags.has('-p')) {
        c.err(`mkdir: cannot create directory ${q(f)}: File exists\n`);
        st = 1;
      }
      continue;
    }
    if (flags.has('-p')) mkdirs(c.s, p);
    else {
      const parent = lookup(c.s, parentOf(p));
      if (!parent || parent.t !== 'd') {
        c.err(`mkdir: cannot create directory ${q(f)}: No such file or directory\n`);
        st = 1;
      } else if (!(parent.m & W)) {
        c.err(`mkdir: cannot create directory ${q(f)}: Permission denied\n`);
        st = 1;
      } else c.s.nodes[p] = { t: 'd', m: 0o755 };
    }
  }
  return st;
};

const rm: Command = (c) => {
  const { flags, pos } = opts(c.args);
  const rec = flags.has('-r') || flags.has('-R') || flags.has('--recursive');
  const force = flags.has('-f');
  let st = 0;
  for (const f of pos) {
    const p = abs(c.s, f);
    const n = lookup(c.s, p, false);
    if (!n) {
      if (!force) {
        c.err(`rm: cannot remove ${q(f)}: No such file or directory\n`);
        st = 1;
      }
      continue;
    }
    if (n.t === 'd' && !rec) {
      c.err(`rm: cannot remove ${q(f)}: Is a directory\n`);
      st = 1;
      continue;
    }
    if (p === '/' || p === c.s.cwd) {
      c.err(`rm: refusing to remove ${q(f)}\n`);
      st = 1;
      continue;
    }
    if (!canWriteDir(c, parentOf(p))) {
      c.err(`rm: cannot remove ${q(f)}: Permission denied\n`);
      st = 1;
      continue;
    }
    removeTree(c.s, p);
  }
  return st;
};

function destFor(c: Ctx, cmd: string, src: string, dest: string): string | null {
  const dp = abs(c.s, dest);
  const dn = lookup(c.s, dp);
  if (dn && dn.t === 'd') return join(resolveLinks(c.s, dp), baseOf(abs(c.s, src)));
  const parent = lookup(c.s, parentOf(dp));
  if (!parent || parent.t !== 'd') {
    c.err(`${cmd}: cannot create regular file ${q(dest)}: No such file or directory\n`);
    return null;
  }
  return dp;
}

const cp: Command = (c) => {
  const { flags, pos } = opts(c.args);
  const rec = flags.has('-r') || flags.has('-R');
  if (pos.length < 2) return c.err(`cp: missing file operand\n`), 1;
  const dest = pos[pos.length - 1] as string;
  const srcs = pos.slice(0, -1);
  const destIsDir = lookup(c.s, abs(c.s, dest))?.t === 'd';
  if (srcs.length > 1 && !destIsDir) return c.err(`cp: target ${q(dest)} is not a directory\n`), 1;
  let st = 0;
  for (const src of srcs) {
    const sp = abs(c.s, src);
    const n = lookup(c.s, sp);
    if (!n) {
      c.err(`cp: cannot stat ${q(src)}: No such file or directory\n`);
      st = 1;
      continue;
    }
    if (n.t === 'd' && !rec) {
      c.err(`cp: -r not specified; omitting directory ${q(src)}\n`);
      st = 1;
      continue;
    }
    if (n.t === 'f' && !(n.m & R)) {
      c.err(`cp: cannot open ${q(src)} for reading: Permission denied\n`);
      st = 1;
      continue;
    }
    const to = destFor(c, 'cp', src, dest);
    if (to === null) {
      st = 1;
      continue;
    }
    if (!canWriteDir(c, parentOf(to))) {
      c.err(`cp: cannot create regular file ${q(dest)}: Permission denied\n`);
      st = 1;
      continue;
    }
    if (n.t === 'd') copyTree(c.s, resolveLinks(c.s, sp), to);
    else c.s.nodes[to] = n.t === 'f' ? { t: 'f', c: n.c, m: n.m } : { ...n };
  }
  return st;
};

const mv: Command = (c) => {
  const { pos } = opts(c.args);
  if (pos.length < 2) return c.err(`mv: missing file operand\n`), 1;
  const dest = pos[pos.length - 1] as string;
  const srcs = pos.slice(0, -1);
  const destIsDir = lookup(c.s, abs(c.s, dest))?.t === 'd';
  if (srcs.length > 1 && !destIsDir) return c.err(`mv: target ${q(dest)} is not a directory\n`), 1;
  let st = 0;
  for (const src of srcs) {
    const sp = abs(c.s, src);
    if (!lookup(c.s, sp, false)) {
      c.err(`mv: cannot stat ${q(src)}: No such file or directory\n`);
      st = 1;
      continue;
    }
    const to = destFor(c, 'mv', src, dest);
    if (to === null) {
      st = 1;
      continue;
    }
    if (to === sp) {
      c.err(`mv: ${q(src)} and ${q(dest)} are the same file\n`);
      st = 1;
      continue;
    }
    if (to.startsWith(`${sp}/`)) {
      c.err(`mv: cannot move ${q(src)} to a subdirectory of itself, ${q(dest)}\n`);
      st = 1;
      continue;
    }
    if (!canWriteDir(c, parentOf(sp)) || !canWriteDir(c, parentOf(to))) {
      c.err(`mv: cannot move ${q(src)} to ${q(dest)}: Permission denied\n`);
      st = 1;
      continue;
    }
    if (lookup(c.s, to, false)) removeTree(c.s, to);
    moveTree(c.s, sp, to);
  }
  return st;
};

const ln: Command = (c) => {
  const { flags, pos } = opts(c.args);
  if (!flags.has('-s')) return c.err('ln: only symbolic links (ln -s) exist in this simulator\n'), 1;
  if (pos.length < 2) return c.err('ln: missing file operand\n'), 1;
  const [target, link] = pos as [string, string];
  let lp = abs(c.s, link);
  if (lookup(c.s, lp)?.t === 'd') lp = join(lp, baseOf(target));
  if (lookup(c.s, lp, false)) return c.err(`ln: failed to create symbolic link ${q(link)}: File exists\n`), 1;
  if (lookup(c.s, parentOf(lp))?.t !== 'd') return c.err(`ln: failed to create symbolic link ${q(link)}: No such file or directory\n`), 1;
  c.s.nodes[lp] = { t: 'l', to: target };
  return 0;
};

const readlink: Command = (c) => {
  const f = opts(c.args).pos[0];
  const n = f ? lookup(c.s, abs(c.s, f), false) : undefined;
  if (!n || n.t !== 'l') return 1;
  c.out(`${n.to}\n`);
  return 0;
};

const realpath: Command = (c) => {
  let st = 0;
  for (const f of opts(c.args).pos) {
    if (!lookup(c.s, abs(c.s, f))) {
      c.err(`realpath: ${f}: No such file or directory\n`);
      st = 1;
    } else c.out(`${resolveLinks(c.s, abs(c.s, f))}\n`);
  }
  return st;
};

const basename: Command = (c) => {
  const [p = '', suffix] = c.args;
  let b = baseOf(normalize(p));
  if (suffix && b.endsWith(suffix) && b !== suffix) b = b.slice(0, -suffix.length);
  c.out(`${b}\n`);
  return 0;
};
const dirname: Command = (c) => (c.out(`${/^(.*[^/])\/+[^/]+\/*$/.exec(c.args[0] ?? '')?.[1] ?? (c.args[0]?.startsWith('/') ? '/' : '.')}\n`), 0);

// chmod ------------------------------------------------------------------------------------------------------------

function applyMode(spec: string, old: number, isDirNode: boolean): number | null {
  if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8);
  let mode = old;
  for (const clause of spec.split(',')) {
    const m = /^([ugoa]*)([-+=])([rwxXst]*)$/.exec(clause);
    if (!m) return null;
    // without a letter the umask (022) applies: `chmod +w` changes only the owner
    const who = m[1] || 'a';
    const masked = m[1] ? 0 : 0o022;
    const op = m[2] as string;
    let bits = 0;
    for (const ch of m[3] as string) bits |= ch === 'r' ? 4 : ch === 'w' ? 2 : ch === 'x' ? 1 : ch === 'X' ? (isDirNode || old & 0o111 ? 1 : 0) : 0;
    for (const [letter, shift] of [['u', 6], ['g', 3], ['o', 0]] as const) {
      if (!(who.includes(letter) || who.includes('a'))) continue;
      const mask = 7 << shift;
      const val = (bits << shift) & ~masked;
      if (op === '+') mode |= val;
      else if (op === '-') mode &= ~val;
      else mode = (mode & ~mask) | val;
    }
  }
  return mode;
}

const chmod: Command = (c) => {
  let recursive = false;
  let spec: string | undefined;
  const targets: string[] = [];
  for (const a of c.args) {
    if (a === '-R' || a === '--recursive') recursive = true;
    else if (a === '-v' || a === '-c' || a === '-f') continue;
    else if (spec === undefined) spec = a;
    else targets.push(a);
  }
  if (!spec) return c.err('chmod: missing operand\n'), 1;
  if (targets.length === 0) return c.err(`chmod: missing operand after ${q(spec)}\n`), 1;
  let st = 0;
  for (const t of targets) {
    const p = abs(c.s, t);
    if (!lookup(c.s, p)) {
      c.err(`chmod: cannot access ${q(t)}: No such file or directory\n`);
      st = 1;
      continue;
    }
    const real = resolveLinks(c.s, p);
    for (const x of recursive ? walk(c.s, real) : [real]) {
      const node = c.s.nodes[x];
      if (!node || node.t === 'l') continue;
      const next = applyMode(spec, node.m, node.t === 'd');
      if (next === null) return c.err(`chmod: invalid mode: ${q(spec)}\n`), 1;
      node.m = next;
    }
  }
  return st;
};

const stat: Command = (c) => {
  const { vals, pos } = opts(c.args, ['-c', '--format']);
  const fmt = vals['-c'] ?? vals['--format'];
  let st = 0;
  for (const f of pos) {
    const n = lookup(c.s, abs(c.s, f), false);
    if (!n) {
      c.err(`stat: cannot statx ${q(f)}: No such file or directory\n`);
      st = 1;
      continue;
    }
    const mode = n.t === 'l' ? 0o777 : n.m;
    const kind = n.t === 'd' ? 'd' : n.t === 'l' ? 'l' : '-';
    const size = n.t === 'f' ? byteLength(n.c) : n.t === 'd' ? 4096 : n.to.length;
    if (fmt) {
      c.out(
        fmt
          .replace(/%a/g, mode.toString(8))
          .replace(/%A/g, kind + modeString(mode))
          .replace(/%n/g, f)
          .replace(/%s/g, String(size))
          .replace(/%[UG]/g, c.s.user)
          .replace(/%F/g, n.t === 'd' ? 'directory' : n.t === 'l' ? 'symbolic link' : size === 0 ? 'regular empty file' : 'regular file') + '\n',
      );
    } else {
      c.out(`  File: ${f}\n  Size: ${size}\tAccess: (${mode.toString(8).padStart(4, '0')}/${kind}${modeString(mode)})  Uid: ${c.s.user}\n`);
    }
  }
  return st;
};

const byteLength = (t: string) => new TextEncoder().encode(t).length;

// ls ---------------------------------------------------------------------------------------------------------------

const ls: Command = (c) => {
  const { flags, pos } = opts(c.args);
  const long = flags.has('-l');
  const all = flags.has('-a');
  const almost = flags.has('-A');
  const oneCol = flags.has('-1') || long;
  const targets = pos.length ? pos : ['.'];
  let st = 0;
  const size = (n: FsNode) => (n.t === 'f' ? byteLength(n.c) : n.t === 'd' ? 4096 : n.to.length);
  const row = (path: string, shown: string): string => {
    const n = lookup(c.s, path, false) as FsNode;
    if (!long) return shown + (flags.has('-F') && n.t === 'd' ? '/' : '');
    const mode = n.t === 'l' ? 0o777 : n.m;
    const kind = n.t === 'd' ? 'd' : n.t === 'l' ? 'l' : '-';
    return `${kind}${modeString(mode)} 1 ${c.s.user} ${c.s.user} ${String(size(n)).padStart(5)} Dec 21 08:00 ${shown}${n.t === 'l' ? ` -> ${n.to}` : ''}`;
  };
  const files: string[] = [];
  const dirs: string[] = [];
  for (const t of targets) {
    const n = lookup(c.s, abs(c.s, t));
    if (!n) {
      c.err(`ls: cannot access ${q(t)}: No such file or directory\n`);
      st = 2;
    } else if (n.t === 'd' && !flags.has('-d')) dirs.push(t);
    else files.push(t);
  }
  const blocks: string[] = [];
  const sep = oneCol ? '\n' : '  ';
  if (files.length) blocks.push(files.sort(compareNames).map((f) => row(abs(c.s, f), f)).join(sep));
  for (const d of dirs) {
    const p = resolveLinks(c.s, abs(c.s, d));
    const node = c.s.nodes[p] as FsNode;
    if (node.t === 'd' && !(node.m & R)) {
      c.err(`ls: cannot open directory ${q(d)}: Permission denied\n`);
      st = 2;
      continue;
    }
    const names = children(c.s, p).filter((n) => all || almost || !n.startsWith('.'));
    const shown = all ? ['.', '..', ...names] : names;
    const pathOf = (n: string) => (n === '.' ? p : n === '..' ? parentOf(p) : join(p, n));
    const total = names.reduce((sum, n) => {
      const x = c.s.nodes[join(p, n)] as FsNode;
      return sum + (x.t === 'f' ? Math.ceil(byteLength(x.c) / 4096) * 4 : x.t === 'd' ? 4 : 0);
    }, 0);
    const body = shown.map((n) => row(pathOf(n), n)).join(sep);
    const text = long ? `total ${total}${body ? `\n${body}` : ''}` : body;
    blocks.push(targets.length > 1 || files.length ? `${d}:\n${text}` : text);
  }
  const text = blocks.filter((b) => b !== '').join('\n\n');
  if (text) c.out(`${text}\n`);
  return st;
};

// text filters -----------------------------------------------------------------------------------------------------

const head: Command = (c) => {
  const { vals, pos } = opts(c.args, ['-n', '-c']);
  const n = Number(vals['-n'] ?? 10);
  const { text, bad } = input(c, 'head', pos);
  if (vals['-c'] !== undefined) c.out(text.slice(0, Number(vals['-c'])));
  else c.out(joinLines(lines(text).slice(0, n < 0 ? Math.max(0, lines(text).length + n) : n)));
  return bad ? 1 : 0;
};

const tail: Command = (c) => {
  const { vals, pos } = opts(c.args, ['-n']);
  const spec = vals['-n'] ?? '10';
  const { text, bad } = input(c, 'tail', pos);
  const l = lines(text);
  c.out(joinLines(spec.startsWith('+') ? l.slice(Number(spec.slice(1)) - 1) : l.slice(Math.max(0, l.length - Number(spec)))));
  return bad ? 1 : 0;
};

const wc: Command = (c) => {
  const { flags, pos } = opts(c.args);
  const pick = ['-l', '-w', '-c'].filter((f) => flags.has(f));
  const cols = pick.length ? pick : ['-l', '-w', '-c'];
  const rows: Array<{ name: string; nums: number[] }> = [];
  let bad = false;
  const count = (text: string) => cols.map((f) => (f === '-l' ? (text.match(/\n/g) ?? []).length : f === '-w' ? text.split(/\s+/).filter(Boolean).length : byteLength(text)));
  if (pos.length === 0) rows.push({ name: '', nums: count(c.stdin ?? '') });
  for (const f of pos) {
    const t = readOrErr(c, 'wc', f);
    if (t === null) bad = true;
    else rows.push({ name: f, nums: count(t) });
  }
  if (rows.length > 1) rows.push({ name: 'total', nums: cols.map((_, i) => rows.reduce((a, r) => a + (r.nums[i] as number), 0)) });
  const width = cols.length === 1 && rows.length === 1 ? 0 : Math.max(...rows.flatMap((r) => r.nums.map((n) => String(n).length)), 1);
  for (const r of rows) c.out(`${r.nums.map((n) => String(n).padStart(width)).join(' ')}${r.name ? ` ${r.name}` : ''}\n`);
  return bad ? 1 : 0;
};

const sort: Command = (c) => {
  const { flags, vals, pos } = opts(c.args, ['-k', '-t']);
  if (c.args.filter((a) => /^-[a-z]*k/.test(a)).length > 1) return c.err('sort: only one -k key is available in this simulator\n'), 2;
  const { text, bad } = input(c, 'sort', pos);
  const sep = vals['-t'];
  const key = vals['-k'] ? Number(vals['-k'].split(/[,.]/)[0]) : 0;
  const numeric = flags.has('-n') || (vals['-k'] ?? '').includes('n');
  const fold = flags.has('-f');
  const field = (l: string) => (key ? ((sep !== undefined ? l.split(sep) : l.trim().split(/\s+/))[key - 1] ?? '') : l);
  const num = (v: string) => {
    const m = /^\s*(-?\d+(\.\d+)?)/.exec(v);
    return m ? Number(m[1]) : 0;
  };
  let l = lines(text);
  l.sort((a, b) => {
    const x = field(a);
    const y = field(b);
    let r = numeric ? num(x) - num(y) : (fold ? x.toLowerCase() : x) < (fold ? y.toLowerCase() : y) ? -1 : (fold ? x.toLowerCase() : x) > (fold ? y.toLowerCase() : y) ? 1 : 0;
    if (r === 0) r = a < b ? -1 : a > b ? 1 : 0;
    return flags.has('-r') ? -r : r;
  });
  if (flags.has('-u')) l = l.filter((v, i) => i === 0 || field(v) !== field(l[i - 1] as string));
  c.out(joinLines(l));
  return bad ? 1 : 0;
};

const uniq: Command = (c) => {
  const { flags, pos } = opts(c.args);
  const { text, bad } = input(c, 'uniq', pos);
  const groups: Array<{ l: string; n: number }> = [];
  for (const l of lines(text)) {
    const g = groups[groups.length - 1];
    if (g && g.l === l) g.n++;
    else groups.push({ l, n: 1 });
  }
  const shown = groups.filter((g) => (flags.has('-d') ? g.n > 1 : flags.has('-u') ? g.n === 1 : true));
  c.out(joinLines(shown.map((g) => (flags.has('-c') ? `${String(g.n).padStart(7)} ${g.l}` : g.l))));
  return bad ? 1 : 0;
};

function ranges(spec: string): (i: number) => boolean {
  const parts = spec.split(',').map((p) => {
    const m = /^(\d*)(-?)(\d*)$/.exec(p);
    const a = m?.[1] ? Number(m[1]) : 1;
    const b = m?.[2] ? (m[3] ? Number(m[3]) : Infinity) : m?.[1] ? a : 1;
    return [a, b] as const;
  });
  return (i) => parts.some(([a, b]) => i >= a && i <= b);
}

const cut: Command = (c) => {
  const { vals, flags, pos } = opts(c.args, ['-d', '-f', '-c']);
  const { text, bad } = input(c, 'cut', pos);
  if (vals['-f'] === undefined && vals['-c'] === undefined) return c.err('cut: you must specify a list of bytes, characters, or fields\n'), 1;
  const d = vals['-d'] ?? '\t';
  const out = lines(text).map((l) => {
    if (vals['-c'] !== undefined) {
      const keep = ranges(vals['-c']);
      return [...l].filter((_, i) => keep(i + 1)).join('');
    }
    const keep = ranges(vals['-f'] as string);
    if (!l.includes(d)) return flags.has('-s') ? null : l;
    return l.split(d).filter((_, i) => keep(i + 1)).join(d);
  });
  c.out(joinLines(out.filter((x): x is string => x !== null)));
  return bad ? 1 : 0;
};

function setOf(spec: string): string[] {
  const out: string[] = [];
  const s = spec.replace(/\[:upper:\]/g, 'A-Z').replace(/\[:lower:\]/g, 'a-z').replace(/\[:digit:\]/g, '0-9').replace(/\[:space:\]/g, ' \t\n');
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === 'n') {
      out.push('\n');
      i++;
    } else if (s[i + 1] === '-' && i + 2 < s.length) {
      for (let code = (s[i] as string).charCodeAt(0); code <= s.charCodeAt(i + 2); code++) out.push(String.fromCharCode(code));
      i += 2;
    } else out.push(s[i] as string);
  }
  return out;
}

const tr: Command = (c) => {
  const { flags, pos } = opts(c.args);
  const [a, b] = pos;
  if (!a) return c.err('tr: missing operand\n'), 1;
  let text = c.stdin ?? '';
  const from = setOf(a);
  if (flags.has('-d')) text = [...text].filter((ch) => !from.includes(ch)).join('');
  else {
    const to = setOf(b ?? '');
    if (b === undefined) return c.err(`tr: missing operand after ${q(a)}\n`), 1;
    text = [...text].map((ch) => {
      const i = from.indexOf(ch);
      return i === -1 ? ch : (to[Math.min(i, to.length - 1)] ?? ch);
    }).join('');
    if (flags.has('-s')) text = text.replace(/(.)\1+/gs, (m, ch: string) => (to.includes(ch) ? ch : m));
  }
  c.out(text);
  return 0;
};

// grep -------------------------------------------------------------------------------------------------------------

const grep: Command = (c) => {
  const { flags, vals, pos } = opts(c.args, ['-e', '-m', '--include']);
  const pattern = vals['-e'] ?? pos.shift();
  if (pattern === undefined) return c.err('Usage: grep [OPTION]... PATTERNS [FILE]...\n'), 2;
  let re: RegExp;
  try {
    let src = flags.has('-F') ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : flags.has('-E') || flags.has('-P') ? pattern : breToJs(pattern);
    if (flags.has('-w')) src = `\\b(?:${src})\\b`;
    re = new RegExp(src, flags.has('-i') ? 'i' : '');
  } catch {
    return c.err(`grep: Invalid regular expression\n`), 2;
  }
  const recursive = flags.has('-r') || flags.has('-R');
  let files = pos;
  if (recursive && files.length === 0) files = ['.'];
  const targets: Array<{ show: string; text: string }> = [];
  let status = 1;
  let errored = false;
  if (files.length === 0) targets.push({ show: '(standard input)', text: c.stdin ?? '' });
  for (const f of files) {
    const p = abs(c.s, f);
    const n = lookup(c.s, p);
    if (n?.t === 'd' && recursive) {
      const inc = vals['--include'] ? globToRegExp(vals['--include']) : null;
      for (const x of walk(c.s, resolveLinks(c.s, p))) {
        const fn = c.s.nodes[x];
        if (!isFile(fn) || (inc && !inc.test(baseOf(x)))) continue;
        if (!(fn.m & R)) {
          c.err(`grep: ${f === '.' ? x.replace(`${c.s.cwd}/`, '') : x}: Permission denied\n`);
          errored = true;
          continue;
        }
        const rel = f === '.' ? x.slice(c.s.cwd.length + 1) : f.replace(/\/$/, '') + x.slice(resolveLinks(c.s, p).length);
        targets.push({ show: rel, text: fn.c });
      }
    } else {
      const t = readOrErr(c, 'grep', f);
      if (t === null) errored = true;
      else targets.push({ show: f, text: t });
    }
  }
  const prefix = (targets.length > 1 || recursive) && !flags.has('-h');
  for (const tg of targets) {
    let count = 0;
    const out: string[] = [];
    lines(tg.text).forEach((line, i) => {
      const hit = re.test(line);
      if (hit === flags.has('-v')) return;
      count++;
      if (flags.has('-o') && !flags.has('-v')) {
        for (const m of line.matchAll(new RegExp(re.source, `g${re.flags}`))) if (m[0]) out.push(`${prefix ? `${tg.show}:` : ''}${m[0]}`);
      } else out.push(`${prefix ? `${tg.show}:` : ''}${flags.has('-n') ? `${i + 1}:` : ''}${line}`);
    });
    if (count > 0) status = 0;
    if (flags.has('-l')) {
      if (count > 0) c.out(`${tg.show}\n`);
    } else if (flags.has('-c')) c.out(`${prefix ? `${tg.show}:` : ''}${count}\n`);
    else if (!flags.has('-q')) c.out(joinLines(vals['-m'] ? out.slice(0, Number(vals['-m'])) : out));
  }
  return errored ? 2 : status;
};

// find -------------------------------------------------------------------------------------------------------------

const find: Command = (c) => {
  const a = [...c.args];
  const starts: string[] = [];
  while (a[0] && !a[0].startsWith('-') && a[0] !== '!') starts.push(a.shift() as string);
  if (starts.length === 0) starts.push('.');
  let name: RegExp | null = null;
  let type: string | null = null;
  let maxdepth = Infinity;
  let mindepth = 0;
  let empty = false;
  let perm: number | null = null;
  let negName = false;
  for (let i = 0; i < a.length; i++) {
    const f = a[i];
    if (f === '-name' || f === '-iname') name = new RegExp(globToRegExp((a[++i] as string) ?? '').source, f === '-iname' ? 'is' : 's');
    else if (f === '!' && a[i + 1] === '-name') {
      negName = true;
    } else if (f === '-type') type = a[++i] ?? null;
    else if (f === '-maxdepth') maxdepth = Number(a[++i]);
    else if (f === '-mindepth') mindepth = Number(a[++i]);
    else if (f === '-empty') empty = true;
    else if (f === '-perm') perm = parseInt((a[++i] ?? '0').replace(/^[-/]/, ''), 8);
    else if (f === '-print') continue;
    else return c.err(`find: unknown predicate ${q(f ?? '')} (this simulator knows -name -iname -type -maxdepth -mindepth -empty -perm)\n`), 1;
  }
  let st = 0;
  for (const s of starts) {
    const p = abs(c.s, s);
    if (!lookup(c.s, p, false)) {
      c.err(`find: ${q(s)}: No such file or directory\n`);
      st = 1;
      continue;
    }
    const root = normalize(p);
    for (const x of walk(c.s, root)) {
      const depth = x === root ? 0 : x.slice(root.length).split('/').length - 1;
      if (depth > maxdepth || depth < mindepth) continue;
      const n = c.s.nodes[x] as FsNode;
      if (type && !((type === 'f' && n.t === 'f') || (type === 'd' && n.t === 'd') || (type === 'l' && n.t === 'l'))) continue;
      if (name && name.test(baseOf(x)) === negName) continue;
      if (empty && !(n.t === 'f' ? n.c === '' : n.t === 'd' ? children(c.s, x).length === 0 : false)) continue;
      if (perm !== null && (n.t === 'l' || n.m !== perm)) continue;
      const shown = x === root ? s : s === '.' ? `./${x.slice(root.length + 1)}` : `${s.replace(/\/$/, '')}${x.slice(root.length)}`;
      c.out(`${shown}\n`);
    }
  }
  return st;
};

// misc -------------------------------------------------------------------------------------------------------------

const testCmd = (bracket: boolean): Command => (c) => {
  let a = [...c.args];
  if (bracket) {
    if (a[a.length - 1] !== ']') return c.err("bash: [: missing `]'\n"), 2;
    a = a.slice(0, -1);
  }
  let neg = false;
  if (a[0] === '!') {
    neg = true;
    a = a.slice(1);
  }
  let r: boolean;
  const node = (p: string) => lookup(c.s, abs(c.s, p));
  if (a.length === 0) r = false;
  else if (a.length === 1) r = a[0] !== '';
  else if (a.length === 2) {
    const [op, v] = a as [string, string];
    const n = node(v);
    r =
      op === '-e' ? !!n
      : op === '-f' ? isFile(n)
      : op === '-d' ? isDir(n)
      : op === '-L' ? lookup(c.s, abs(c.s, v), false)?.t === 'l'
      : op === '-r' ? !!n && n.t !== 'l' && (n.m & R) !== 0
      : op === '-w' ? !!n && n.t !== 'l' && (n.m & W) !== 0
      : op === '-x' ? !!n && n.t !== 'l' && (n.m & X) !== 0
      : op === '-s' ? isFile(n) && n.c !== ''
      : op === '-z' ? v === ''
      : op === '-n' ? v !== ''
      : false;
  } else {
    const [x, op, y] = a as [string, string, string];
    const nx = Number(x);
    const ny = Number(y);
    r =
      op === '=' || op === '==' ? x === y
      : op === '!=' ? x !== y
      : op === '-eq' ? nx === ny
      : op === '-ne' ? nx !== ny
      : op === '-lt' ? nx < ny
      : op === '-le' ? nx <= ny
      : op === '-gt' ? nx > ny
      : op === '-ge' ? nx >= ny
      : false;
  }
  return r !== neg ? 0 : 1;
};

const env: Command = (c) => {
  for (const k of [...c.s.exported].sort()) if (c.s.env[k] !== undefined) c.out(`${k}=${c.s.env[k]}\n`);
  return 0;
};

const exportCmd: Command = (c) => {
  for (const a of c.args) {
    const i = a.indexOf('=');
    const name = i > 0 ? a.slice(0, i) : a;
    if (!/^[A-Za-z_]\w*$/.test(name)) continue;
    if (i > 0) c.s.env[name] = a.slice(i + 1);
    if (!c.s.exported.includes(name)) c.s.exported.push(name);
  }
  return 0;
};

const unset: Command = (c) => {
  for (const a of c.args) {
    delete c.s.env[a];
    c.s.exported = c.s.exported.filter((n) => n !== a);
  }
  return 0;
};

const tee: Command = (c) => {
  const { flags, pos } = opts(c.args);
  const text = c.stdin ?? '';
  for (const f of pos) {
    const p = abs(c.s, f);
    const old = lookup(c.s, p);
    if (!canWriteDir(c, parentOf(p)) && !old) return c.err(`tee: ${f}: Permission denied\n`), 1;
    if (old && old.t === 'f' && !(old.m & W)) return c.err(`tee: ${f}: Permission denied\n`), 1;
    putFile(c.s, p, (flags.has('-a') && isFile(old) ? old.c : '') + text);
  }
  c.out(text);
  return 0;
};

const xargs: Command = (c) => {
  // options of xargs itself come first; everything from the command name on belongs to the command
  const first = c.args.findIndex((a) => !a.startsWith('-'));
  const opt = c.args.slice(0, first === -1 ? undefined : first).find((a) => a !== '-r');
  if (opt) return c.err(`xargs: ${opt} is not available in this simulator\n`), 1;
  const base = first === -1 ? ['echo'] : c.args.slice(first);
  const items = (c.stdin ?? '').split(/\s+/).filter(Boolean);
  if (items.length === 0 && !c.args.includes('-r')) return 0;
  const res = c.exec([...base, ...items], null);
  c.out(res.stdout);
  return res.status;
};

const which: Command = (c) => {
  let st = 0;
  for (const a of c.args) {
    if (COMMANDS[a] && !BUILTIN_ONLY.has(a)) c.out(`/usr/bin/${a}\n`);
    else st = 1;
  }
  return st;
};

const whoami: Command = (c) => (c.out(`${c.s.user}\n`), 0);
const trueCmd: Command = () => 0;
const falseCmd: Command = () => 1;
const help: Command = (c) => {
  c.out(`Commands in this simulator:\n${Object.keys(COMMANDS).sort().join('  ')}\nAlso: pipes |, redirects > >> < 2>, && || ;, $VAR, $(...), globs, for and if.\n`);
  return 0;
};

const bash: Command = (c) => {
  const { vals, pos } = opts(c.args, ['-c']);
  if (vals['-c'] !== undefined) return c.script(vals['-c'], pos.slice(1)); // the first word after the text is $0
  const f = pos[0];
  if (!f) return 0;
  const t = readOrErr(c, 'bash', f);
  return t === null ? 127 : c.script(t, pos.slice(1));
};

const source: Command = (c) => {
  const f = c.args[0];
  if (!f) return c.err('bash: source: filename argument required\n'), 2;
  const t = readOrErr(c, 'bash', f);
  return t === null ? 1 : c.script(t, c.args.slice(1), true);
};

const exit: Command = (c) => {
  c.s.status = Number(c.args[0] ?? c.s.status) || 0;
  return c.s.status;
};

export const COMMANDS: Record<string, Command> = {
  pwd, cd, echo, printf, cat, touch, mkdir, rm, cp, mv, ln, readlink, realpath, basename, dirname, chmod, stat, ls, head, tail, wc, sort, uniq, cut, tr, grep, find,
  test: testCmd(false), '[': testCmd(true), env, printenv: env, export: exportCmd, unset, tee, xargs, which, whoami, true: trueCmd, false: falseCmd, ':': trueCmd, help, bash, sh: bash, source, '.': source, exit,
  sed, awk, curl, dig, ipcalc, ssh, 'ssh-keygen': sshKeygen,
};
/** commands that exist only inside the shell (no file in /usr/bin) */
const BUILTIN_ONLY = new Set(['cd', 'export', 'unset', 'source', '.', 'exit', 'help', ':', 'echo', 'pwd', 'printf', 'test', '[', 'true', 'false']);

/** Tools a lesson talks about that this simulator does not run: an honest message instead of "command not found". */
export const NOT_SIMULATED: Record<string, string> = {
  jq: 'jq is not part of the mini-terminal (the lesson shows its output).',
  scp: 'scp needs a second machine: there is none in this simulator.',
  ps: 'ps is not simulated (there are no real processes here).',
  kill: 'kill is not simulated (there are no real processes here).',
  top: 'top is not simulated (there are no real processes here).',
  sudo: 'there is no root in this simulator: you are the only user.',
  crontab: 'crontab is not simulated (no scheduler runs here).',
  systemctl: 'systemctl is not simulated (no services run here).',
  ping: 'ping needs a network: there is none in this simulator.',
  nslookup: 'nslookup needs a network: there is none in this simulator.',
  set: 'shell options (set -e, pipefail) are not simulated: every command runs, and a pipe returns the status of its last command.',
  git: 'git lives in the Git simulator, not in this terminal.',
  python: 'python is not part of the mini-terminal.',
  python3: 'python is not part of the mini-terminal.',
  vim: 'interactive editors are not available: write files with echo, printf and >.',
  nano: 'interactive editors are not available: write files with echo, printf and >.',
  vi: 'interactive editors are not available: write files with echo, printf and >.',
};
