import { TermError } from './types';

/**
 * Tokeniser and parser of the mini shell. A word is a list of pieces so that quoting survives until expansion:
 * `'x'` is literal, `"x"` expands variables but not globs, bare text expands both.
 */

export interface Piece {
  text: string;
  /** n: bare, s: single quotes, d: double quotes */
  q: 'n' | 's' | 'd';
}
export type Word = Piece[];

export interface Redir {
  op: '>' | '>>' | '<' | '2>' | '2>>' | '2>&1';
  target?: Word;
}
export interface Simple {
  words: Word[];
  redirs: Redir[];
}
export type Stmt =
  | { k: 'chain'; parts: Array<{ op: '' | '&&' | '||'; pipe: Simple[] }> }
  | { k: 'for'; v: string; list: Word[]; body: Stmt[] }
  | { k: 'if'; arms: Array<{ cond: Stmt[]; then: Stmt[] }>; other?: Stmt[] };

type Tok = { t: 'w'; w: Word } | { t: 'op'; v: '|' | '||' | '&&' | ';' | '\n' | '>' | '>>' | '<' | '2>' | '2>>' | '2>&1' };

const isWs = (c: string) => c === ' ' || c === '\t';
const META = new Set(['|', '&', ';', '<', '>', '\n']);

/** Copy `$( ... )` (balanced) starting at `i` (pointing at `$`); returns the text and the next index. */
function readSubst(line: string, i: number): [string, number] {
  let depth = 0;
  let j = i + 1;
  for (; j < line.length; j++) {
    if (line[j] === '(') depth++;
    else if (line[j] === ')') {
      depth--;
      if (depth === 0) return [line.slice(i, j + 1), j + 1];
    }
  }
  throw new TermError("bash: syntax error: unexpected end of file (missing `)')");
}

export function tokenize(line: string): Tok[] {
  const toks: Tok[] = [];
  let pieces: Piece[] = [];
  let bare = '';
  let has = false;
  const flushBare = () => {
    if (bare) pieces.push({ text: bare, q: 'n' });
    bare = '';
  };
  const flush = () => {
    flushBare();
    if (has || pieces.length) toks.push({ t: 'w', w: pieces });
    pieces = [];
    has = false;
  };
  let i = 0;
  while (i < line.length) {
    const c = line[i] as string;
    if (isWs(c)) {
      flush();
      i++;
    } else if (c === '#' && !has && bare === '' && pieces.length === 0) {
      while (i < line.length && line[i] !== '\n') i++;
    } else if (c === "'") {
      flushBare();
      const end = line.indexOf("'", i + 1);
      if (end === -1) throw new TermError("bash: unexpected EOF while looking for matching `''");
      pieces.push({ text: line.slice(i + 1, end), q: 's' });
      has = true;
      i = end + 1;
    } else if (c === '"') {
      flushBare();
      let text = '';
      i++;
      let closed = false;
      while (i < line.length) {
        const d = line[i] as string;
        if (d === '"') {
          closed = true;
          i++;
          break;
        }
        if (d === '\\' && i + 1 < line.length && '"\\$`'.includes(line[i + 1] as string)) {
          text += `\u0000${line[i + 1]}`;
          i += 2;
        } else if (d === '$' && line[i + 1] === '(') {
          const [sub, next] = readSubst(line, i);
          text += sub;
          i = next;
        } else {
          text += d;
          i++;
        }
      }
      if (!closed) throw new TermError('bash: unexpected EOF while looking for matching `"\'');
      pieces.push({ text, q: 'd' });
      has = true;
    } else if (c === '\\') {
      if (i + 1 < line.length) {
        flushBare();
        pieces.push({ text: line[i + 1] as string, q: 's' });
        has = true;
      }
      i += 2;
    } else if (c === '$' && line[i + 1] === '(') {
      const [sub, next] = readSubst(line, i);
      bare += sub;
      has = true;
      i = next;
    } else if (META.has(c) || (c === '2' && !has && bare === '' && line[i + 1] === '>')) {
      // a digit 2 directly before > is a redirection of stderr, only at the start of a word
      let op: string;
      if (c === '2') {
        op = line.startsWith('2>&1', i) ? '2>&1' : line.startsWith('2>>', i) ? '2>>' : '2>';
      } else if (c === '>') op = line.startsWith('>>', i) ? '>>' : '>';
      else if (c === '|') op = line.startsWith('||', i) ? '||' : '|';
      else if (c === '&') op = line.startsWith('&&', i) ? '&&' : '&';
      else op = c;
      if (op === '&') throw new TermError('bash: background jobs (&) are not available in this simulator');
      flush();
      toks.push({ t: 'op', v: op as Extract<Tok, { t: 'op' }>['v'] });
      i += op.length;
    } else {
      bare += c;
      has = true;
      i++;
    }
  }
  flush();
  return toks;
}

