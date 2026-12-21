import { isObject } from './types';

/**
 * Two small readers for infrastructure-as-code files, enough for what the course teaches (ADR 0033, simulated parse):
 * a subset of Terraform's HCL (resource, data, variable, locals, output, provider, terraform and module blocks, attributes,
 * lists, objects, strings with interpolation, function calls kept as "unknown") and a subset of Bicep (param, var, resource,
 * module, output, decorators skipped, object and array literals, interpolation). Operators, `for` loops, conditionals and
 * most functions are NOT evaluated; the value becomes `Unknown` and is ignored when the plan is computed.
 */

export class IacParseError extends Error {
  constructor(
    message: string,
    public line: number,
  ) {
    super(`שורה ${line}: ${message}`);
  }
}

/** a reference to another object whose value is only known after apply (aws_s3_bucket.raw.id) */
export class Ref {
  constructor(public text: string) {}
}
/** an expression the simulator does not evaluate */
export class Unknown {
  constructor(public text = '') {}
}

type Node =
  | { k: 'lit'; v: string | number | boolean | null }
  | { k: 'ref'; text: string }
  | { k: 'tpl'; raw: string }
  | { k: 'list'; items: Node[] }
  | { k: 'obj'; entries: Array<[string, Node]> }
  | { k: 'call'; fn: string; args: Node[] }
  | { k: 'unk'; text: string };

interface Tok {
  t: 'id' | 'str' | 'num' | 'p' | 'op' | 'nl' | 'eof';
  v: string;
  line: number;
  /** HCL: the string came from a heredoc or a quoted string; Bicep: a '...' string */
  raw?: boolean;
}

/* ------------------------------------------------------------------ lexing */

function readQuoted(src: string, start: number, quote: string, line: number): { raw: string; end: number } {
  // returns the text between the quotes, honouring \" and ${ ... } nesting (strings may nest inside an interpolation)
  let i = start + 1;
  let depth = 0;
  while (i < src.length) {
    const c = src[i] as string;
    if (depth === 0 && c === '\\') {
      i += 2;
      continue;
    }
    if (c === '$' && src[i + 1] === '{') {
      depth++;
      i += 2;
      continue;
    }
    if (depth > 0 && c === '}') {
      depth--;
      i++;
      continue;
    }
    if (depth > 0 && (c === '"' || c === "'")) {
      i = readQuoted(src, i, c, line).end + 1;
      continue;
    }
    if (depth === 0 && c === quote) return { raw: src.slice(start + 1, i), end: i };
    if (c === '\n' && depth === 0) throw new IacParseError('מחרוזת שלא נסגרה לפני סוף השורה', line);
    i++;
  }
  throw new IacParseError('מחרוזת שלא נסגרה', line);
}

