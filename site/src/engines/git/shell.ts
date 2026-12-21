import * as G from './cmd';
import * as R from './remote';
import * as P from './plumbing';
import { normPath } from './args';
import { splitLines } from './diff';
import { syncHub } from '../github/sync';
import { actionlint } from '../github/cli';
import { baseRepo } from '../github/scenarios';
import { GitError, emptyRepo, headId, newSession, parseRev, pushReflog, ancestorsOf, type Ctx, type Repo, type Session } from './model';

/**
 * The shell around the git commands: tokenising, `&&` / `;`, redirection, and the few non-git commands a lesson
 * needs to make changes (echo, cat, ls, touch, rm, mv, cp, sed, grep). Everything is simulated in memory.
 */

export interface RunResult {
  out: string;
  ok: boolean;
}

type Tok = { t: 'w'; v: string } | { t: 'op'; v: '&&' | ';' | '>' | '>>' | '|' };

function tokenize(line: string): Tok[] {
  const toks: Tok[] = [];
  let cur = '';
  let has = false;
  let i = 0;
  const flush = () => {
    if (has) toks.push({ t: 'w', v: cur });
    cur = '';
    has = false;
  };
  while (i < line.length) {
    const ch = line[i] as string;
    if (ch === "'") {
      const end = line.indexOf("'", i + 1);
      if (end === -1) throw new GitError("shell: unterminated quote (') ");
      cur += line.slice(i + 1, end);
      has = true;
      i = end + 1;
    } else if (ch === '"') {
      let j = i + 1;
      let s = '';
      while (j < line.length && line[j] !== '"') {
        if (line[j] === '\\' && (line[j + 1] === '"' || line[j + 1] === '\\' || line[j + 1] === '$')) {
          s += line[j + 1];
          j += 2;
        } else s += line[j++];
      }
      if (j >= line.length) throw new GitError('shell: unterminated quote (")');
      cur += s;
      has = true;
      i = j + 1;
    } else if (ch === '\\' && i + 1 < line.length) {
      cur += line[i + 1];
      has = true;
      i += 2;
    } else if (/\s/.test(ch)) {
      flush();
      i++;
    } else if (ch === '&' && line[i + 1] === '&') {
      flush();
      toks.push({ t: 'op', v: '&&' });
      i += 2;
    } else if (ch === ';') {
      flush();
      toks.push({ t: 'op', v: ';' });
      i++;
    } else if (ch === '>') {
      flush();
      if (line[i + 1] === '>') {
        toks.push({ t: 'op', v: '>>' });
        i += 2;
      } else {
        toks.push({ t: 'op', v: '>' });
        i++;
      }
    } else if (ch === '|') {
      flush();
      toks.push({ t: 'op', v: '|' });
      i++;
    } else {
      cur += ch;
      has = true;
      i++;
    }
  }
  flush();
  return toks;
}

const GIT: Record<string, G.Handler> = {
  init: G.init,
  config: G.config,
  add: G.add,
  rm: G.rm,
  mv: G.mv,
  restore: G.restore,
  clean: G.clean,
  status: G.status,
  diff: G.diff,
  show: G.show,
  log: G.log,
  commit: G.commit,
  switch: G.switchCmd,
  checkout: G.checkout,
  branch: G.branch,
  tag: G.tag,
  merge: G.merge,
  rebase: G.rebase,
  'cherry-pick': G.cherryPick,
  revert: G.revert,
  reset: G.reset,
  stash: G.stash,
  reflog: G.reflog,
  bisect: G.bisect,
  remote: R.remote,
  fetch: R.fetch,
  pull: R.pull,
  push: R.push,
  'ls-files': G.lsFiles,
  'rev-parse': G.revParse,
  'cat-file': P.catFile,
  'ls-tree': P.lsTree,
  'hash-object': P.hashObject,
  'write-tree': P.writeTree,
  'commit-tree': P.commitTree,
  'update-ref': P.updateRef,
  'symbolic-ref': P.symbolicRef,
  'rev-list': P.revList,
  fsck: P.fsck,
  gc: P.gc,
};

