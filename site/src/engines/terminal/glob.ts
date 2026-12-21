import { abs, children, join, lookup, parentOf } from './fs';
import type { Session } from './types';

/** Shell globbing: `*`, `?` and `[abc]`. In a pattern, a backslash escapes the next character. */

export const hasMeta = (pattern: string) => /(^|[^\\])[*?[]/.test(pattern);
export const unescape = (p: string) => p.replace(/\\(.)/g, '$1');

export function globToRegExp(pattern: string): RegExp {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i] as string;
    if (c === '\\' && i + 1 < pattern.length) {
      re += (pattern[++i] as string).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    } else if (c === '*') re += '.*';
    else if (c === '?') re += '.';
    else if (c === '[') {
      const end = pattern.indexOf(']', i + 2);
      if (end === -1) re += '\\[';
      else {
        let body = pattern.slice(i + 1, end);
        if (body.startsWith('!')) body = `^${body.slice(1)}`;
        re += `[${body.replace(/\\/g, '\\\\')}]`;
        i = end;
      }
    } else re += c.replace(/[.+^${}()|\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 's');
}

/** Expand one pattern against the filesystem. No match returns the pattern itself (bash default). */
export function expandGlob(s: Session, pattern: string): string[] {
  if (!hasMeta(pattern)) return [unescape(pattern)];
  const absolute = pattern.startsWith('/');
  const segs = pattern.split('/');
  const out: string[] = [];
  const rec = (baseAbs: string, shown: string, idx: number) => {
    if (idx === segs.length) {
      out.push(shown);
      return;
    }
    const seg = segs[idx] as string;
    if (seg === '') {
      rec(baseAbs, shown === '' ? '/' : shown, idx + 1);
      return;
    }
    const sep = shown === '' ? '' : shown === '/' ? '' : '/';
    if (!hasMeta(seg)) {
      const name = unescape(seg);
      const next = name === '..' ? parentOf(baseAbs) : name === '.' ? baseAbs : join(baseAbs, name);
      if (lookup(s, next)) rec(next, `${shown}${sep}${name}`, idx + 1);
      return;
    }
    const base = lookup(s, baseAbs);
    if (!base || base.t !== 'd') return;
    const re = globToRegExp(seg);
    for (const name of children(s, baseAbs)) {
      if (name.startsWith('.') && !seg.startsWith('.')) continue;
      if (!re.test(name)) continue;
      const next = join(baseAbs, name);
      if (idx < segs.length - 1 && lookup(s, next)?.t !== 'd') continue;
      rec(next, `${shown}${sep}${name}`, idx + 1);
    }
  };
  rec(absolute ? '/' : s.cwd, absolute ? '/' : '', absolute ? 1 : 0);
  void abs;
  return out.length ? out : [unescape(pattern)];
}

/** `{a,b,c}` and `{1..3}` on a bare word (one level, repeated until nothing is left). */
export function braceExpand(word: string): string[] {
  const open = word.indexOf('{');
  if (open === -1) return [word];
  let depth = 0;
  let close = -1;
  for (let i = open; i < word.length; i++) {
    if (word[i] === '{') depth++;
    else if (word[i] === '}') {
      depth--;
      if (depth === 0) {
        close = i;
        break;
      }
    }
  }
  if (close === -1) return [word];
  const inner = word.slice(open + 1, close);
  const pre = word.slice(0, open);
  const post = word.slice(close + 1);
  let items: string[] | null = null;
  const range = /^(-?\d+)\.\.(-?\d+)$/.exec(inner);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    items = [];
    for (let n = a; a <= b ? n <= b : n >= b; n += a <= b ? 1 : -1) items.push(String(n));
  } else {
    const parts: string[] = [];
    let cur = '';
    let d = 0;
    for (const ch of inner) {
      if (ch === '{') d++;
      if (ch === '}') d--;
      if (ch === ',' && d === 0) {
        parts.push(cur);
        cur = '';
      } else cur += ch;
    }
    parts.push(cur);
    if (parts.length > 1) items = parts;
  }
  if (!items) {
    const open = String.fromCharCode(1);
    const close = String.fromCharCode(2);
    return braceExpand(pre + open + inner + close + post).map((w) => w.split(open).join('{').split(close).join('}'));
  }
  return items.flatMap((it) => braceExpand(pre + it + post));
}
