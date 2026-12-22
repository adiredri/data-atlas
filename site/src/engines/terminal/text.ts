import { abs, lookup, putFile } from './fs';
import { breToJs } from './re';
import type { Command, Ctx } from './commands';

/** `sed` (s, d, p) and `awk` (a small subset), enough for the one-liners in the lessons. */

const lines = (t: string): string[] => {
  if (t === '') return [];
  const l = t.split('\n');
  if (l[l.length - 1] === '') l.pop();
  return l;
};

function readInput(c: Ctx, tool: string, files: string[]): { text: string; bad: boolean } {
  if (files.length === 0) return { text: c.stdin ?? '', bad: false };
  let text = '';
  let bad = false;
  for (const f of files) {
    const n = lookup(c.s, abs(c.s, f));
    if (!n) {
      c.err(`${tool}: ${f}: No such file or directory\n`);
      bad = true;
    } else if (n.t !== 'f') {
      c.err(`${tool}: ${f}: Is a directory\n`);
      bad = true;
    } else if (!(n.m & 0o400)) {
      c.err(`${tool}: ${f}: Permission denied\n`);
      bad = true;
    } else text += n.c.endsWith('\n') || n.c === '' ? n.c : `${n.c}\n`;
  }
  return { text, bad };
}

// sed ----------------------------------------------------------------------------------------------------------------

export const sed: Command = (c) => {
  let quiet = false;
  let inPlace = false;
  let backup = '';
  let extended = false;
  const scripts: string[] = [];
  const files: string[] = [];
  for (let i = 0; i < c.args.length; i++) {
    const a = c.args[i] as string;
    if (a === '-n') quiet = true;
    else if (a.startsWith('-i')) {
      inPlace = true;
      backup = a.slice(2);
    }
    else if (a === '-E' || a === '-r') extended = true;
    else if (a === '-e') scripts.push(c.args[++i] ?? '');
    else if (a.startsWith('-') && a.length > 1) return c.err(`sed: unknown option ${a}\n`), 1;
    else if (scripts.length === 0) scripts.push(a);
    else files.push(a);
  }
  if (scripts.length === 0) return c.err('Usage: sed [OPTION]... {script} [input-file]...\n'), 1;
  type Cmd = { from?: number; to?: number; last?: boolean; re?: RegExp; op: string; sub?: { re: RegExp; repl: string; g: boolean; p: boolean } };
  const cmds: Cmd[] = [];
  for (const sc of scripts.join('\n').split('\n').flatMap((l) => (/^\s*s/.test(l) ? [l] : l.split(';')))) {
    const text = sc.trim();
    if (!text) continue;
    const m = /^(?:(\d+)(?:,(\d+))?|(\$)|\/((?:[^/\\]|\\.)*)\/)?\s*(.*)$/.exec(text);
    if (!m) return c.err(`sed: -e expression #1: unknown command\n`), 1;
    const cmd: Cmd = { op: '' };
    if (m[1]) {
      cmd.from = Number(m[1]);
      cmd.to = m[2] ? Number(m[2]) : cmd.from;
    }
    if (m[3]) cmd.last = true;
    if (m[4] !== undefined) cmd.re = new RegExp(extended ? m[4] : breToJs(m[4]));
    const rest = m[5] as string;
    if (rest === 'd' || rest === 'p') cmd.op = rest;
    else if (rest.startsWith('s') && rest.length > 3) {
      const d = rest[1] as string;
      const parts: string[] = [];
      let cur = '';
      let i = 2;
      for (; i < rest.length; i++) {
        if (rest[i] === '\\' && rest[i + 1] === d) {
          cur += d;
          i++;
        } else if (rest[i] === '\\') {
          cur += rest[i] + (rest[i + 1] ?? '');
          i++;
        } else if (rest[i] === d) {
          parts.push(cur);
          cur = '';
          if (parts.length === 2) break;
        } else cur += rest[i];
      }
      if (parts.length < 2) return c.err(`sed: -e expression #1: unterminated \`s' command\n`), 1;
      const flags = rest.slice(i + 1).trim();
      if (!/^[gpiI]*$/.test(flags)) return c.err(`sed: the flags \`${flags}' are not available in this simulator (it knows g, p and i)\n`), 1;
      try {
        cmd.sub = {
          re: new RegExp(extended ? (parts[0] as string) : breToJs(parts[0] as string), /i/i.test(flags) ? 'i' : ''),
          repl: (parts[1] as string).replace(/\\([\s\S])|&|\$/g, (t, e: string | undefined) => (e === undefined ? (t === '&' ? '$&' : '$$') : e === 'n' ? '\n' : /[1-9]/.test(e) ? `$${e}` : e === '0' ? '$&' : e === '$' ? '$$' : e)),
          g: flags.includes('g'),
          p: flags.includes('p'),
        };
      } catch {
        return c.err('sed: -e expression #1: invalid regular expression\n'), 1;
      }
      cmd.op = 's';
    } else return c.err(`sed: -e expression #1: unknown command: \`${rest}'\n`), 1;
    cmds.push(cmd);
  }
  const { text, bad } = readInput(c, 'sed', files);
  const src = lines(text);
  const out: string[] = [];
  src.forEach((line0, i) => {
    let line: string | null = line0;
    for (const cmd of cmds) {
      if (line === null) break;
      const n = i + 1;
      const hit = cmd.from !== undefined ? n >= cmd.from && n <= (cmd.to as number) : cmd.last ? n === src.length : cmd.re ? cmd.re.test(line) : true;
      if (!hit) continue;
      if (cmd.op === 'd') line = null;
      else if (cmd.op === 'p') {
        out.push(line);
      } else if (cmd.sub) {
        const before: string = line;
        line = line.replace(cmd.sub.g ? new RegExp(cmd.sub.re.source, `g${cmd.sub.re.flags}`) : cmd.sub.re, cmd.sub.repl);
        if (cmd.sub.p && line !== before) {
          out.push(line);
        }
      }
    }
    if (line !== null && !quiet) out.push(line);
  });
  if (inPlace) {
    for (const f of files) {
      const p = abs(c.s, f);
      const n = lookup(c.s, p);
      if (n && n.t === 'f' && backup) putFile(c.s, `${p}${backup}`, n.c, n.m);
      if (n && n.t === 'f') putFile(c.s, p, out.length ? `${out.join('\n')}\n` : '');
    }
  } else c.out(out.length ? `${out.join('\n')}\n` : '');
  return bad ? 2 : 0;
};

