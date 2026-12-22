import { COMMANDS, NOT_SIMULATED, type Ctx } from './commands';
import { abs, baseOf, lookup, parentOf, putFile } from './fs';
import { braceExpand, expandGlob, hasMeta } from './glob';
import { parse, type Simple, type Stmt, type Word } from './parse';
import { TermError, type RunResult, type Session } from './types';

/** The interpreter: expansion, pipelines, redirects, `&&` `||` `;`, `for`, `if`, scripts and `$(...)`. */

interface Sink {
  /** what the learner sees, in order (stdout of the last stage and every stderr) */
  show: string[];
  /** stdout of the last stages only */
  stdout: string[];
  /** stderr texts (also in `show`) */
  err: string[];
}

const fail = (sink: Sink, text: string) => {
  sink.show.push(text);
  sink.err.push(text);
};

class ExitSignal extends Error {
  constructor(readonly status: number) {
    super('exit');
  }
}

const MAX_STEPS = 4000;
const MAX_DEPTH = 8;

const escapeGlob = (t: string) => t.replace(/[*?[\\]/g, '\\$&');

// expansion --------------------------------------------------------------------------------------------------------

function expandVars(s: Session, text: string, depth: number): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch === '\u0000') {
      out += text[++i] ?? '';
    } else if (ch === '$') {
      const next = text[i + 1];
      if (next === '(') {
        let d = 0;
        let j = i + 1;
        for (; j < text.length; j++) {
          if (text[j] === '(') d++;
          else if (text[j] === ')' && --d === 0) break;
        }
        const inner = text.slice(i + 2, j);
        out += inner.startsWith('(') && inner.endsWith(')') ? arithmetic(s, inner.slice(1, -1), depth) : substitute(s, inner, depth);
        i = j;
      } else if (next === '{') {
        const end = text.indexOf('}', i);
        const body = text.slice(i + 2, end === -1 ? text.length : end);
        const m = /^([A-Za-z_]\w*|\d+)(?::?-(.*))?$/.exec(body);
        const v = m ? lookupVar(s, m[1] as string) : '';
        out += v === '' && m?.[2] !== undefined ? m[2] : v;
        i = end === -1 ? text.length : end;
      } else if (next !== undefined && /[A-Za-z_]/.test(next)) {
        const m = /^[A-Za-z_]\w*/.exec(text.slice(i + 1)) as RegExpExecArray;
        out += lookupVar(s, m[0]);
        i += m[0].length;
      } else if (next !== undefined && /[0-9?#$@*]/.test(next)) {
        out += lookupVar(s, next);
        i++;
      } else out += '$';
    } else out += ch;
  }
  return out;
}

/** `$(( ... ))` with integers, variables, + - * / % and parentheses. */
function arithmetic(s: Session, src: string, depth: number): string {
  const text = expandVars(s, src, depth).replace(/[A-Za-z_]\w*/g, (n) => lookupVar(s, n) || '0');
  const toks = text.match(/\d+|[-+*/%()]|\S/g) ?? [];
  let p = 0;
  const bad = () => new TermError(`bash: ${src.trim()}: arithmetic syntax error (this simulator knows + - * / % and parentheses)`);
  const atom = (): number => {
    const t = toks[p++];
    if (t === '-') return -atom();
    if (t === '+') return atom();
    if (t === '(') {
      const v = sum();
      if (toks[p++] !== ')') throw bad();
      return v;
    }
    if (!t || !/^\d+$/.test(t)) throw bad();
    return Number(t);
  };
  const product = (): number => {
    let v = atom();
    while (toks[p] === '*' || toks[p] === '/' || toks[p] === '%') {
      const op = toks[p++];
      const b = atom();
      if (op !== '*' && b === 0) throw new TermError(`bash: ${src.trim()}: division by 0`);
      v = op === '*' ? v * b : op === '/' ? Math.trunc(v / b) : v % b;
    }
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (toks[p] === '+' || toks[p] === '-') v = toks[p++] === '+' ? v + product() : v - product();
    return v;
  };
  if (toks.length === 0) return '0';
  const v = sum();
  if (p < toks.length) throw bad();
  return String(v + 0);
}

function lookupVar(s: Session, name: string): string {
  if (name === '?') return String(s.status);
  if (name === '$') return '4242';
  if (name === '@' || name === '*') {
    const n = Number(s.env['#'] ?? 0);
    return Array.from({ length: n }, (_, k) => s.env[String(k + 1)] ?? '').join(' ');
  }
  return s.env[name] ?? '';
}

