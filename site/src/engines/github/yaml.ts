/**
 * A small YAML reader for the subset that GitHub workflow files use, with line numbers on every node.
 * Supported: block mappings and sequences, plain / 'single' / "double" quoted scalars, `|` and `>` block scalars,
 * one-line flow collections (`[a, b]`, `{a: 1}`), comments. Not supported (reported as errors): anchors and aliases,
 * several documents, multi-line flow collections, tabs as indentation.
 * It is strict in the places where real parsers are strict, because the lesson is to learn those errors
 * (`run: echo "a: b"` is a real YAML error; so is a duplicate key).
 */

export type YScalar = string | number | boolean | null;

export type YNode =
  | { t: 'map'; line: number; entries: YEntry[] }
  | { t: 'seq'; line: number; items: YNode[] }
  | { t: 'scalar'; line: number; value: YScalar; raw: string; quoted: boolean };

export interface YEntry {
  key: string;
  keyLine: number;
  value: YNode;
}

export interface YamlError {
  line: number;
  message: string;
}

export interface YamlResult {
  root: YNode | null;
  errors: YamlError[];
}

interface Ln {
  n: number;
  indent: number;
  raw: string;
}

class Fail extends Error {
  constructor(
    public line: number,
    message: string,
  ) {
    super(message);
  }
}

function stripComment(s: string): string {
  let q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i] as string;
    if (q) {
      if (ch === q) {
        if (q === "'" && s[i + 1] === "'") i++;
        else q = null;
      } else if (ch === '\\' && q === '"') i++;
    } else if ((ch === '"' || ch === "'") && (i === 0 || /[\s[{,:]/.test(s[i - 1] as string))) q = ch;
    else if (ch === '#' && (i === 0 || /\s/.test(s[i - 1] as string))) return s.slice(0, i);
  }
  return s;
}