// awk ----------------------------------------------------------------------------------------------------------------

type Val = string | number;
interface AwkState {
  fields: string[];
  line: string;
  nr: number;
  vars: Record<string, Val>;
  arrs: Record<string, Map<string, Val>>;
}

const isNum = (v: Val) => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)));
const toNum = (v: Val) => (typeof v === 'number' ? v : Number(v) || 0);
const toStr = (v: Val) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(+v.toPrecision(6))) : v);

type Tk = { k: 'num' | 'str' | 'name' | 're' | 'op'; v: string };

function lex(src: string): Tk[] {
  const out: Tk[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i] as string;
    if (/\s/.test(ch)) i++;
    else if (/[0-9.]/.test(ch)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(src.slice(i)) ?? ['.'];
      const num = m[0] as string;
      out.push({ k: 'num', v: num });
      i += num.length;
    } else if (ch === '"') {
      let t = '';
      i++;
      while (i < src.length && src[i] !== '"') {
        if (src[i] === '\\' && src[i + 1] === 'n') {
          t += '\n';
          i += 2;
        } else if (src[i] === '\\' && src[i + 1] === 't') {
          t += '\t';
          i += 2;
        } else t += src[i++];
      }
      i++;
      out.push({ k: 'str', v: t });
    } else if (ch === '/' ) {
      const prev = out[out.length - 1];
      if (!prev || (prev.k === 'op' && prev.v !== ')')) {
        let t = '';
        i++;
        while (i < src.length && src[i] !== '/') t += src[i] === '\\' && src[i + 1] === '/' ? ((i += 2), '/') : src[i++];
        i++;
        out.push({ k: 're', v: t });
      } else {
        out.push({ k: 'op', v: '/' });
        i++;
      }
    } else if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i)) as RegExpExecArray;
      out.push({ k: 'name', v: m[0] });
      i += m[0].length;
    } else {
      const two = src.slice(i, i + 2);
      const op = ['==', '!=', '<=', '>=', '&&', '||', '!~', '+=', '-=', '*=', '/=', '++', '--'].includes(two) ? two : ch;
      out.push({ k: 'op', v: op });
      i += op.length;
    }
  }
  return out;
}

