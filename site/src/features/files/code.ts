/** Source text to coloured lines, with the Hebrew comments marked so they can be read right to left, or hidden. */
import { highlight, type Token } from '@/ui/highlight';
import { extOf, nameOf } from './model';

const HEBREW = /[\u0590-\u05ff]/;

export type Lang = 'python' | 'sql' | 'hash' | 'slash' | 'text';

export function langOf(path: string): Lang {
  const ext = extOf(path);
  const name = nameOf(path);
  if (ext === 'py') return 'python';
  if (ext === 'sql') return 'sql';
  if (ext === 'tf' || ext === 'hcl' || ext === 'tfvars') return 'slash';
  if (['yml', 'yaml', 'toml', 'sh', 'ps1', 'ini', 'cfg', 'example'].includes(ext) || name.startsWith('.') || name === 'Dockerfile' || name === 'CODEOWNERS' || /^requirements.*\.txt$/.test(name)) return 'hash';
  return 'text';
}

// comment (only at the start of a line or after a space, so a URL's "#anchor" stays text), then strings, then numbers
const HASH_RE = /((?<=^|\s)#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d+(?:\.\d+)*\b)/gm;
const SLASH_RE = /((?<=^|\s)(?:#|\/\/)[^\n]*)|("(?:[^"\\\n]|\\.)*")|(\b\d+(?:\.\d+)*\b)/gm;

function scan(source: string, re: RegExp): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const m of source.matchAll(re)) {
    if (m.index > last) out.push({ text: source.slice(last, m.index), kind: 'plain' });
    out.push({ text: m[0], kind: m[1] ? 'cm' : m[2] ? 'st' : 'nu' });
    last = m.index + m[0].length;
  }
  if (last < source.length) out.push({ text: source.slice(last), kind: 'plain' });
  return out;
}

export interface CodeLine {
  /** the line number in the file, so hiding comments does not renumber */
  n: number;
  tokens: Token[];
}

const isHebrewComment = (t: Token) => t.kind === 'cm' && HEBREW.test(t.text);

export function codeLines(source: string, lang: Lang, hebrewComments: boolean): CodeLine[] {
  const text = source.replace(/\r\n/g, '\n').replace(/\n$/, '');
  const tokens = lang === 'python' || lang === 'sql' ? highlight(text, lang) : lang === 'text' ? [{ text, kind: 'plain' as const }] : scan(text, lang === 'hash' ? HASH_RE : SLASH_RE);
  const lines: CodeLine[] = [{ n: 1, tokens: [] }];
  for (const t of tokens) {
    t.text.split('\n').forEach((part, i) => {
      if (i) lines.push({ n: lines.length + 1, tokens: [] });
      if (part) lines[lines.length - 1]!.tokens.push({ text: part, kind: t.kind });
    });
  }
  if (hebrewComments) return lines;
  return lines.flatMap((l) => {
    const rest = l.tokens.filter((t) => !isHebrewComment(t));
    if (rest.length === l.tokens.length) return [l];
    return rest.some((t) => t.text.trim()) ? [{ n: l.n, tokens: rest }] : [];
  });
}

/** "# הערה" -> ["# ", "הערה"]: the marker stays on the left, the sentence reads right to left. */
export function splitComment(text: string): [string, string] {
  const m = /^((?:#+|--|\/\/)\s*)([\s\S]*)$/.exec(text);
  return m ? [m[1]!, m[2]!] : ['', text];
}

export const hasHebrew = (text: string) => HEBREW.test(text);