function lex(src: string, lang: 'hcl' | 'bicep'): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  let line = 1;
  const quote = lang === 'hcl' ? '"' : "'";
  while (i < src.length) {
    const c = src[i] as string;
    if (c === '\n') {
      toks.push({ t: 'nl', v: '\n', line });
      line++;
      i++;
    } else if (c === ' ' || c === '\t' || c === '\r') i++;
    else if ((c === '#' && lang === 'hcl') || (c === '/' && src[i + 1] === '/')) {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) throw new IacParseError('הערה /* שלא נסגרה', line);
      line += (src.slice(i, end).match(/\n/g) ?? []).length;
      i = end + 2;
    } else if (lang === 'hcl' && c === '<' && src[i + 1] === '<') {
      const m = /^<<-?([A-Za-z_][\w]*)\r?\n/.exec(src.slice(i));
      if (!m) throw new IacParseError('heredoc לא תקין', line);
      const marker = m[1] as string;
      const bodyStart = i + m[0].length;
      const re = new RegExp(`^[ \\t]*${marker}[ \\t]*$`, 'm');
      const rest = src.slice(bodyStart);
      const end = re.exec(rest);
      if (!end) throw new IacParseError(`ה-heredoc ${marker} לא נסגר`, line);
      toks.push({ t: 'str', v: rest.slice(0, end.index), line, raw: true });
      const consumed = src.slice(i, bodyStart + end.index + end[0].length);
      line += (consumed.match(/\n/g) ?? []).length;
      i += consumed.length;
    } else if (lang === 'bicep' && c === "'" && src.startsWith("'''", i)) {
      const end = src.indexOf("'''", i + 3);
      if (end < 0) throw new IacParseError("מחרוזת ''' שלא נסגרה", line);
      toks.push({ t: 'str', v: src.slice(i + 3, end), line, raw: true });
      line += (src.slice(i, end).match(/\n/g) ?? []).length;
      i = end + 3;
    } else if (c === quote) {
      const q = readQuoted(src, i, quote, line);
      toks.push({ t: 'str', v: q.raw, line });
      i = q.end + 1;
    } else if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length) {
        const d = src[j] as string;
        if (/[\w]/.test(d) || (d === '-' && lang === 'hcl' && /[\w]/.test(src[j + 1] ?? ''))) j++;
        else if ((d === '.' || (d === ':' && src[j + 1] === ':' && lang === 'bicep')) && /[\w*]/.test(src[j + (d === ':' ? 2 : 1)] ?? '')) j += d === ':' ? 2 : 1;
        else if (d === '?' && src[j + 1] === '.' && lang === 'bicep') j += 2;
        else if (d === '[' && lang === 'hcl') {
          let depth = 0;
          let k = j;
          for (; k < src.length; k++) {
            if (src[k] === '[') depth++;
            else if (src[k] === ']' && --depth === 0) break;
          }
          j = k + 1;
        } else break;
      }
      toks.push({ t: 'id', v: src.slice(i, j), line });
      i = j;
    } else if (/\d/.test(c)) {
      let j = i;
      while (j < src.length && /[\d.]/.test(src[j] as string)) j++;
      toks.push({ t: 'num', v: src.slice(i, j), line });
      i = j;
    } else if (lang === 'bicep' && c === '@') {
      // a decorator: skip it up to the end of its line (balanced parentheses)
      let depth = 0;
      while (i < src.length && !(src[i] === '\n' && depth === 0)) {
        if (src[i] === '(') depth++;
        else if (src[i] === ')') depth--;
        else if (src[i] === "'") i = readQuoted(src, i, "'", line).end;
        i++;
      }
    } else {
      const two = src.slice(i, i + 2);
      if (['==', '!=', '<=', '>=', '&&', '||', '=>', '??', '=~'].includes(two)) {
        toks.push({ t: 'op', v: two, line });
        i += 2;
      } else if ('{}[]()=,:'.includes(c)) {
        toks.push({ t: 'p', v: c, line });
        i++;
      } else if ('+-*/%<>!&|?.'.includes(c)) {
        toks.push({ t: 'op', v: c, line });
        i++;
      } else throw new IacParseError(`תו לא צפוי "${c}"`, line);
    }
  }
  toks.push({ t: 'eof', v: '', line });
  return toks;
}

/* ----------------------------------------------------------------- parsing */

class P {
  i = 0;
  constructor(
    public toks: Tok[],
    public lang: 'hcl' | 'bicep',
  ) {}
  get tok(): Tok {
    return this.toks[this.i] as Tok;
  }
  peek(n = 0): Tok {
    return (this.toks[this.i + n] ?? this.toks[this.toks.length - 1]) as Tok;
  }
  eat(): Tok {
    return this.toks[this.i++] as Tok;
  }
  eof(): boolean {
    return this.toks[this.i]?.t === 'eof';
  }
  isNl(): boolean {
    return this.toks[this.i]?.t === 'nl';
  }
  nl() {
    while (this.isNl()) this.i++;
  }
  is(v: string): boolean {
    return (this.tok.t === 'p' || this.tok.t === 'op') && this.tok.v === v;
  }
  expect(v: string): Tok {
    if (!this.is(v)) throw new IacParseError(`ציפינו ל-"${v}" ומצאנו "${this.eof() ? 'סוף הקובץ' : this.tok.v}"`, this.tok.line);
    return this.eat();
  }