const wordText = (w: Word) => (w.every((p) => p.q === 'n') ? w.map((p) => p.text).join('') : null);

/** Parse a whole script (several lines) or one line into statements. */
export function parse(src: string): Stmt[] {
  const toks = tokenize(src);
  let pos = 0;
  const peek = () => toks[pos];
  const kw = (t: Tok | undefined) => (t && t.t === 'w' ? wordText(t.w) : null);
  const skipSeps = () => {
    while (peek() && peek()!.t === 'op' && ((peek() as { v: string }).v === ';' || (peek() as { v: string }).v === '\n')) pos++;
  };

  const parseList = (stop: string[]): Stmt[] => {
    const out: Stmt[] = [];
    for (;;) {
      skipSeps();
      const t = peek();
      if (!t) return out;
      const k = kw(t);
      if (k && stop.includes(k)) return out;
      out.push(parseStmt());
    }
  };

  const expectKw = (name: string) => {
    skipSeps();
    if (kw(peek()) !== name) throw new TermError(`bash: syntax error: expected \`${name}'`);
    pos++;
  };

  const parseStmt = (): Stmt => {
    const first = kw(peek());
    if (first === 'for') {
      pos++;
      const v = kw(peek());
      if (!v || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(v)) throw new TermError('bash: syntax error near `for\'');
      pos++;
      if (kw(peek()) === 'in') pos++;
      else throw new TermError("bash: syntax error: expected `in'");
      const list: Word[] = [];
      while (peek() && peek()!.t === 'w' && kw(peek()) !== 'do') {
        list.push((peek() as { t: 'w'; w: Word }).w);
        pos++;
      }
      expectKw('do');
      const body = parseList(['done']);
      expectKw('done');
      return { k: 'for', v, list, body };
    }
    if (first === 'if') {
      pos++;
      const arms: Array<{ cond: Stmt[]; then: Stmt[] }> = [];
      let other: Stmt[] | undefined;
      let cond = parseList(['then']);
      expectKw('then');
      let then = parseList(['elif', 'else', 'fi']);
      arms.push({ cond, then });
      for (;;) {
        const k = kw(peek());
        if (k === 'elif') {
          pos++;
          cond = parseList(['then']);
          expectKw('then');
          then = parseList(['elif', 'else', 'fi']);
          arms.push({ cond, then });
        } else if (k === 'else') {
          pos++;
          other = parseList(['fi']);
        } else break;
      }
      expectKw('fi');
      return { k: 'if', arms, ...(other ? { other } : {}) };
    }
    const parts: Array<{ op: '' | '&&' | '||'; pipe: Simple[] }> = [];
    let op: '' | '&&' | '||' = '';
    for (;;) {
      const pipe: Simple[] = [];
      for (;;) {
        const cmd: Simple = { words: [], redirs: [] };
        while (peek()) {
          const t = peek() as Tok;
          if (t.t === 'w') {
            cmd.words.push(t.w);
            pos++;
          } else if (['>', '>>', '<', '2>', '2>>'].includes(t.v)) {
            pos++;
            const target = peek();
            if (!target || target.t !== 'w') throw new TermError("bash: syntax error near unexpected token `newline'");
            cmd.redirs.push({ op: t.v as Redir['op'], target: target.w });
            pos++;
          } else if (t.v === '2>&1') {
            cmd.redirs.push({ op: '2>&1' });
            pos++;
          } else break;
        }
        if (cmd.words.length === 0 && cmd.redirs.length === 0) throw new TermError("bash: syntax error near unexpected token `|'");
        pipe.push(cmd);
        const t = peek();
        if (t && t.t === 'op' && t.v === '|') {
          pos++;
          continue;
        }
        break;
      }
      parts.push({ op, pipe });
      const t = peek();
      if (t && t.t === 'op' && (t.v === '&&' || t.v === '||')) {
        op = t.v;
        pos++;
        while (peek() && peek()!.t === 'op' && (peek() as { v: string }).v === '\n') pos++;
        continue;
      }
      break;
    }
    return { k: 'chain', parts };
  };

  const stmts = parseList([]);
  if (pos < toks.length) throw new TermError(`bash: syntax error near unexpected token \`${kw(peek()) ?? (peek() as { v: string }).v}'`);
  return stmts;
}