function evaluator(toks: Tk[], st: AwkState) {
  let p = 0;
  const peek = () => toks[p];
  const isOp = (...v: string[]) => peek()?.k === 'op' && v.includes((peek() as Tk).v);
  const field = (n: number): Val => (n === 0 ? st.line : (st.fields[n - 1] ?? ''));
  const primary = (): Val => {
    const t = toks[p++];
    if (!t) return '';
    if (t.k === 'num') return Number(t.v);
    if (t.k === 'str') return t.v;
    if (t.k === 're') return new RegExp(t.v).test(st.line) ? 1 : 0;
    if (t.k === 'name') {
      if (t.v === 'NR') return st.nr;
      if (t.v === 'NF') return st.fields.length;
      if (isOp('[')) {
        p++;
        const key = toStr(or());
        p++;
        return st.arrs[t.v]?.get(key) ?? '';
      }
      if (['length', 'toupper', 'tolower', 'substr', 'int'].includes(t.v)) {
        if (!isOp('(')) return t.v === 'length' ? st.line.length : '';
        p++;
        const args: Val[] = [];
        while (!isOp(')') && p < toks.length) {
          args.push(or());
          if (isOp(',')) p++;
        }
        p++;
        const a0 = args[0] ?? st.line;
        if (t.v === 'length') return toStr(a0).length;
        if (t.v === 'toupper') return toStr(a0).toUpperCase();
        if (t.v === 'tolower') return toStr(a0).toLowerCase();
        if (t.v === 'int') return Math.trunc(toNum(a0));
        const from = Math.max(1, Math.trunc(toNum(args[1] ?? 1)));
        const len = args[2] === undefined ? undefined : Math.trunc(toNum(args[2]));
        return toStr(a0).substr(from - 1, len);
      }
      return st.vars[t.v] ?? '';
    }
    if (t.v === '$') {
      const n = unary();
      return field(Math.trunc(toNum(n)));
    }
    if (t.v === '(') {
      const v = or();
      p++;
      return v;
    }
    if (t.v === '-') return -toNum(unary());
    if (t.v === '!') return toNum(unary()) ? 0 : 1;
    return '';
  };
  const unary = (): Val => primary();
  const mul = (): Val => {
    let a = unary();
    while (isOp('*', '/', '%')) {
      const op = (toks[p++] as Tk).v;
      const b = toNum(unary());
      a = op === '*' ? toNum(a) * b : op === '/' ? toNum(a) / b : toNum(a) % b;
    }
    return a;
  };
  const add = (): Val => {
    let a = mul();
    while (isOp('+', '-')) {
      const op = (toks[p++] as Tk).v;
      const b = toNum(mul());
      a = op === '+' ? toNum(a) + b : toNum(a) - b;
    }
    return a;
  };
  const concat = (): Val => {
    let a = add();
    while (peek() && (peek() as Tk).k !== 'op' ? true : isOp('$', '(')) {
      if (peek()?.k === 'name' && ['in'].includes((peek() as Tk).v)) break;
      a = toStr(a) + toStr(add());
    }
    return a;
  };
  const cmp = (): Val => {
    const a = concat();
    if (peek()?.k === 'name' && (peek() as Tk).v === 'in') {
      p++;
      const arr = (toks[p++] as Tk).v;
      return st.arrs[arr]?.has(toStr(a)) ? 1 : 0;
    }
    if (isOp('==', '!=', '<', '>', '<=', '>=', '~', '!~')) {
      const op = (toks[p++] as Tk).v;
      if (op === '~' || op === '!~') {
        const rt = toks[p];
        const re = rt?.k === 're' ? ((p++), rt.v) : toStr(concat());
        const m = new RegExp(re).test(toStr(a));
        return (op === '~') === m ? 1 : 0;
      }
      const b = concat();
      const numeric = isNum(a) && isNum(b);
      const x = numeric ? toNum(a) : toStr(a);
      const y = numeric ? toNum(b) : toStr(b);
      const r = op === '==' ? x === y : op === '!=' ? x !== y : op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y : x >= y;
      return r ? 1 : 0;
    }
    return a;
  };
  const and = (): Val => {
    let a = cmp();
    while (isOp('&&')) {
      p++;
      const b = cmp();
      a = toNum(a) && toNum(b) ? 1 : 0;
    }
    return a;
  };
  const or = (): Val => {
    let a = and();
    while (isOp('||')) {
      p++;
      const b = and();
      a = toNum(a) || toNum(b) ? 1 : 0;
    }
    return a;
  };
  return { or, done: () => p >= toks.length, at: () => p, skip: (n: number) => (p = n) };
}