function substitute(s: Session, code: string, depth: number): string {
  if (depth >= MAX_DEPTH) throw new TermError('bash: command substitution nested too deeply');
  const sink: Sink = { show: [], stdout: [], err: [] };
  const saved = { cwd: s.cwd, env: { ...s.env }, exported: [...s.exported] };
  try {
    runStmts(s, parse(code), sink, depth + 1);
  } catch (e) {
    if (!(e instanceof ExitSignal)) throw e;
  }
  // a command substitution runs in a subshell: its cd and variables do not leak out, its errors still show
  s.cwd = saved.cwd;
  s.env = saved.env;
  s.exported = saved.exported;
  pendingErr.push(...sink.err);
  return sink.stdout.join('').replace(/\n+$/, '');
}
let pendingErr: string[] = [];

function expandWords(s: Session, words: Word[], depth: number): string[] {
  const out: string[] = [];
  for (const w of words) {
    const allBare = w.every((p) => p.q === 'n');
    const raw = w.map((p) => p.text).join('');
    const variants = allBare && !raw.includes('$(') ? braceExpand(raw) : [null];
    for (const v of variants) {
      if (v !== null) {
        let t = v;
        if (t === '~' || t.startsWith('~/')) t = (s.env.HOME ?? '/') + t.slice(1);
        const hadVar = t.includes('$');
        const value = expandVars(s, t, depth);
        if (hadVar) {
          const parts = value.split(/\s+/).filter(Boolean);
          for (const part of parts) out.push(...(hasMeta(part) ? expandGlob(s, part) : [part]));
        } else out.push(...(hasMeta(value) ? expandGlob(s, value) : [value]));
      } else {
        let value = '';
        let pattern = '';
        let bareMeta = false;
        w.forEach((p, idx) => {
          if (p.q === 's') {
            value += p.text;
            pattern += escapeGlob(p.text);
          } else {
            let t = p.text;
            if (p.q === 'n' && idx === 0 && (t === '~' || t.startsWith('~/'))) t = (s.env.HOME ?? '/') + t.slice(1);
            const e = expandVars(s, t, depth);
            value += e;
            pattern += p.q === 'd' ? escapeGlob(e) : e;
            if (p.q === 'n' && hasMeta(e)) bareMeta = true;
          }
        });
        if (bareMeta) out.push(...expandGlob(s, pattern));
        else out.push(value);
      }
    }
  }
  return out;
}

/** The value side of `NAME=value`: variables expand, but the result is never split or globbed. */
function assignText(s: Session, w: Word, depth: number): string {
  return w
    .map((p) => (p.q === 's' ? p.text : expandVars(s, p.q === 'n' ? p.text.replace(/=~(?=\/|$)/, `=${s.env.HOME ?? '/'}`) : p.text, depth)))
    .join('');
}

// running ----------------------------------------------------------------------------------------------------------

function step(s: Session): void {
  if (++s.steps > MAX_STEPS) throw new TermError('bash: too many steps: the simulator stopped a runaway script');
}

function flushPending(sink: Sink): void {
  for (const t of pendingErr) fail(sink, t);
  pendingErr = [];
}

function runStmts(s: Session, stmts: Stmt[], sink: Sink, depth: number): number {
  let status = s.status;
  for (const st of stmts) {
    step(s);
    if (st.k === 'chain') {
      for (const part of st.parts) {
        if (part.op === '&&' && status !== 0) continue;
        if (part.op === '||' && status === 0) continue;
        status = runPipe(s, part.pipe, sink, depth);
        s.status = status;
      }
    } else if (st.k === 'for') {
      for (const item of expandWords(s, st.list, depth)) {
        s.env[st.v] = item;
        status = runStmts(s, st.body, sink, depth);
      }
    } else {
      let ran = false;
      for (const arm of st.arms) {
        runStmts(s, arm.cond, sink, depth);
        if (s.status === 0) {
          status = runStmts(s, arm.then, sink, depth);
          ran = true;
          break;
        }
      }
      if (!ran) status = st.other ? runStmts(s, st.other, sink, depth) : 0;
      s.status = status;
    }
  }
  return status;
}

function runPipe(s: Session, pipe: Simple[], sink: Sink, depth: number): number {
  let input: string | null = null;
  let status = 0;
  pipe.forEach((cmd, i) => {
    const last = i === pipe.length - 1;
    const res = runSimple(s, cmd, input, sink, depth);
    flushPending(sink);
    status = res.status;
    input = res.stdout;
    if (last && res.stdout) {
      sink.show.push(res.stdout);
      sink.stdout.push(res.stdout);
    }
  });
  return status;
}

