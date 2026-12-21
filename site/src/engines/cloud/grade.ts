import { SEVERITY_ORDER, type Analysis, type Severity } from './types';

/** One check of a cloud problem. All checks of a problem must pass; each carries a Hebrew hint shown only when it fails. */
export type CloudCheck = { hint_he?: string } & (
  | { type: 'no_finding'; rule?: string; /** default `high`: nothing at this severity or worse */ min_severity?: Severity }
  | { type: 'has_finding'; rule: string }
  | { type: 'decision'; request: string; expect: 'allow' | 'deny' | 'explicit-deny' | 'implicit-deny' }
  | {
      type: 'fact';
      path: string | string[];
      equals?: unknown;
      gte?: number;
      lte?: number;
      gt?: number;
      lt?: number;
      includes?: unknown;
      not_includes?: unknown;
      exists?: boolean;
    }
  | { type: 'resource_attr'; resource: string; attr: string; equals?: unknown; exists?: boolean; includes?: unknown }
  | { type: 'file_contains'; file: string; text: string; regex?: boolean; negate?: boolean }
);

export interface CheckItem {
  ok: boolean;
  label_he: string;
  hint_he?: string;
}

export interface CloudVerdict {
  passed: boolean;
  items: CheckItem[];
}

export const CLOUD_CHECK_TYPES = ['no_finding', 'has_finding', 'decision', 'fact', 'resource_attr', 'file_contains'] as const;
/** parameters each check type needs (the Python CI validates problem files against this table) */
export const CLOUD_CHECK_PARAMS: Record<string, string[]> = {
  no_finding: [],
  has_finding: ['rule'],
  decision: ['request', 'expect'],
  fact: ['path'],
  resource_attr: ['resource', 'attr'],
  file_contains: ['file', 'text'],
};

function dig(root: unknown, path: string[]): unknown {
  let cur = root;
  for (const seg of path) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const show = (v: unknown) => (typeof v === 'string' ? `"${v}"` : JSON.stringify(v));

function item(ok: boolean, label_he: string, hint?: string): CheckItem {
  return { ok, label_he, ...(hint ? { hint_he: hint } : {}) };
}

/** Grade the final state of a session: the analysis of its files and the files themselves. */
export function grade(analysis: Analysis, files: Record<string, string>, checks: CloudCheck[]): CloudVerdict {
  const items: CheckItem[] = [];
  const errors = analysis.findings.filter((f) => f.severity === 'error');
  items.push(item(errors.length === 0 && analysis.parsed, 'הקבצים נקראים בלי שגיאות', errors[0]?.message_he));
  for (const c of checks) {
    const hint = c.hint_he;
    switch (c.type) {
      case 'no_finding': {
        const min = SEVERITY_ORDER[c.min_severity ?? 'high'];
        const bad = analysis.findings.filter((f) => f.severity !== 'error' && SEVERITY_ORDER[f.severity] <= min && (!c.rule || f.rule === c.rule));
        items.push(item(bad.length === 0 && analysis.parsed, c.rule ? `אין ממצא מסוג ${c.rule}` : `אין ממצאים ברמה ${c.min_severity ?? 'high'} ומעלה`, hint ?? bad[0]?.message_he));
        break;
      }
      case 'has_finding':
        items.push(item(analysis.findings.some((f) => f.rule === c.rule), `הבדיקה מזהה ${c.rule}`, hint));
        break;
      case 'decision': {
        const got = (analysis.facts.decisions as Record<string, string> | undefined)?.[c.request];
        const ok = got !== undefined && (c.expect === 'deny' ? got !== 'allow' : got === c.expect);
        items.push(item(ok, `בקשה ${c.request}: ${c.expect === 'allow' ? 'מותרת' : c.expect === 'deny' ? 'נדחית' : c.expect === 'explicit-deny' ? 'נדחית במפורש' : 'נדחית כברירת מחדל'}`, hint));
        break;
      }
      case 'fact': {
        const path = Array.isArray(c.path) ? c.path : c.path.split('.');
        const v = dig(analysis.facts, path);
        const label = Array.isArray(c.path) ? c.path.join('.') : c.path;
        let ok = true;
        const parts: string[] = [];
        if ('exists' in c && c.exists !== undefined) {
          ok &&= (v !== undefined) === c.exists;
          parts.push(c.exists ? 'קיים' : 'לא קיים');
        }
        if ('equals' in c) {
          ok &&= eq(v, c.equals);
          parts.push(`שווה ל-${show(c.equals)}`);
        }
        if (c.gte !== undefined) {
          ok &&= typeof v === 'number' && v >= c.gte;
          parts.push(`לפחות ${c.gte}`);
        }
        if (c.lte !== undefined) {
          ok &&= typeof v === 'number' && v <= c.lte;
          parts.push(`לכל היותר ${c.lte}`);
        }
        if (c.gt !== undefined) {
          ok &&= typeof v === 'number' && v > c.gt;
          parts.push(`יותר מ-${c.gt}`);
        }
        if (c.lt !== undefined) {
          ok &&= typeof v === 'number' && v < c.lt;
          parts.push(`פחות מ-${c.lt}`);
        }
        if ('includes' in c) {
          ok &&= Array.isArray(v) && v.some((x) => eq(x, c.includes));
          parts.push(`כולל ${show(c.includes)}`);
        }
        if ('not_includes' in c) {
          ok &&= !(Array.isArray(v) && v.some((x) => eq(x, c.not_includes)));
          parts.push(`לא כולל ${show(c.not_includes)}`);
        }
        items.push(item(ok, `${label}: ${parts.join(', ')}`, hint));
        break;
      }
      case 'resource_attr': {
        const res = (analysis.facts.resources as Record<string, Record<string, unknown>> | undefined)?.[c.resource];
        const v = res?.[c.attr];
        let ok = res !== undefined;
        const parts: string[] = [];
        if (c.exists !== undefined) {
          ok &&= (v !== undefined) === c.exists;
          parts.push(c.exists ? 'קיים' : 'לא קיים');
        }
        if ('equals' in c) {
          ok &&= eq(v, c.equals);
          parts.push(`שווה ל-${show(c.equals)}`);
        }
        if ('includes' in c) {
          ok &&= Array.isArray(v) && v.some((x) => eq(x, c.includes));
          parts.push(`כולל ${show(c.includes)}`);
        }
        items.push(item(ok, `${c.resource} ← ${c.attr}: ${parts.join(', ')}`, hint));
        break;
      }
      case 'file_contains': {
        const text = files[c.file] ?? '';
        const has = c.regex ? new RegExp(c.text, 'm').test(text) : text.includes(c.text);
        items.push(item(c.negate ? !has : has, `${c.file} ${c.negate ? 'לא מכיל' : 'מכיל'} ${c.text}`, hint));
        break;
      }
    }
  }
  return { passed: items.every((i) => i.ok), items };
}