const KNOWN_UNSUPPORTED = ['blame', 'worktree', 'submodule', 'lfs', 'describe', 'shortlog', 'archive', 'format-patch', 'am', 'apply', 'filter-repo', 'notes', 'sparse-checkout', 'clone', 'grep', 'range-diff', 'maintenance', 'prune'];

export const HELP_TEXT = `Commands in the simulator:
  git init, config, add, rm, mv, restore, clean, status, diff, show, log
  git commit (-m, -a, --amend, --fixup), branch, switch, checkout, tag
  git merge (--no-ff, --squash, --abort), rebase (--onto, --continue, --abort, -i --autosquash)
  git cherry-pick, revert, reset (--soft, --mixed, --hard), stash, reflog, bisect
  git remote, fetch, pull, push, ls-files, rev-parse, rev-list
  plumbing: cat-file, ls-tree, hash-object, write-tree, commit-tree, update-ref, symbolic-ref
  housekeeping: fsck, gc (--prune=now), reflog expire
  gh pr|issue|label|workflow|run|release|secret|variable ...   (GitHub, simulated; \`gh --help\`)
  gh sim protect|env|team|role|approve|dependabot ...          (settings the real gh has no command for)
  actionlint [file]                                            (checks .github/workflows)
Files: echo "text" > file, echo "text" >> file, printf, cat, ls, touch, rm, mv, cp, sed -i, grep
Not available: an interactive editor (use -m), \`rebase -i\` without --autosquash.`;

function gitCommand(c: Ctx, args: string[]): string {
  const [sub, ...rest] = args;
  if (!sub || sub === 'help' || sub === '--help' || sub === '-h') return HELP_TEXT;
  if (sub === '--version' || sub === 'version') return 'git version 2.47.0 (Data Atlas simulator)';
  const h = GIT[sub];
  if (h) return h(c, rest);
  if (KNOWN_UNSUPPORTED.includes(sub)) throw new GitError(`git ${sub}: this command exists in real Git, but the simulator does not implement it.`);
  throw new GitError(`git: '${sub}' is not a git command. See 'git --help'.`);
}

// ---------------------------------------------------------------------------------------------------------------
// shell built-ins

function processEscapes(s: string): string {
  return s.replace(/\\(n|t|\\)/g, (_m, ch: string) => (ch === 'n' ? '\n' : ch === 't' ? '\t' : '\\'));
}

function readFile(r: Repo, path: string): string {
  const v = r.worktree[normPath(path)];
  if (v === undefined) throw new GitError(`cat: ${path}: No such file or directory`);
  return v;
}

function sedApply(text: string, script: string): string {
  let lines = splitLines(text);
  for (const cmd of script.split(';').map((x) => x.trim()).filter(Boolean)) {
    const del = /^\/(.*)\/d$/.exec(cmd);
    const num = /^(\d+)d$/.exec(cmd);
    const sub = /^s(.)(.*?)\1(.*?)\1([gI]*)$/.exec(cmd);
    if (del) {
      const re = new RegExp(del[1] as string);
      lines = lines.filter((l) => !re.test(l));
    } else if (num) {
      lines = lines.filter((_l, i) => i !== Number(num[1]) - 1);
    } else if (sub) {
      const re = new RegExp(sub[2] as string, (sub[4] as string).includes('g') ? 'g' : '');
      lines = lines.map((l) => l.replace(re, sub[3] as string));
    } else throw new GitError(`sed: unsupported expression: ${cmd}`);
  }
  return lines.length ? `${lines.join('\n')}\n` : '';
}