function typed(raw: string): YScalar {
  if (raw === '' || raw === '~' || /^(null|Null|NULL)$/.test(raw)) return null;
  if (/^(true|True|TRUE)$/.test(raw)) return true;
  if (/^(false|False|FALSE)$/.test(raw)) return false;
  if (/^[-+]?\d+$/.test(raw) && !/^[-+]?0\d/.test(raw)) return Number(raw);
  if (/^[-+]?(\d+\.\d*|\.\d+)([eE][-+]?\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

function unquote(s: string, line: number): { value: string; rest: string } {
  const q = s[0] as string;
  let out = '';
  let i = 1;
  for (; i < s.length; i++) {
    const ch = s[i] as string;
    if (q === "'" && ch === "'") {
      if (s[i + 1] === "'") {
        out += "'";
        i++;
      } else break;
    } else if (q === '"' && ch === '\\') {
      const nx = s[++i];
      out += nx === 'n' ? '\n' : nx === 't' ? '\t' : (nx ?? '');
    } else if (q === '"' && ch === '"') break;
    else out += ch;
  }
  if (i >= s.length) throw new Fail(line, `found unterminated ${q === '"' ? 'double' : 'single'}-quoted string`);
  return { value: out, rest: s.slice(i + 1) };
}

/** Parse a one-line flow collection or a scalar. */
function parseInline(text: string, line: number): YNode {
  const s = text.trim();
  if (s.startsWith('[') || s.startsWith('{')) {
    let i = 0;
    const ws = () => {
      while (i < s.length && /\s/.test(s[i] as string)) i++;
    };
    const scalar = (stops: string): YNode => {
      ws();
      if (s[i] === '"' || s[i] === "'") {
        const u = unquote(s.slice(i), line);
        i = s.length - u.rest.length;
        return { t: 'scalar', line, value: u.value, raw: u.value, quoted: true };
      }
      const start = i;
      while (i < s.length && !stops.includes(s[i] as string)) i++;
      const raw = s.slice(start, i).trim();
      return { t: 'scalar', line, value: typed(raw), raw, quoted: false };
    };
    const value = (): YNode => {
      ws();
      if (s[i] === '[') {
        i++;
        const items: YNode[] = [];
        ws();
        while (s[i] !== ']') {
          if (i >= s.length) throw new Fail(line, 'did not find expected \',\' or \']\' (flow sequences must close on the same line in the simulator)');
          items.push(value());
          ws();
          if (s[i] === ',') {
            i++;
            ws();
          } else if (s[i] !== ']') throw new Fail(line, "did not find expected ',' or ']'");
        }
        i++;
        return { t: 'seq', line, items };
      }
      if (s[i] === '{') {
        i++;
        const entries: YEntry[] = [];
        ws();
        while (s[i] !== '}') {
          if (i >= s.length) throw new Fail(line, "did not find expected ',' or '}'");
          const k = scalar(':,}');
          if (s[i] !== ':') throw new Fail(line, 'could not find expected \':\' in a flow mapping');
          i++;
          const v = value();
          entries.push({ key: String((k as { raw: string }).raw), keyLine: line, value: v });
          ws();
          if (s[i] === ',') {
            i++;
            ws();
          } else if (s[i] !== '}') throw new Fail(line, "did not find expected ',' or '}'");
        }
        i++;
        return { t: 'map', line, entries };
      }
      return scalar(',]}');
    };
    const v = value();
    ws();
    if (i < s.length) throw new Fail(line, 'unexpected text after the flow collection');
    return v;
  }
  if (s.startsWith('"') || s.startsWith("'")) {
    const u = unquote(s, line);
    if (u.rest.trim()) throw new Fail(line, 'did not find expected key (text after a quoted string)');
    return { t: 'scalar', line, value: u.value, raw: u.value, quoted: true };
  }
  if (s.startsWith('&') || s.startsWith('*')) throw new Fail(line, 'anchors and aliases (&, *) are valid YAML but are not supported by the simulator');
  if (/:(\s|$)/.test(s)) throw new Fail(line, 'mapping values are not allowed in this context (a plain value cannot contain ": "; put the whole value in quotes)');
  if (s.startsWith('@') || s.startsWith('`')) throw new Fail(line, `found character that cannot start any token: ${s[0]}`);
  return { t: 'scalar', line, value: typed(s), raw: s, quoted: false };
}

/** Find `key:` at the start of a line. Returns null when the line is not a mapping entry. */
function splitKey(text: string, line: number): { key: string; rest: string } | null {
  if (text.startsWith('"') || text.startsWith("'")) {
    const u = unquote(text, line);
    const m = /^\s*:(\s+(.*))?$/.exec(u.rest);
    return m ? { key: u.value, rest: (m[2] ?? '').trim() } : null;
  }
  const m = /^([^\s:#][^:]*?)\s*:(?:\s+(.*))?$/.exec(text);
  if (!m) return null;
  return { key: (m[1] as string).trim(), rest: (m[2] ?? '').trim() };
}

export function parseYaml(source: string): YamlResult {
  const lines: Ln[] = source.split(/\r?\n/).map((raw, i) => ({ n: i + 1, indent: raw.length - raw.trimStart().length, raw }));
  const errors: YamlError[] = [];
  let pos = 0;

  const body = (l: Ln) => stripComment(l.raw).trim();
  const skipBlank = () => {
    while (pos < lines.length && body(lines[pos] as Ln) === '') pos++;
  };

  for (const l of lines) {
    if (/^\s*\t/.test(l.raw) && body(l) !== '') {
      return { root: null, errors: [{ line: l.n, message: 'found character that cannot start any token: a tab (YAML must be indented with spaces)' }] };
    }
    if (/^---\s*$/.test(l.raw) && l.n > 1) return { root: null, errors: [{ line: l.n, message: 'several YAML documents in one file are not supported by the simulator' }] };
  }

  const blockScalar = (header: string, parentIndent: number, line: number): YNode => {
    const style = header[0] as string;
    const chomp = header.includes('-') ? 'strip' : header.includes('+') ? 'keep' : 'clip';
    const out: string[] = [];
    let indent = -1;
    while (pos < lines.length) {
      const l = lines[pos] as Ln;
      if (l.raw.trim() === '') {
        out.push('');
        pos++;
        continue;
      }
      if (indent === -1) {
        if (l.indent <= parentIndent) break;
        indent = l.indent;
      }
      if (l.indent < indent) break;
      out.push(l.raw.slice(indent));
      pos++;
    }
    while (out.length && out[out.length - 1] === '' && chomp !== 'keep') out.pop();
    let text = style === '>' ? out.join('\n').replace(/([^\n])\n(?=[^\n])/g, '$1 ') : out.join('\n');
    if (chomp !== 'strip' && out.length) text += '\n';
    return { t: 'scalar', line, value: text, raw: text, quoted: true };
  };

  const parseNode = (minIndent: number): YNode => {
    skipBlank();
    if (pos >= lines.length) return { t: 'scalar', line: lines.length, value: null, raw: '', quoted: false };
    const l = lines[pos] as Ln;
    if (l.indent < minIndent) return { t: 'scalar', line: l.n, value: null, raw: '', quoted: false };
    const text = body(l);
    if (text === '-' || text.startsWith('- ')) return parseSeq(l.indent);
    if (splitKey(text, l.n)) return parseMap(l.indent);
    pos++;
    return parseInline(text, l.n);
  };

  const parseSeq = (indent: number): YNode => {
    const first = lines[pos] as Ln;
    const items: YNode[] = [];
    for (;;) {
      skipBlank();
      if (pos >= lines.length) break;
      const l = lines[pos] as Ln;
      const text = body(l);
      if (l.indent !== indent || !(text === '-' || text.startsWith('- '))) {
        if (l.indent > indent) throw new Fail(l.n, 'bad indentation of a sequence entry');
        break;
      }
      const after = text.slice(1).trimStart();
      if (after === '') {
        pos++;
        skipBlank();
        const nx = lines[pos];
        items.push(nx && nx.indent > indent ? parseNode(indent + 1) : { t: 'scalar', line: l.n, value: null, raw: '', quoted: false });
      } else {
        const offset = l.raw.indexOf(after, indent + 1);
        lines[pos] = { n: l.n, indent: offset, raw: ' '.repeat(offset) + l.raw.slice(offset) };
        items.push(parseNode(offset));
      }
    }
    return { t: 'seq', line: first.n, items };
  };

  const parseMap = (indent: number): YNode => {
    const first = lines[pos] as Ln;
    const entries: YEntry[] = [];
    const seen = new Set<string>();
    for (;;) {
      skipBlank();
      if (pos >= lines.length) break;
      const l = lines[pos] as Ln;
      if (l.indent < indent) break;
      if (l.indent > indent) throw new Fail(l.n, 'bad indentation of a mapping entry');
      const text = body(l);
      if (text === '-' || text.startsWith('- ')) break;
      const kv = splitKey(text, l.n);
      if (!kv) throw new Fail(l.n, 'could not find expected \':\' (every line in a mapping needs "key: value")');
      if (seen.has(kv.key)) throw new Fail(l.n, `duplicate mapping key "${kv.key}"`);
      seen.add(kv.key);
      pos++;
      let value: YNode;
      if (kv.rest === '') {
        skipBlank();
        const nx = lines[pos];
        if (nx && (nx.indent > indent || (nx.indent === indent && /^-(\s|$)/.test(body(nx))))) value = parseNode(nx.indent);
        else value = { t: 'scalar', line: l.n, value: null, raw: '', quoted: false };
      } else if (/^[|>][+-]?\d?$/.test(kv.rest)) value = blockScalar(kv.rest, indent, l.n);
      else value = parseInline(kv.rest, l.n);
      entries.push({ key: kv.key, keyLine: l.n, value });
    }
    return { t: 'map', line: first.n, entries };
  };

  try {
    skipBlank();
    if (pos >= lines.length) return { root: null, errors };
    if (body(lines[pos] as Ln) === '---') pos++;
    const root = parseNode(0);
    skipBlank();
    if (pos < lines.length) throw new Fail((lines[pos] as Ln).n, 'did not expect this line here (check the indentation)');
    return { root, errors };
  } catch (e) {
    if (e instanceof Fail) return { root: null, errors: [{ line: e.line, message: e.message }] };
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// helpers for readers of the tree

export const isMap = (n: YNode | undefined): n is Extract<YNode, { t: 'map' }> => n?.t === 'map';
export const isSeq = (n: YNode | undefined): n is Extract<YNode, { t: 'seq' }> => n?.t === 'seq';
export const isScalar = (n: YNode | undefined): n is Extract<YNode, { t: 'scalar' }> => n?.t === 'scalar';

export function get(n: YNode | undefined, key: string): YNode | undefined {
  return isMap(n) ? n.entries.find((e) => e.key === key)?.value : undefined;
}

export function entryOf(n: YNode | undefined, key: string): YEntry | undefined {
  return isMap(n) ? n.entries.find((e) => e.key === key) : undefined;
}

/** Convert a node to plain JavaScript (maps become objects, scalars keep their typed value). */
export function toJs(n: YNode | undefined): unknown {
  if (!n) return undefined;
  if (n.t === 'scalar') return n.value;
  if (n.t === 'seq') return n.items.map(toJs);
  return Object.fromEntries(n.entries.map((e) => [e.key, toJs(e.value)]));
}

export function str(n: YNode | undefined): string | undefined {
  return isScalar(n) && n.value !== null ? String(n.raw !== '' || n.quoted ? n.raw : n.value) : undefined;
}

/** A string, or a list of strings, as an array. */
export function strList(n: YNode | undefined): string[] {
  if (!n) return [];
  if (isScalar(n)) return n.value === null ? [] : [String(n.raw)];
  if (isSeq(n)) return n.items.flatMap((x) => (isScalar(x) && x.value !== null ? [String(x.raw)] : []));
  return [];
}
