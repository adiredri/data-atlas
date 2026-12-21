/** The `${{ ... }}` expression language of GitHub Actions (the part the course uses). Never executes anything. */

export type Val = string | number | boolean | null | Val[] | { [k: string]: Val };

export class ExprError extends Error {}

type Tok = { k: 'num' | 'str' | 'id' | 'p'; v: string };
type Ast =
  | { t: 'lit'; v: Val }
  | { t: 'id'; name: string }
  | { t: 'get'; of: Ast; key: Ast | string }
  | { t: 'call'; name: string; args: Ast[] }
  | { t: 'not'; x: Ast }
  | { t: 'bin'; op: string; a: Ast; b: Ast };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i] as string;
    if (/\s/.test(ch)) i++;
    else if (ch === "'") {
      let s = '';
      i++;
      for (;;) {
        if (i >= src.length) throw new ExprError('unterminated string literal');
        if (src[i] === "'") {
          if (src[i + 1] === "'") {
            s += "'";
            i += 2;
          } else break;
        } else s += src[i++];
      }
      i++;
      out.push({ k: 'str', v: s });
    } else if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^-?\d+(\.\d+)?/.exec(src.slice(i)) as RegExpExecArray;
      out.push({ k: 'num', v: m[0] });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][\w-]*/.exec(src.slice(i)) as RegExpExecArray;
      out.push({ k: 'id', v: m[0] });
      i += m[0].length;
    } else if ('&|=!<>'.includes(ch)) {
      const two = src.slice(i, i + 2);
      if (['&&', '||', '==', '!=', '<=', '>='].includes(two)) {
        out.push({ k: 'p', v: two });
        i += 2;
      } else if (ch === '!' || ch === '<' || ch === '>') {
        out.push({ k: 'p', v: ch });
        i++;
      } else throw new ExprError(`unexpected "${ch}" (did you mean "${ch}${ch}"?)`);
    } else if ('.[](),*'.includes(ch)) {
      out.push({ k: 'p', v: ch });
      i++;
    } else throw new ExprError(`unexpected character "${ch}"`);
  }
  return out;
}

export function parseExpr(src: string): Ast {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const eat = (v?: string): Tok => {
    const t = toks[p];
    if (!t || (v !== undefined && t.v !== v)) throw new ExprError(v ? `expected "${v}"` : 'unexpected end of the expression');
    p++;
    return t;
  };
  const primary = (): Ast => {
    const t = peek();
    if (!t) throw new ExprError('unexpected end of the expression');
    let node: Ast;
    if (t.k === 'p' && t.v === '(') {
      eat('(');
      node = or();
      eat(')');
    } else if (t.k === 'num') {
      eat();
      node = { t: 'lit', v: Number(t.v) };
    } else if (t.k === 'str') {
      eat();
      node = { t: 'lit', v: t.v };
    } else if (t.k === 'id') {
      eat();
      if (t.v === 'true' || t.v === 'false') node = { t: 'lit', v: t.v === 'true' };
      else if (t.v === 'null') node = { t: 'lit', v: null };
      else if (peek()?.v === '(') {
        eat('(');
        const args: Ast[] = [];
        if (peek()?.v !== ')') {
          args.push(or());
          while (peek()?.v === ',') {
            eat(',');
            args.push(or());
          }
        }
        eat(')');
        node = { t: 'call', name: t.v, args };
      } else node = { t: 'id', name: t.v };
    } else throw new ExprError(`unexpected "${t.v}"`);
    for (;;) {
      const n = peek();
      if (n?.v === '.') {
        eat('.');
        const k = peek();
        if (k?.v === '*') {
          eat();
          node = { t: 'get', of: node, key: '*' };
        } else {
          const id = eat();
          if (id.k !== 'id' && id.k !== 'num') throw new ExprError('expected a property name after "."');
          node = { t: 'get', of: node, key: id.v };
        }
      } else if (n?.v === '[') {
        eat('[');
        const key = or();
        eat(']');
        node = { t: 'get', of: node, key };
      } else break;
    }
    return node;
  };
  const unary = (): Ast => {
    if (peek()?.v === '!') {
      eat('!');
      return { t: 'not', x: unary() };
    }
    return primary();
  };
  const bin = (next: () => Ast, ops: string[]) => (): Ast => {
    let a = next();
    while (peek()?.k === 'p' && ops.includes((peek() as Tok).v)) {
      const op = eat().v;
      a = { t: 'bin', op, a, b: next() };
    }
    return a;
  };
  const cmp = bin(unary, ['<', '>', '<=', '>=']);
  const eq = bin(cmp, ['==', '!=']);
  const and = bin(eq, ['&&']);
  const or: () => Ast = bin(and, ['||']);
  const ast = or();
  if (p < toks.length) throw new ExprError(`unexpected "${(toks[p] as Tok).v}"`);
  return ast;
}

export interface ExprEnv {
  vars: Record<string, Val>;
  success: () => boolean;
  failure: () => boolean;
  cancelled: () => boolean;
  hashFiles: (patterns: string[]) => string;
}

export const truthy = (v: Val): boolean => !(v === false || v === 0 || v === '' || v === null);

function toNum(v: Val): number {
  if (v === null) return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') return v.trim() === '' ? 0 : Number(v);
  return Number.NaN;
}

export function toStr(v: Val | undefined): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return JSON.stringify(v);
}

