/**
 * A small YAML reader for the simulator (no dependency, so the engine stays tiny and lazy-loaded).
 *
 * It reads what Kubernetes manifests and CI workflows actually use: block maps and lists, quoted and plain scalars,
 * one-line `[a, b]` and `{a: b}` collections, `|` and `>` block scalars, comments and `---` documents. It does NOT
 * read anchors, aliases, tags, merge keys or multi-line plain scalars, and says so instead of guessing.
 * Scalars follow YAML 1.2: only `true` / `false` are booleans (so a key `on` stays the string "on").
 */

export class YamlError extends Error {
  constructor(
    message: string,
    public line: number,
  ) {
    super(`שורה ${line}: ${message}`);
  }
}

interface Ln {
  no: number;
  indent: number;
  text: string;
  raw: string;
  skip: boolean;
}

const KEY_RE = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s#'"[\]{},&*!|>%@`-][^#]*?|-[^\s#][^#]*?)\s*:(?:\s+|$)/;

function toLines(src: string, firstNo: number): Ln[] {
  return src.split('\n').map((raw, i) => {
    const line = raw.replace(/\r$/, '');
    const m = /^( *)(.*?)\s*$/.exec(line) as RegExpExecArray;
    const lead = m[1] ?? '';
    const text = m[2] ?? '';
    if (/^ *\t/.test(line) && line.trim() !== '') throw new YamlError('אסור להזיח עם טאבים ב-YAML, משתמשים ברווחים', firstNo + i);
    return { no: firstNo + i, indent: lead.length, text, raw: line, skip: text === '' || text.startsWith('#') };
  });
}

function stripComment(s: string): string {
  let q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '\\' && q === '"') i++;
      else if (c === q) q = null;
    } else if (c === '"' || c === "'") {
      // a quote only opens a string at the start of a scalar or after a separator
      if (i === 0 || /[\s[{,:]/.test(s[i - 1] ?? '')) q = c;
    } else if (c === '#' && (i === 0 || /\s/.test(s[i - 1] ?? ''))) return s.slice(0, i).trimEnd();
  }
  return s.trimEnd();
}

function unquoteDouble(s: string, line: number): string {
  let out = '';
  for (let i = 1; i < s.length - 1; i++) {
    const c = s[i] as string;
    if (c !== '\\') {
      out += c;
      continue;
    }
    const n = s[++i];
    const map: Record<string, string> = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '/': '/', '0': '\0', ' ': ' ' };
    if (n === 'u') {
      out += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16));
      i += 4;
    } else if (n !== undefined && n in map) out += map[n];
    else throw new YamlError(`רצף בריחה לא מוכר \\${n ?? ''}`, line);
  }
  return out;
}

function plain(s: string): unknown {
  if (s === '' || s === '~' || s === 'null' || s === 'Null' || s === 'NULL') return null;
  if (s === 'true' || s === 'True' || s === 'TRUE') return true;
  if (s === 'false' || s === 'False' || s === 'FALSE') return false;
  if (/^-?(0|[1-9]\d*)$/.test(s)) return Number(s);
  if (/^-?(0|[1-9]\d*)?\.\d+([eE][+-]?\d+)?$/.test(s) || /^-?(0|[1-9]\d*)(\.\d+)?[eE][+-]?\d+$/.test(s)) return Number(s);
  return s;
}