function builtin(c: Ctx, words: string[], redirect: { op: '>' | '>>'; file: string } | null): string {
  const r = c.r;
  const [cmd, ...a] = words;
  let out = '';
  switch (cmd) {
    case 'echo': {
      let nl = true;
      let esc = false;
      const rest = [...a];
      while (rest[0] && /^-[neE]+$/.test(rest[0])) {
        const f = rest.shift() as string;
        if (f.includes('n')) nl = false;
        if (f.includes('e')) esc = true;
      }
      let text = rest.join(' ');
      if (esc) text = processEscapes(text);
      out = text + (nl ? '\n' : '');
      break;
    }
    case 'printf': {
      const [fmt = '', ...args] = a;
      let i = 0;
      out = processEscapes(fmt).replace(/%s/g, () => args[i++] ?? '');
      break;
    }
    case 'cat':
      out = a.map((f) => readFile(r, f)).join('');
      break;
    case 'ls': {
      const showAll = a.includes('-a');
      const names = new Set<string>();
      for (const f of Object.keys(r.worktree)) {
        const top = f.includes('/') ? `${f.split('/')[0]}/` : f;
        if (!showAll && top.startsWith('.')) continue;
        names.add(top);
      }
      out = [...names].sort().join('\n') + (names.size ? '\n' : '');
      break;
    }
    case 'pwd':
      out = '/project\n';
      break;
    case 'cd':
    case 'mkdir':
    case 'clear':
    case 'true':
      break;
    case 'false':
      throw new GitError('');
    case 'touch':
      for (const f of a) if (r.worktree[normPath(f)] === undefined) r.worktree[normPath(f)] = '';
      break;
    case 'rm': {
      const files = a.filter((x) => !x.startsWith('-'));
      const force = a.some((x) => /^-\w*f/.test(x));
      for (const f of files) {
        const p = normPath(f);
        const hits = Object.keys(r.worktree).filter((k) => k === p || k.startsWith(`${p}/`));
        if (!hits.length && !force) throw new GitError(`rm: cannot remove '${f}': No such file or directory`);
        for (const k of hits) delete r.worktree[k];
      }
      break;
    }
    case 'mv':
    case 'cp': {
      const [from, to] = a.filter((x) => !x.startsWith('-'));
      if (!from || !to) throw new GitError(`${cmd}: missing file operand`);
      const v = r.worktree[normPath(from)];
      if (v === undefined) throw new GitError(`${cmd}: cannot stat '${from}': No such file or directory`);
      r.worktree[normPath(to)] = v;
      if (cmd === 'mv') delete r.worktree[normPath(from)];
      break;
    }
    case 'sed': {
      const inplace = a.includes('-i');
      const rest = a.filter((x) => x !== '-i' && x !== '-e');
      const [script, file] = rest;
      if (!script || !file) throw new GitError('usage: sed -i \'s/old/new/\' file');
      const res = sedApply(readFile(r, file), script);
      if (inplace) r.worktree[normPath(file)] = res;
      else out = res;
      break;
    }
    case 'grep': {
      const flags = a.filter((x) => x.startsWith('-'));
      const rest = a.filter((x) => !x.startsWith('-'));
      const [pat = '', ...files] = rest;
      const re = new RegExp(pat, flags.some((f) => f.includes('i')) ? 'i' : '');
      const hits: string[] = [];
      for (const f of files) splitLines(readFile(r, f)).forEach((l, i) => re.test(l) !== flags.some((x) => x.includes('v')) && hits.push(`${files.length > 1 ? `${f}:` : ''}${flags.some((x) => x.includes('n')) ? `${i + 1}:` : ''}${l}`));
      if (!hits.length) throw new GitError('');
      out = flags.some((f) => f.includes('q')) ? '' : `${hits.join('\n')}\n`;
      break;
    }
    case 'gh':
      return R.gh(c, a);
    case 'actionlint':
      return actionlint(c, a);
    default:
      throw new GitError(`${cmd}: command not found. Try "help" to see the commands available here.`);
  }
  if (redirect) {
    const f = normPath(redirect.file);
    r.worktree[f] = redirect.op === '>>' ? (r.worktree[f] ?? '') + out : out;
    return '';
  }
  return out.replace(/\n$/, '');
}