function looseEq(a: Val, b: Val): boolean {
  if (typeof a === 'string' && typeof b === 'string') return a.toLowerCase() === b.toLowerCase();
  if (a === null && b === null) return true;
  if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) return a === b;
  if ((typeof a === 'object' && a !== null) || (typeof b === 'object' && b !== null)) return false;
  return toNum(a) === toNum(b);
}

function evalAst(n: Ast, env: ExprEnv): Val {
  switch (n.t) {
    case 'lit':
      return n.v;
    case 'id':
      return env.vars[n.name] ?? null;
    case 'get': {
      const of = evalAst(n.of, env);
      const key = typeof n.key === 'string' ? n.key : toStr(evalAst(n.key, env));
      if (key === '*') return Array.isArray(of) ? of : of && typeof of === 'object' ? Object.values(of) : [];
      if (Array.isArray(of)) return of[Number(key)] ?? null;
      if (of && typeof of === 'object') {
        const hit = Object.keys(of).find((k) => k.toLowerCase() === key.toLowerCase());
        return hit !== undefined ? ((of as Record<string, Val>)[hit] ?? null) : null;
      }
      return null;
    }
    case 'not':
      return !truthy(evalAst(n.x, env));
    case 'bin': {
      if (n.op === '&&') {
        const a = evalAst(n.a, env);
        return truthy(a) ? evalAst(n.b, env) : a;
      }
      if (n.op === '||') {
        const a = evalAst(n.a, env);
        return truthy(a) ? a : evalAst(n.b, env);
      }
      const a = evalAst(n.a, env);
      const b = evalAst(n.b, env);
      if (n.op === '==') return looseEq(a, b);
      if (n.op === '!=') return !looseEq(a, b);
      const x = toNum(a);
      const y = toNum(b);
      return n.op === '<' ? x < y : n.op === '>' ? x > y : n.op === '<=' ? x <= y : x >= y;
    }
    case 'call': {
      const args = n.args.map((a) => evalAst(a, env));
      const s = (i: number) => toStr(args[i]);
      switch (n.name.toLowerCase()) {
        case 'success':
          return env.success();
        case 'failure':
          return env.failure();
        case 'always':
          return true;
        case 'cancelled':
          return env.cancelled();
        case 'contains': {
          const hay = args[0];
          if (Array.isArray(hay)) return hay.some((x) => looseEq(x, args[1] ?? null));
          return s(0).toLowerCase().includes(s(1).toLowerCase());
        }
        case 'startswith':
          return s(0).toLowerCase().startsWith(s(1).toLowerCase());
        case 'endswith':
          return s(0).toLowerCase().endsWith(s(1).toLowerCase());
        case 'format':
          return s(0).replace(/\{(\d+)\}/g, (_m, i: string) => toStr(args[Number(i) + 1]));
        case 'join':
          return Array.isArray(args[0]) ? args[0].map(toStr).join(args[1] === undefined ? ',' : s(1)) : s(0);
        case 'tojson':
          return JSON.stringify(args[0] ?? null, null, 2);
        case 'fromjson':
          try {
            return JSON.parse(s(0)) as Val;
          } catch {
            throw new ExprError('fromJSON: the value is not valid JSON');
          }
        case 'hashfiles':
          return env.hashFiles(args.map(toStr));
        default:
          throw new ExprError(`unknown function "${n.name}"`);
      }
    }
  }
}

export function evalExpr(src: string, env: ExprEnv): Val {
  return evalAst(parseExpr(src), env);
}

/** Replace every `${{ ... }}` in a string. */
export function interpolate(text: string, env: ExprEnv): string {
  return text.replace(/\$\{\{([\s\S]*?)\}\}/g, (_m, e: string) => toStr(evalExpr(e, env)));
}

/** `if:` conditions may omit `${{ }}`. A condition without a status function gets an implicit `success()`. */
export function evalCondition(cond: string, env: ExprEnv): boolean {
  const inner = /^\s*\$\{\{([\s\S]*)\}\}\s*$/.exec(cond)?.[1] ?? cond;
  const ast = parseExpr(inner);
  const usesStatus = /\b(success|failure|always|cancelled)\s*\(/i.test(inner);
  const v = truthy(evalAst(ast, env));
  return usesStatus ? v : env.success() && v;
}

/** Everything the validator needs to know about one expression. */
export function analyse(src: string): { error: string | null; roots: string[]; funcs: string[] } {
  const roots: string[] = [];
  const funcs: string[] = [];
  let ast: Ast;
  try {
    ast = parseExpr(src);
  } catch (e) {
    return { error: e instanceof ExprError ? e.message : String(e), roots, funcs };
  }
  const walk = (n: Ast) => {
    if (n.t === 'id') roots.push(n.name);
    else if (n.t === 'call') {
      funcs.push(n.name);
      n.args.forEach(walk);
    } else if (n.t === 'get') {
      walk(n.of);
      if (typeof n.key !== 'string') walk(n.key);
    } else if (n.t === 'not') walk(n.x);
    else if (n.t === 'bin') {
      walk(n.a);
      walk(n.b);
    }
  };
  walk(ast);
  return { error: null, roots, funcs };
}

/** All `${{ ... }}` bodies in a string. */
export function expressionsIn(text: string): string[] {
  return [...text.matchAll(/\$\{\{([\s\S]*?)\}\}/g)].map((m) => m[1] as string);
}
