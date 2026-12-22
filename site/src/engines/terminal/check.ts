import { abs, lookup, resolveLinks } from './fs';
import type { Session } from './types';

/**
 * Grading of terminal problems: what counts is the filesystem and the output the learner ends up with, not the
 * exact commands (`used` / `not_used` are the exception, for problems about a specific tool).
 */

export type TerminalCheck = { type: string; hint_he?: string } & Record<string, unknown>;

export interface CheckItem {
  ok: boolean;
  label_he: string;
  hint_he: string | null;
}
export interface TerminalVerdict {
  passed: boolean;
  items: CheckItem[];
}

const str = (c: TerminalCheck, k: string): string => String(c[k] ?? '');
const norm = (t: string) => t.replace(/\r/g, '').replace(/\s+$/g, '');
const normLines = (t: string) => norm(t).split('\n').map((l) => l.trimEnd()).join('\n');

function evaluate(s: Session, c: TerminalCheck): { ok: boolean; label: string } {
  switch (c.type) {
    case 'file': {
      const path = str(c, 'path');
      const n = lookup(s, abs(s, path));
      const wantExists = c.exists !== false;
      if (!wantExists) return { ok: !n, label: `הקובץ ${path} לא קיים` };
      if (!n || n.t !== 'f') return { ok: false, label: `הקובץ ${path}` };
      let ok = true;
      if (c.content !== undefined) ok &&= normLines(n.c) === normLines(str(c, 'content'));
      if (c.contains !== undefined) ok &&= n.c.includes(str(c, 'contains'));
      if (c.not_contains !== undefined) ok &&= !n.c.includes(str(c, 'not_contains'));
      if (c.matches !== undefined) ok &&= new RegExp(str(c, 'matches'), 'm').test(n.c);
      if (c.lines !== undefined) ok &&= (n.c === '' ? 0 : norm(n.c).split('\n').length) === Number(c.lines);
      if (c.mode !== undefined) ok &&= (n.m & 0o7777).toString(8) === str(c, 'mode').replace(/^0+(?=\d)/, '');
      return { ok, label: `הקובץ ${path}` };
    }
    case 'dir': {
      const path = str(c, 'path');
      const n = lookup(s, abs(s, path));
      const wantExists = c.exists !== false;
      if (!wantExists) return { ok: !n, label: `התיקייה ${path} לא קיימת` };
      let ok = !!n && n.t === 'd';
      if (ok && c.mode !== undefined && n && n.t === 'd') ok = (n.m & 0o7777).toString(8) === str(c, 'mode');
      return { ok, label: `התיקייה ${path}` };
    }
    case 'link': {
      const path = str(c, 'path');
      const n = lookup(s, abs(s, path), false);
      return { ok: !!n && n.t === 'l' && n.to === str(c, 'target'), label: `הקישור הסימבולי ${path}` };
    }
    case 'mode': {
      const path = str(c, 'path');
      const n = lookup(s, abs(s, path));
      const mode = n && n.t !== 'l' ? (n.m & 0o7777).toString(8) : '';
      return { ok: mode === str(c, 'mode'), label: `ההרשאות של ${path}` };
    }
    case 'cwd': {
      const want = abs(s, str(c, 'path'));
      let here = s.cwd;
      try {
        here = resolveLinks(s, here);
      } catch {
        /* keep */
      }
      return { ok: here === want, label: 'התיקייה הנוכחית' };
    }
    case 'env':
      return { ok: s.exported.includes(str(c, 'name')) && s.env[str(c, 'name')] === str(c, 'value'), label: `המשתנה ${str(c, 'name')}` };
    case 'output': {
      // some command of the session printed this on stdout (scope "last": only the last command)
      const pool = c.scope === 'last' ? s.log.slice(-1) : s.log;
      const ok = pool.some((e) => {
        const out = norm(e.stdout);
        if (c.equals !== undefined) return out === norm(str(c, 'equals'));
        if (c.lines !== undefined) return out === (c.lines as unknown[]).map(String).join('\n');
        if (c.contains !== undefined) return out.includes(str(c, 'contains'));
        if (c.matches !== undefined) return new RegExp(str(c, 'matches'), 'm').test(out);
        return false;
      });
      return { ok, label: 'הפלט שהמסוף הדפיס' };
    }
    case 'status':
      return { ok: s.status === Number(c.value ?? 0), label: 'קוד היציאה של הפקודה האחרונה' };
    case 'used': {
      const names = Array.isArray(c.commands) ? (c.commands as unknown[]).map(String) : [str(c, 'command')];
      return { ok: names.every((n) => s.used.includes(n)), label: `שימוש בפקודה ${names.join(' ו-')}` };
    }
    case 'not_used': {
      const names = Array.isArray(c.commands) ? (c.commands as unknown[]).map(String) : [str(c, 'command')];
      return { ok: names.every((n) => !s.used.includes(n)), label: `בלי הפקודה ${names.join(' ו-')}` };
    }
    default:
      return { ok: false, label: `בדיקה לא מוכרת: ${c.type}` };
  }
}

export const CHECK_TYPES = ['file', 'dir', 'link', 'mode', 'cwd', 'env', 'output', 'status', 'used', 'not_used'] as const;

export function grade(s: Session, checks: TerminalCheck[]): TerminalVerdict {
  const items = checks.map((c) => {
    const r = evaluate(s, c);
    return { ok: r.ok, label_he: r.label, hint_he: r.ok ? null : (c.hint_he ?? null) };
  });
  return { passed: items.length > 0 && items.every((i) => i.ok), items };
}