const BUILTINS = new Set(['echo', 'printf', 'cat', 'ls', 'pwd', 'cd', 'mkdir', 'clear', 'true', 'false', 'touch', 'rm', 'mv', 'cp', 'sed', 'grep', 'gh', 'actionlint']);

function runSimple(s: Session, words: string[], redirect: { op: '>' | '>>'; file: string } | null, allowMeta: boolean): string {
  let target: Repo = s.repo;
  let w = words;
  if (w[0]?.startsWith('@')) {
    if (!allowMeta) throw new GitError(`${w[0]}: command not found`);
    const name = w[0].slice(1);
    if (name === 'actor') {
      // `@actor alice gh pr review 1 --approve`: act on GitHub as a teammate for one command
      const who = w[1];
      if (!who || !w[2]) throw new GitError('@actor <user> <command>');
      s.actor = who;
      try {
        return runSimple(s, w.slice(2), redirect, allowMeta);
      } finally {
        delete s.actor;
      }
    }
    if (name === 'repo') {
      // `@repo commissions`: the base GitHub repository of the GitHub problems and widgets
      for (const line of baseRepo(w[1] ?? '')) {
        const res = run(s, line, true);
        if (!res.ok) throw new GitError(`@repo ${w[1] ?? ''} failed on "${line}": ${res.out}`);
      }
      return '';
    }
    if (name === 'clone') return cloneRemote(s, w[1] ?? 'origin', w[2]);
    if (name === 'protect') {
      const rr = s.remotes[w[1] ?? 'origin'];
      if (!rr || !w[2]) throw new GitError('@protect <remote> <branch>');
      rr.protectedBranches.push(w[2]);
      return '';
    }
    if (!s.remotes[name]) {
      const fresh = emptyRepo();
      fresh.initialised = true;
      s.remotes[name] = fresh;
    }
    target = s.remotes[name] as Repo;
    w = w.slice(1);
  }
  const c: Ctx = { s, r: target };
  if (w[0] === 'git') return gitCommand(c, w.slice(1));
  if (w[0] && BUILTINS.has(w[0])) return builtin(c, w, redirect);
  if (!w[0]) return '';
  if (w[0] === 'help') return HELP_TEXT;
  if (w[0] === 'edit') throw new GitError('edit: there is no editor here. Use echo "text" > file (or >> to append).');
  throw new GitError(`${w[0]}: command not found. Try "help" to see the commands available here.`);
}

/** Setup-only: make the local repository a clone of the remote repository of the same name. */
function cloneRemote(s: Session, name: string, url?: string): string {
  const rr = s.remotes[name];
  if (!rr) throw new GitError(`@clone: no remote repository named '${name}'`);
  const local = emptyRepo();
  local.initialised = true;
  local.config = { ...s.repo.config };
  local.remotes[name] = { url: url ?? `https://github.com/acme/project.git` };
  for (const id of ancestorsOf(rr, Object.values(rr.branches))) local.commits[id] = structuredClone(rr.commits[id]!);
  const rh = 'branch' in rr.head ? rr.head.branch : 'main';
  for (const [b, id] of Object.entries(rr.branches)) {
    local.remoteRefs[`${name}/${b}`] = id;
    pushReflog(local, `refs/remotes/${name}/${b}`, id, 'clone: from origin');
  }
  const tip = rr.branches[rh];
  if (tip) {
    local.branches[rh] = tip;
    local.head = { branch: rh };
    local.upstream[rh] = `${name}/${rh}`;
    local.index = { ...(local.commits[tip]?.tree ?? {}) };
    local.worktree = { ...local.index };
    pushReflog(local, 'HEAD', tip, `clone: from ${local.remotes[name]?.url}`);
    pushReflog(local, `refs/heads/${rh}`, tip, `clone: from ${local.remotes[name]?.url}`);
  }
  for (const [t, v] of Object.entries(rr.tags)) local.tags[t] = { ...v };
  if (!local.remotes[name]) local.remotes[name] = { url: 'https://github.com/acme/project.git' };
  s.repo = local;
  return '';
}