interface Opened {
  path: string;
  append: boolean;
}

function openOut(s: Session, target: string, append: boolean, sink: Sink): Opened | 'null' | null {
  if (target === '/dev/null') return 'null';
  const p = abs(s, target);
  const old = lookup(s, p);
  const parent = lookup(s, parentOf(p));
  if (old && old.t === 'd') return fail(sink, `bash: ${target}: Is a directory\n`), null;
  if (!parent || parent.t !== 'd') return fail(sink, `bash: ${target}: No such file or directory\n`), null;
  if (old ? old.t === 'f' && !(old.m & 0o200) : !(parent.m & 0o200)) return fail(sink, `bash: ${target}: Permission denied\n`), null;
  if (!old) putFile(s, p, '');
  else if (!append && old.t === 'f') old.c = '';
  return { path: p, append };
}

function runSimple(s: Session, cmd: Simple, pipeIn: string | null, sink: Sink, depth: number): { stdout: string; status: number } {
  let stdin = pipeIn;
  let outTo: Opened | 'null' | null = null;
  let errTo: Opened | 'null' | 'out' | null = null;
  for (const r of cmd.redirs) {
    if (r.op === '2>&1') {
      // where stdout goes at this moment: `> f 2>&1` sends both to f, `2>&1 > f` leaves the errors on the screen
      errTo = outTo ?? 'out';
      continue;
    }
    const target = expandWords(s, [r.target as Word], depth)[0] ?? '';
    if (r.op === '<') {
      const n = lookup(s, abs(s, target));
      if (!n) return fail(sink, `bash: ${target}: No such file or directory\n`), { stdout: '', status: 1 };
      if (n.t !== 'f') return fail(sink, `bash: ${target}: Is a directory\n`), { stdout: '', status: 1 };
      if (!(n.m & 0o400)) return fail(sink, `bash: ${target}: Permission denied\n`), { stdout: '', status: 1 };
      stdin = n.c;
    } else {
      const o = openOut(s, target, r.op.endsWith('>>'), sink);
      if (o === null) return { stdout: '', status: 1 };
      if (r.op.startsWith('2')) errTo = o;
      else outTo = o;
    }
  }
  const isAssign = (w: Word) => w[0]?.q === 'n' && /^[A-Za-z_]\w*=/.test(w[0].text);
  const firstCmd = cmd.words.findIndex((w) => !isAssign(w));
  const assigns = (firstCmd === -1 ? cmd.words : cmd.words.slice(0, firstCmd)).map((w) => {
    const text = assignText(s, w, depth);
    return [text.slice(0, text.indexOf('=')), text.slice(text.indexOf('=') + 1)] as const;
  });
  const argv = expandWords(s, firstCmd === -1 ? [] : cmd.words.slice(firstCmd), depth);
  flushPending(sink);
  // `NAME=value` alone sets a shell variable
  if (argv.length === 0) {
    for (const [k, v] of assigns) s.env[k] = v;
    return { stdout: '', status: 0 };
  }
  // `NAME=value cmd`: only that command sees it
  const before = { env: { ...s.env }, exported: [...s.exported] };
  for (const [k, v] of assigns) {
    s.env[k] = v;
    if (!s.exported.includes(k)) s.exported.push(k);
  }
  const errText: string[] = [];
  const res = runArgv(s, argv, stdin, sink, depth, (t) => {
    if (errTo === 'out') errText.push(t);
    else if (errTo === 'null') return;
    else if (errTo !== null) errText.push(t);
    else fail(sink, t);
  });
  for (const [k] of assigns) {
    if (before.env[k] === undefined) delete s.env[k];
    else s.env[k] = before.env[k] as string;
    if (!before.exported.includes(k)) s.exported = s.exported.filter((n) => n !== k);
  }
  let stdout = res.stdout;
  if (outTo === 'null') stdout = '';
  else if (outTo !== null) {
    writeTo(s, outTo, stdout);
    stdout = '';
  }
  if (errTo === 'out') stdout += errText.join('');
  else if (errTo !== null && errTo !== 'null') writeTo(s, errTo, errText.join(''));
  return { stdout, status: res.status };
}

function writeTo(s: Session, o: Opened, text: string): void {
  const n = s.nodes[o.path];
  if (n && n.t === 'f') n.c += text;
}