  /** consume the rest of an expression the simulator does not evaluate (up to a newline, comma or closing bracket at depth 0) */
  skipExpr(): Node {
    const startTok = this.i;
    let depth = 0;
    while (!this.eof()) {
      const t = this.tok;
      if (t.t === 'p' && '([{'.includes(t.v)) depth++;
      else if (t.t === 'p' && ')]}'.includes(t.v)) {
        if (depth === 0) break;
        depth--;
      } else if (depth === 0 && (t.t === 'nl' || (t.t === 'p' && t.v === ','))) break;
      this.i++;
    }
    return { k: 'unk', text: this.toks.slice(startTok, this.i).map((t) => t.v).join(' ') };
  }

  value(): Node {
    const t = this.tok;
    let n: Node;
    if (t.t === 'str') {
      this.eat();
      n = /\$\{/.test(t.v) ? { k: 'tpl', raw: t.v } : { k: 'lit', v: t.raw ? t.v : t.v.replace(/\\(["'\\])/g, '$1').replace(/\\n/g, '\n') };
    } else if (t.t === 'num') {
      this.eat();
      n = { k: 'lit', v: Number(t.v) };
    } else if (t.t === 'op' && t.v === '-' && this.peek(1).t === 'num') {
      this.eat();
      n = { k: 'lit', v: -Number(this.eat().v) };
    } else if (t.t === 'id') {
      this.eat();
      if (t.v === 'true' || t.v === 'false') n = { k: 'lit', v: t.v === 'true' };
      else if (t.v === 'null') n = { k: 'lit', v: null };
      else if (this.is('(')) {
        this.eat();
        const args: Node[] = [];
        this.nl();
        while (!this.is(')')) {
          if (this.eof()) throw new IacParseError(`הקריאה ל-${t.v}( לא נסגרה`, t.line);
          args.push(this.value());
          this.nl();
          if (this.is(',')) this.eat();
          this.nl();
        }
        this.eat();
        n = { k: 'call', fn: t.v, args };
      } else if (this.lang === 'hcl' && t.v === 'for') {
        n = { k: 'unk', text: 'for' };
      } else n = { k: 'ref', text: t.v };
    } else if (this.is('[')) {
      this.eat();
      this.nl();
      if (this.tok.t === 'id' && this.tok.v === 'for') {
        // a for expression: [for x in y : ...]
        let depth = 1;
        while (depth > 0 && !this.eof()) {
          if (this.is('[')) depth++;
          else if (this.is(']')) depth--;
          this.i++;
        }
        n = { k: 'unk', text: 'for' };
      } else {
        const items: Node[] = [];
        while (!this.is(']')) {
          if (this.eof()) throw new IacParseError('רשימה שלא נסגרה', t.line);
          items.push(this.value());
          this.nl();
          if (this.is(',')) this.eat();
          this.nl();
        }
        this.eat();
        n = { k: 'list', items };
      }
    } else if (this.is('{')) {
      this.eat();
      this.nl();
      const entries: Array<[string, Node]> = [];
      while (!this.is('}')) {
        if (this.eof()) throw new IacParseError('אובייקט שלא נסגר', t.line);
        const kt = this.eat();
        if (kt.t !== 'id' && kt.t !== 'str') throw new IacParseError(`מפתח לא צפוי "${kt.v}" באובייקט`, kt.line);
        if (!(this.is('=') || this.is(':'))) throw new IacParseError(`ציפינו ל-"=" או ":" אחרי המפתח ${kt.v}`, kt.line);
        this.eat();
        this.skipNl();
        entries.push([kt.v, this.value()]);
        this.nl();
        if (this.is(',')) this.eat();
        this.nl();
      }
      this.eat();
      n = { k: 'obj', entries };
    } else if (this.is('(')) {
      this.eat();
      n = this.value();
      this.expect(')');
    } else if (this.is('!') ) {
      n = this.skipExpr();
    } else throw new IacParseError(`ערך לא צפוי "${t.t === 'eof' ? 'סוף הקובץ' : t.t === 'nl' ? 'שורה ריקה' : t.v}"`, t.line);
    // a trailing operator or a conditional turns the whole thing into an expression we do not evaluate
    if ((this.tok.t === 'op' && this.tok.v !== '!') || (this.tok.t === 'p' && this.tok.v === '?')) {
      const rest = this.skipExpr();
      return { k: 'unk', text: (n.k === 'ref' ? n.text : '') + ' ' + (rest.k === 'unk' ? rest.text : '') };
    }
    return n;
  }
  skipNl() {
    /* values may start on the next line inside an object */
    while (this.isNl()) this.i++;
  }
}

/* ---- HCL ---- */

export interface HclBlock {
  type: string;
  labels: string[];
  attrs: Array<[string, Node]>;
  blocks: HclBlock[];
  line: number;
}

function hclBody(p: P, close: boolean): { attrs: Array<[string, Node]>; blocks: HclBlock[] } {
  const attrs: Array<[string, Node]> = [];
  const blocks: HclBlock[] = [];
  while (true) {
    p.nl();
    if (p.eof()) {
      if (close) throw new IacParseError('בלוק שלא נסגר (חסר })', p.tok.line);
      break;
    }
    if (p.is('}')) {
      if (!close) throw new IacParseError('} מיותר', p.tok.line);
      p.eat();
      break;
    }
    const name = p.eat();
    if (name.t !== 'id' && name.t !== 'str') throw new IacParseError(`ציפינו לשם של שדה או בלוק ומצאנו "${name.v}"`, name.line);
    if (p.is('=')) {
      p.eat();
      p.skipNl();
      attrs.push([name.v, p.value()]);
      if (!p.isNl() && !p.eof() && !p.is('}') && !p.is(',')) throw new IacParseError(`אחרי הערך של ${name.v} ציפינו לסוף שורה ומצאנו "${p.tok.v}"`, p.tok.line);
      if (p.is(',')) p.eat();
    } else {
      const labels: string[] = [];
      while (p.tok.t === 'str' || (p.tok.t === 'id' && !p.is('{'))) labels.push(p.eat().v);
      if (!p.is('{')) throw new IacParseError(`אחרי "${name.v}" ציפינו ל-"=" (שדה) או ל-"{" (בלוק)`, p.tok.line);
      p.eat();
      const inner = hclBody(p, true);
      blocks.push({ type: name.v, labels, attrs: inner.attrs, blocks: inner.blocks, line: name.line });
    }
  }
  return { attrs, blocks };
}

export function parseHcl(src: string): HclBlock[] {
  const p = new P(lex(src, 'hcl'), 'hcl');
  return hclBody(p, false).blocks;
}

/* ---- Bicep ---- */

export interface BicepItem {
  kind: 'param' | 'var' | 'resource' | 'module' | 'output' | 'other';
  name: string;
  type?: string;
  version?: string;
  existing?: boolean;
  value?: Node;
  line: number;
}

export function parseBicep(src: string): BicepItem[] {
  const p = new P(lex(src, 'bicep'), 'bicep');
  const items: BicepItem[] = [];
  while (true) {
    p.nl();
    if (p.eof()) break;
    const kw = p.eat();
    if (kw.t !== 'id') throw new IacParseError(`ציפינו להצהרה (param, var, resource, module, output) ומצאנו "${kw.v}"`, kw.line);
    const line = kw.line;
    if (kw.v === 'param' || kw.v === 'output') {
      const name = p.eat().v;
      // type may be a name or a union; skip up to '=' or end of line
      while (!p.is('=') && !p.isNl() && !p.eof()) p.eat();
      let value: Node | undefined;
      if (p.is('=')) {
        p.eat();
        value = p.value();
      }
      items.push({ kind: kw.v, name, ...(value ? { value } : {}), line });
    } else if (kw.v === 'var') {
      const name = p.eat().v;
      p.expect('=');
      items.push({ kind: 'var', name, value: p.value(), line });
    } else if (kw.v === 'resource' || kw.v === 'module') {
      const name = p.eat().v;
      const ty = p.eat();
      if (ty.t !== 'str') throw new IacParseError(`אחרי שם המשאב ${name} ציפינו לסוג בגרשיים, למשל 'Microsoft.Storage/storageAccounts@2023-01-01'`, ty.line);
      const [type, version] = ty.v.split('@');
      let existing = false;
      if (p.tok.t === 'id' && p.tok.v === 'existing') {
        existing = true;
        p.eat();
      }
      p.expect('=');
      if (p.tok.t === 'id' && p.tok.v === 'if') {
        p.eat();
        p.expect('(');
        let depth = 1;
        while (depth > 0 && !p.eof()) {
          if (p.is('(')) depth++;
          else if (p.is(')')) depth--;
          p.i++;
        }
      }
      const value = p.value();
      items.push({ kind: kw.v, name, type: type as string, ...(version ? { version } : {}), existing, value, line });
    } else {
      // targetScope, metadata, import, using, type, func: not interesting, skip the statement
      let depth = 0;
      while (!p.eof() && !(p.isNl() && depth === 0)) {
        if (p.tok.t === 'p' && '([{'.includes(p.tok.v)) depth++;
        else if (p.tok.t === 'p' && ')]}'.includes(p.tok.v)) depth--;
        p.i++;
      }
      items.push({ kind: 'other', name: kw.v, line });
    }
    if (!p.isNl() && !p.eof()) throw new IacParseError(`אחרי ההצהרה ציפינו לסוף שורה ומצאנו "${p.tok.v}"`, p.tok.line);
  }
  return items;
}

/* -------------------------------------------------------------- evaluation */

export interface Scope {
  vars: Map<string, Node>;
  locals: Map<string, Node>;
}

export type Val = string | number | boolean | null | Val[] | { [k: string]: Val } | Ref | Unknown;

export function evalNode(n: Node, scope: Scope, depth = 0): Val {
  if (depth > 20) return new Unknown('depth');
  switch (n.k) {
    case 'lit':
      return n.v;
    case 'unk':
      return new Unknown(n.text);
    case 'ref': {
      if (n.text.startsWith('var.') || n.text.startsWith('local.')) {
        const [kind, name] = n.text.split('.', 2) as [string, string];
        const src = (kind === 'var' ? scope.vars : scope.locals).get(name);
        return src ? evalNode(src, scope, depth + 1) : new Unknown(n.text);
      }
      if (!n.text.includes('.') && !n.text.includes('::')) {
        const src = scope.vars.get(n.text) ?? scope.locals.get(n.text);
        if (src) return evalNode(src, scope, depth + 1);
      }
      return new Ref(n.text);
    }
    case 'tpl': {
      let unknown = false;
      const out = n.raw.replace(/\$\{([^}]*)\}/g, (_all, expr: string) => {
        const v = evalNode({ k: 'ref', text: expr.trim() }, scope, depth + 1);
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
        unknown = true;
        return '';
      });
      return unknown ? new Unknown(n.raw) : out;
    }
    case 'list':
      return n.items.map((x) => evalNode(x, scope, depth + 1));
    case 'obj': {
      const o: { [k: string]: Val } = {};
      for (const [k, v] of n.entries) o[k] = evalNode(v, scope, depth + 1);
      return o;
    }
    case 'call': {
      const args = n.args.map((a) => evalNode(a, scope, depth + 1));
      if (n.fn === 'jsonencode' || n.fn === 'tolist' || n.fn === 'toset') return args[0] ?? null;
      if (n.fn === 'merge' && args.every((a) => isObject(a) && !(a instanceof Ref) && !(a instanceof Unknown))) return Object.assign({}, ...(args as Array<{ [k: string]: Val }>));
      if (n.fn === 'concat' && args.every(Array.isArray)) return (args as Val[][]).flat();
      if (n.fn === 'lower' && typeof args[0] === 'string') return args[0].toLowerCase();
      if (n.fn === 'upper' && typeof args[0] === 'string') return args[0].toUpperCase();
      return new Unknown(`${n.fn}()`);
    }
  }
}

/** Flatten nested values to dotted keys: `versioning.enabled`, `ingress.0.from_port`. Ref and Unknown stay as leaves. */
export function flatten(v: Val, prefix: string, out: Map<string, Val>): void {
  if (v instanceof Ref || v instanceof Unknown || v === null || typeof v !== 'object') {
    out.set(prefix, v);
    return;
  }
  if (Array.isArray(v)) {
    if (v.every((x) => x === null || typeof x !== 'object' || x instanceof Ref || x instanceof Unknown)) {
      out.set(prefix, v);
      v.forEach((x, i) => flatten(x, `${prefix}.${i}`, out));
      return;
    }
    v.forEach((x, i) => flatten(x, `${prefix}.${i}`, out));
    return;
  }
  for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
}

export type { Node };