function run(s: Session, line: string, allowMeta: boolean): RunResult {
  const res = runLine(s, line, allowMeta);
  syncHub(s);
  return res;
}

/** where the left side of a pipe is kept for the length of one command */
const STDIN_FILE = '.stdin';

function runLine(s: Session, line: string, allowMeta: boolean): RunResult {
  let toks: Tok[];
  try {
    toks = tokenize(line);
  } catch (e) {
    return { out: e instanceof Error ? e.message : String(e), ok: false };
  }
  const outs: string[] = [];
  let ok = true;
  let i = 0;
  let prevOp: '&&' | ';' | null = null;
  while (i < toks.length) {
    const words: string[] = [];
    let redirect: { op: '>' | '>>'; file: string } | null = null;
    let nextOp: '&&' | ';' | null = null;
    while (i < toks.length) {
      const t = toks[i] as Tok;
      if (t.t === 'w') {
        words.push(t.v);
        i++;
      } else if (t.v === '>' || t.v === '>>') {
        const f = toks[i + 1];
        if (!f || f.t !== 'w') return { out: 'shell: syntax error near unexpected token `newline\'', ok: false };
        redirect = { op: t.v, file: f.v };
        i += 2;
      } else if (t.v === '|') {
        // the one pipe the lessons need: `echo "text" | git hash-object --stdin`
        const right = toks.slice(i + 1).map((x) => x.v);
        if (redirect || !/^(echo|printf|cat)$/.test(words[0] ?? '') || right.join(' ') !== 'git hash-object --stdin')
          return { out: 'shell: pipes (|) are not available here, except: echo "text" | git hash-object --stdin. Run the commands one at a time.', ok: false };
        try {
          const file = { op: '>' as const, file: STDIN_FILE };
          runSimple(s, words, file, allowMeta);
          outs.push(gitCommand({ s, r: s.repo }, ['hash-object', STDIN_FILE]));
          return { out: outs.join('\n'), ok: true };
        } catch (e) {
          if (e instanceof GitError) return { out: [...outs, e.message].join('\n'), ok: false };
          throw e;
        } finally {
          delete s.repo.worktree[STDIN_FILE];
        }
      } else {
        nextOp = t.v;
        i++;
        break;
      }
    }
    if (prevOp === '&&' && !ok) {
      prevOp = nextOp;
      continue;
    }
    try {
      const text = runSimple(s, words, redirect, allowMeta);
      if (text) outs.push(text);
      ok = true;
    } catch (e) {
      ok = false;
      if (e instanceof GitError) {
        if (e.message) outs.push(e.message);
      } else throw e;
    }
    prevOp = nextOp;
  }
  return { out: outs.join('\n'), ok };
}

// ---------------------------------------------------------------------------------------------------------------
// public API

export function createSession(): Session {
  return newSession();
}

/** Run one line typed by the learner. */
export function execute(s: Session, line: string): RunResult {
  const trimmed = line.trim();
  s.log.push(trimmed);
  return run(s, trimmed, false);
}

/** Run scenario setup lines (they may use `@origin ...` and `@clone origin`). Throws when a setup line fails. */
export function runSetup(s: Session, lines: string[]): void {
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@try ')) {
      // run a command that is expected to stop half way (a conflicting merge); its failure is the point
      run(s, line.slice(5).trim(), true);
      continue;
    }
    const res = run(s, line, true);
    if (!res.ok) throw new Error(`setup failed on "${line}": ${res.out}`);
  }
  s.log = [];
}

export function scriptLines(script: string): string[] {
  return script.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

/** Replay a learner's commands on a fresh scenario. Returns the session and the output of the last command. */
export function replay(setup: string[], commands: string[]): { session: Session; results: RunResult[] } {
  const session = createSession();
  runSetup(session, setup);
  const results = commands.map((cmd) => execute(session, cmd));
  return { session, results };
}

export { headId, parseRev };