/** Run one command by name. `err` receives stderr text. */
function runArgv(s: Session, argv: string[], stdin: string | null, sink: Sink, depth: number, err: (t: string) => void): { stdout: string; status: number } {
  step(s);
  const name = argv[0] as string;
  const args = argv.slice(1);
  let out = '';
  const ctx: Ctx = {
    s,
    args,
    stdin,
    out: (t) => {
      out += t;
    },
    err,
    exec: (a, input) => runArgv(s, a, input, sink, depth + 1, err),
    script: (src, a, sameShell) => {
      const r = runScript(s, src, a, depth + 1, err, 'bash', sameShell);
      out += r.stdout;
      return r.status;
    },
  };
  if (name.includes('/')) {
    const p = abs(s, name);
    const n = lookup(s, p);
    if (!n) return err(`bash: ${name}: No such file or directory\n`), { stdout: '', status: 127 };
    if (n.t === 'd') return err(`bash: ${name}: Is a directory\n`), { stdout: '', status: 126 };
    if (n.t === 'f' && !(n.m & 0o100)) return err(`bash: ${name}: Permission denied\n`), { stdout: '', status: 126 };
    if (n.t === 'f' && /^#!.*(python|node|perl|ruby)/.test(n.c)) return err(`bash: ${name}: this script needs ${/python|node|perl|ruby/.exec(n.c.split('\n')[0] ?? '')?.[0]}, which is not part of the simulator\n`), { stdout: '', status: 126 };
    s.used.push(baseOf(p));
    return n.t === 'f' ? runScript(s, n.c, args, depth + 1, err, name) : { stdout: '', status: 0 };
  }
  const fn = COMMANDS[name];
  if (!fn) {
    const note = NOT_SIMULATED[name];
    err(note ? `bash: ${name}: ${note}\n` : `bash: ${name}: command not found\n`);
    return { stdout: '', status: 127 };
  }
  s.used.push(name);
  const status = fn(ctx);
  if (name === 'exit') throw new ExitSignal(status);
  return { stdout: out, status };
}

/** Run a script text; its stdout is the command's stdout, its stderr goes to `err`. */
function runScript(s: Session, src: string, args: string[], depth: number, err: (t: string) => void, name = 'bash', sameShell = false): { stdout: string; status: number } {
  if (depth >= MAX_DEPTH) throw new TermError('bash: scripts nested too deeply');
  // a script is a child process: it sees only exported variables, and its cd and variables end with it (`source` runs in place)
  const parent = { env: s.env, cwd: s.cwd, exported: s.exported };
  if (!sameShell) {
    s.env = Object.fromEntries(s.exported.filter((k) => s.env[k] !== undefined).map((k) => [k, s.env[k] as string]));
    s.exported = [...s.exported];
  }
  const saved: Record<string, string | undefined> = {};
  const keys = ['0', '#', ...Array.from({ length: 9 }, (_, i) => String(i + 1))];
  for (const k of keys) saved[k] = s.env[k];
  s.env['0'] = name;
  s.env['#'] = String(args.length);
  args.slice(0, 9).forEach((a, i) => {
    s.env[String(i + 1)] = a;
  });
  let status: number;
  const local: Sink = { show: [], stdout: [], err: [] };
  try {
    status = runStmts(s, parse(src), local, depth);
  } catch (e) {
    if (e instanceof ExitSignal) status = e.status;
    else if (e instanceof TermError) {
      local.err.push(`${e.message}\n`);
      status = 2;
    } else throw e;
  }
  if (!sameShell) Object.assign(s, parent);
  else for (const k of keys) {
    if (saved[k] === undefined) delete s.env[k];
    else s.env[k] = saved[k] as string;
  }
  for (const t of local.err) err(t);
  return { stdout: local.stdout.join(''), status };
}

/** Run one command line (or a pasted multi-line script) in the session. Never throws. */
export function execute(s: Session, line: string): RunResult {
  const cmd = line.trim();
  if (!cmd) return { out: '', stdout: '', ok: true, status: s.status };
  const sink: Sink = { show: [], stdout: [], err: [] };
  s.steps = 0;
  pendingErr = [];
  let status: number;
  try {
    status = runStmts(s, parse(cmd), sink, 0);
    flushPending(sink);
  } catch (e) {
    if (e instanceof ExitSignal) status = e.status;
    else if (e instanceof TermError) {
      fail(sink, `${e.message}\n`);
      status = 2;
    } else throw e;
  }
  s.status = status;
  const out = sink.show.join('').replace(/\n$/, '');
  const stdout = sink.stdout.join('');
  s.log.push({ cmd, out, stdout, status });
  return { out, stdout, ok: status === 0, status };
}