/** A value written on one line: scalar or `[...]` / `{...}`. */
function inlineValue(src: string, line: number): unknown {
  const s = stripComment(src.trim());
  if (/^[&*!]/.test(s)) throw new YamlError('עוגנים, הפניות ותגיות (&, *, !) לא נתמכים בסימולטור', line);
  let pos = 0;
  const ws = () => {
    while (pos < s.length && /\s/.test(s[pos] as string)) pos++;
  };
  const scalar = (stop: string): unknown => {
    const c = s[pos];
    if (c === '"') {
      let j = pos + 1;
      while (j < s.length && s[j] !== '"') j += s[j] === '\\' ? 2 : 1;
      if (j >= s.length) throw new YamlError('מחרוזת בגרשיים שלא נסגרה', line);
      const t = s.slice(pos, j + 1);
      pos = j + 1;
      return unquoteDouble(t, line);
    }
    if (c === "'") {
      let j = pos + 1;
      for (; j < s.length; j++) {
        if (s[j] === "'") {
          if (s[j + 1] === "'") j++;
          else break;
        }
      }
      if (j >= s.length) throw new YamlError('מחרוזת בגרשיים שלא נסגרה', line);
      const t = s.slice(pos + 1, j).replace(/''/g, "'");
      pos = j + 1;
      return t;
    }
    let j = pos;
    while (j < s.length && !stop.includes(s[j] as string)) {
      if (s[j] === ':' && (s[j + 1] === ' ' || j + 1 === s.length) && stop.includes(',')) break;
      j++;
    }
    const t = s.slice(pos, j).trim();
    pos = j;
    return plain(t);
  };
  const value = (stop: string): unknown => {
    ws();
    if (s[pos] === '[') {
      pos++;
      const arr: unknown[] = [];
      ws();
      while (s[pos] !== ']') {
        if (pos >= s.length) throw new YamlError('סוגר מרובע שלא נסגר', line);
        arr.push(value(',]'));
        ws();
        if (s[pos] === ',') pos++;
        ws();
      }
      pos++;
      return arr;
    }
    if (s[pos] === '{') {
      pos++;
      const obj: Record<string, unknown> = {};
      ws();
      while (s[pos] !== '}') {
        if (pos >= s.length) throw new YamlError('סוגר מסולסל שלא נסגר', line);
        const k = String(scalar(':,}'));
        ws();
        if (s[pos] === ':') {
          pos++;
          obj[k] = value(',}');
        } else obj[k] = null;
        ws();
        if (s[pos] === ',') pos++;
        ws();
      }
      pos++;
      return obj;
    }
    return scalar(stop);
  };
  const v = value('');
  ws();
  if (pos < s.length) throw new YamlError(`טקסט מיותר אחרי הערך: ${s.slice(pos, pos + 20)}`, line);
  return v;
}

class Reader {
  constructor(private lines: Ln[]) {}

  next(i: number): number {
    while (i < this.lines.length && (this.lines[i] as Ln).skip) i++;
    return i;
  }

  doc(): unknown {
    const i = this.next(0);
    if (i >= this.lines.length) return null;
    const [v, end] = this.block(i, (this.lines[i] as Ln).indent);
    const rest = this.next(end);
    if (rest < this.lines.length) throw new YamlError('הזחה לא עקבית: השורה לא שייכת לאף מפתח', (this.lines[rest] as Ln).no);
    return v;
  }

  block(i: number, indent: number): [unknown, number] {
    const ln = this.lines[i] as Ln;
    if (ln.text === '-' || ln.text.startsWith('- ')) return this.seq(i, indent);
    if (KEY_RE.test(ln.text)) return this.map(i, indent);
    if (/^[|>]/.test(ln.text)) throw new YamlError('בלוק | או > חייב לבוא אחרי מפתח', ln.no);
    // a lone scalar (a document that is just a value)
    return [inlineValue(ln.text, ln.no), i + 1];
  }

  seq(i: number, indent: number): [unknown[], number] {
    const out: unknown[] = [];
    while (true) {
      i = this.next(i);
      if (i >= this.lines.length) break;
      const ln = this.lines[i] as Ln;
      if (ln.indent !== indent || !(ln.text === '-' || ln.text.startsWith('- '))) {
        if (ln.indent > indent) throw new YamlError('הזחה לא עקבית בתוך רשימה', ln.no);
        break;
      }
      const after = ln.text.slice(1);
      const rest = after.trimStart();
      if (rest === '' || rest.startsWith('#')) {
        const j = this.next(i + 1);
        const nl = this.lines[j];
        if (nl && nl.indent > indent) {
          const [v, end] = this.block(j, nl.indent);
          out.push(v);
          i = end;
        } else {
          out.push(null);
          i = i + 1;
        }
        continue;
      }
      const offset = indent + 1 + (after.length - rest.length);
      if (/^[|>]/.test(rest)) {
        const [v, end] = this.blockScalar(i, rest, indent);
        out.push(v);
        i = end;
      } else if (KEY_RE.test(rest)) {
        // an inline map: "- name: x" followed by more keys at the column of `name`
        this.lines[i] = { ...ln, indent: offset, text: rest };
        const [v, end] = this.map(i, offset);
        out.push(v);
        i = end;
      } else {
        out.push(inlineValue(rest, ln.no));
        i++;
      }
    }
    return [out, i];
  }