/** Split on commas outside quotes, regex and parentheses. */
function splitTop(src: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  let quote = '';
  for (const ch of src) {
    if (quote) {
      cur += ch;
      if (ch === quote) quote = '';
    } else if (ch === '"') {
      quote = ch;
      cur += ch;
    } else if (ch === '(' || ch === '{' || ch === '[') {
      depth++;
      cur += ch;
    } else if (ch === ')' || ch === '}' || ch === ']') {
      depth--;
      cur += ch;
    } else if (ch === sep && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function format(fmt: string, args: Val[]): string {
  let i = 0;
  return fmt.replace(/%(-?)(\d*)(?:\.(\d+))?([dsfcx%])/g, (_m, left: string, width: string, prec: string | undefined, conv: string) => {
    if (conv === '%') return '%';
    const a = args[i++] ?? '';
    let out: string;
    if (conv === 'd') out = String(Math.trunc(toNum(a)));
    else if (conv === 'f') out = toNum(a).toFixed(prec === undefined ? 6 : Number(prec));
    else if (conv === 'x') out = Math.trunc(toNum(a)).toString(16);
    else if (conv === 'c') out = toStr(a).slice(0, 1);
    else out = prec === undefined ? toStr(a) : toStr(a).slice(0, Number(prec));
    const w = Number(width || 0);
    return left ? out.padEnd(w) : out.padStart(w);
  });
}

/** The text between the parentheses that open at `from`, and the index after the closing one. */
function parens(src: string, from: number): { inner: string; next: number } | null {
  let depth = 0;
  for (let i = from; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return { inner: src.slice(from + 1, i), next: i + 1 };
  }
  return null;
}

function runAction(src: string, st: AwkState, emit: (t: string) => void): void {
  const stmts = splitTop(src, ';')
    .map((x) => x.trim())
    .filter(Boolean);
  for (let k = 0; k < stmts.length; k++) {
    const stmt = stmts[k] as string;
    if (stmt.startsWith('{')) {
      runAction(stmt.replace(/^\{/, '').replace(/\}$/, ''), st, emit);
      continue;
    }
    const cond = /^if\s*\(/.exec(stmt);
    if (cond) {
      const pr = parens(stmt, stmt.indexOf('('));
      if (!pr) throw new Error(`unsupported statement: ${stmt}`);
      const thenSrc = stmt.slice(pr.next).trim();
      const hasElse = (stmts[k + 1] ?? '').startsWith('else');
      let elseSrc = '';
      if (hasElse) {
        elseSrc = (stmts[k + 1] as string).slice(4).trim();
        k++;
      }
      if (toNum(evaluator(lex(pr.inner), st).or())) runAction(thenSrc, st, emit);
      else if (hasElse) runAction(elseSrc, st, emit);
      continue;
    }
    const each = /^for\s*\(\s*([A-Za-z_]\w*)\s+in\s+([A-Za-z_]\w*)\s*\)\s*(.*)$/s.exec(stmt);
    if (each) {
      for (const key of [...(st.arrs[each[2] as string]?.keys() ?? [])]) {
        st.vars[each[1] as string] = key;
        runAction(each[3] as string, st, emit);
      }
      continue;
    }
    if (/^printf\b/.test(stmt)) {
      const parts = splitTop(stmt.slice(6).trim(), ',').map((a) => a.trim());
      const vals = parts.map((a) => evaluator(lex(a), st).or());
      emit(format(toStr(vals[0] ?? ''), vals.slice(1)));
      continue;
    }
    if (/^print\b/.test(stmt)) {
      const args = stmt.slice(5).trim();
      if (args === '') {
        emit(`${st.line}\n`);
        continue;
      }
      emit(`${splitTop(args, ',').map((a) => toStr(evaluator(lex(a), st).or())).join(' ')}\n`);
      continue;
    }
    const arr = /^([A-Za-z_]\w*)\[(.+?)\]\s*(\+\+|--|[-+*/]?=)\s*(.*)$/s.exec(stmt);
    if (arr) {
      const name = arr[1] as string;
      const key = toStr(evaluator(lex(arr[2] as string), st).or());
      const m = (st.arrs[name] ??= new Map());
      const cur = toNum(m.get(key) ?? 0);
      const op = arr[3] as string;
      if (op === '++' || op === '--') m.set(key, cur + (op === '++' ? 1 : -1));
      else {
        const v = evaluator(lex(arr[4] as string), st).or();
        m.set(key, op === '=' ? v : op === '+=' ? cur + toNum(v) : op === '-=' ? cur - toNum(v) : op === '*=' ? cur * toNum(v) : cur / toNum(v));
      }
      continue;
    }
    const inc = /^([A-Za-z_]\w*)(\+\+|--)$/.exec(stmt);
    if (inc) {
      st.vars[inc[1] as string] = toNum(st.vars[inc[1] as string] ?? 0) + (inc[2] === '++' ? 1 : -1);
      continue;
    }
    const asg = /^([A-Za-z_]\w*)\s*([-+*/]?=)\s*(.*)$/s.exec(stmt);
    if (asg) {
      const v = evaluator(lex(asg[3] as string), st).or();
      const name = asg[1] as string;
      const cur = toNum(st.vars[name] ?? 0);
      const op = asg[2] as string;
      st.vars[name] = op === '=' ? v : op === '+=' ? cur + toNum(v) : op === '-=' ? cur - toNum(v) : op === '*=' ? cur * toNum(v) : cur / toNum(v);
      continue;
    }
    throw new Error(`unsupported statement: ${stmt}`);
  }
}

export const awk: Command = (c) => {
  let sep: string | null = null;
  const vars: Record<string, Val> = {};
  const pos: string[] = [];
  for (let i = 0; i < c.args.length; i++) {
    const a = c.args[i] as string;
    if (a === '-F') sep = c.args[++i] ?? '';
    else if (a.startsWith('-F')) sep = a.slice(2);
    else if (a === '-v') {
      const [k, ...v] = (c.args[++i] ?? '').split('=');
      vars[k as string] = v.join('=');
    } else pos.push(a);
  }
  const program = pos.shift();
  if (program === undefined) return c.err('usage: awk [-F fs][-v var=value] [prog | -f progfile][file ...]\n'), 2;
  // program := [BEGIN {..}] [cond] {..} [END {..}]  (rules separated by whitespace)
  const rules: Array<{ kind: 'begin' | 'end' | 'main'; cond: string; body: string }> = [];
  let rest = program.trim();
  if (rest && !rest.includes('{')) {
    if (splitTop(rest, ',').length > 1) return c.err('awk: range patterns are not available in this simulator\n'), 2;
    rules.push({ kind: 'main', cond: rest, body: 'print' });
    rest = '';
  }
  while (rest) {
    const m = /^(BEGIN|END)?\s*([^{]*?)\s*\{/.exec(rest);
    if (!m) return c.err(`awk: syntax error in program: ${program}\n`), 2;
    let depth = 1;
    let i = m[0].length;
    for (; i < rest.length && depth > 0; i++) {
      if (rest[i] === '{') depth++;
      else if (rest[i] === '}') depth--;
    }
    rules.push({ kind: m[1] === 'BEGIN' ? 'begin' : m[1] === 'END' ? 'end' : 'main', cond: m[2] as string, body: rest.slice(m[0].length, i - 1) });
    rest = rest.slice(i).trim();
    if (!m[0].includes('{')) break;
  }
  const { text, bad } = readInput(c, 'awk', pos);
  const st: AwkState = { fields: [], line: '', nr: 0, vars, arrs: {} };
  const buf: string[] = [];
  const emit = (t: string) => buf.push(t);
  try {
    for (const r of rules) if (r.kind === 'begin') runAction(r.body, st, emit);
    for (const line of lines(text)) {
      st.nr++;
      st.line = line;
      st.fields =
        sep === null || sep === ' '
          ? line.trim().split(/\s+/).filter(Boolean)
          : sep.length === 1 && sep !== '\t'
            ? line.split(sep)
            : line.split(sep === '\\t' || sep === '\t' ? '\t' : new RegExp(sep));
      for (const r of rules) {
        if (r.kind !== 'main') continue;
        if (r.cond && !toNum(evaluator(lex(r.cond), st).or())) continue;
        runAction(r.body, st, emit);
      }
    }
    for (const r of rules) if (r.kind === 'end') runAction(r.body, st, emit);
  } catch (e) {
    return c.err(`awk: ${(e as Error).message} (this simulator runs a small awk subset)\n`), 2;
  }
  c.out(buf.join(''));
  return bad ? 2 : 0;
};