  map(i: number, indent: number): [Record<string, unknown>, number] {
    const out: Record<string, unknown> = {};
    while (true) {
      i = this.next(i);
      if (i >= this.lines.length) break;
      const ln = this.lines[i] as Ln;
      if (ln.indent < indent) break;
      if (ln.indent > indent) throw new YamlError('הזחה לא עקבית: השורה מוזחת יותר ממה שצריך', ln.no);
      const m = KEY_RE.exec(ln.text);
      if (!m) {
        if (ln.text === '-' || ln.text.startsWith('- ')) break;
        throw new YamlError(`השורה אינה מפתח: ערך (חסר ':' אחרי המפתח?): ${ln.text.slice(0, 30)}`, ln.no);
      }
      const rawKey = m[1] as string;
      const key = rawKey.startsWith('"') ? unquoteDouble(rawKey, ln.no) : rawKey.startsWith("'") ? rawKey.slice(1, -1).replace(/''/g, "'") : rawKey.trim();
      if (key in out) throw new YamlError(`המפתח "${key}" מופיע פעמיים`, ln.no);
      const rest = ln.text.slice(m[0].length).trim();
      if (rest === '' || rest.startsWith('#')) {
        const j = this.next(i + 1);
        const nl = this.lines[j];
        if (nl && nl.indent > indent) {
          const [v, end] = this.block(j, nl.indent);
          out[key] = v;
          i = end;
        } else if (nl && nl.indent === indent && (nl.text === '-' || nl.text.startsWith('- '))) {
          const [v, end] = this.seq(j, indent);
          out[key] = v;
          i = end;
        } else {
          out[key] = null;
          i = i + 1;
        }
      } else if (/^[|>]/.test(rest)) {
        const [v, end] = this.blockScalar(i, rest, indent);
        out[key] = v;
        i = end;
      } else {
        out[key] = inlineValue(rest, ln.no);
        i++;
      }
    }
    return [out, i];
  }

  blockScalar(i: number, header: string, parentIndent: number): [string, number] {
    const m = /^([|>])([+-]?)(\d?)\s*(#.*)?$/.exec(header);
    if (!m) throw new YamlError(`כותרת בלוק לא תקינה: ${header}`, (this.lines[i] as Ln).no);
    const folded = m[1] === '>';
    const chomp = m[2];
    const body: string[] = [];
    let j = i + 1;
    let block = -1;
    for (; j < this.lines.length; j++) {
      const ln = this.lines[j] as Ln;
      if (ln.raw.trim() === '') {
        body.push('');
        continue;
      }
      const ind = ln.raw.length - ln.raw.trimStart().length;
      if (block < 0) {
        if (ind <= parentIndent) break;
        block = ind;
      }
      if (ind < block) break;
      body.push(ln.raw.slice(block).replace(/\s+$/, ''));
    }
    // blank lines that ended the block belong to the next content
    let trailing = 0;
    while (body.length && body[body.length - 1] === '') {
      body.pop();
      trailing++;
    }
    let text: string;
    if (folded) {
      text = body.reduce((acc, l, k) => {
        if (k === 0) return l;
        const prev = body[k - 1] as string;
        if (l === '') return acc + '\n';
        if (prev === '') return acc + l;
        return acc + ' ' + l;
      }, '');
    } else text = body.join('\n');
    if (chomp === '-') return [text, j - trailing];
    if (chomp === '+') return [text + '\n'.repeat(1 + trailing), j - trailing];
    return [body.length ? text + '\n' : '', j - trailing];
  }
}

/** One YAML document. `firstLine` only shifts the line numbers in errors (used for multi-document files). */
export function parseYaml(src: string, firstLine = 1): unknown {
  return new Reader(toLines(src, firstLine)).doc();
}

export interface YamlDoc {
  value: unknown;
  /** 1-based line of the first line of the document in the file */
  line: number;
}

/** All documents of a file, split on `---`. Empty documents are skipped. */
export function parseYamlDocs(src: string): YamlDoc[] {
  const docs: YamlDoc[] = [];
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  let start = 0;
  const flush = (end: number) => {
    const chunk = lines.slice(start, end).join('\n');
    if (chunk.trim() && chunk.split('\n').some((l) => l.trim() !== '' && !l.trim().startsWith('#'))) docs.push({ value: parseYaml(chunk, start + 1), line: start + 1 });
  };
  for (let i = 0; i < lines.length; i++) {
    if (/^---(\s|$)/.test(lines[i] as string) || /^\.\.\.\s*$/.test(lines[i] as string)) {
      flush(i);
      start = i + 1;
    }
  }
  flush(lines.length);
  return docs;
}
