import { has, normPath, opt, parseArgs } from './args';
import { formatStat, hardResetTo, mergeTrees, switchTree, assertNoLocalChanges, changedPaths } from './merge';
import {
  GitError,
  blobId,
  commitOf,
  computeStatus,
  currentBranch,
  headId,
  isAncestor,
  isIgnored,
  mkCommit,
  moveHead,
  parseRev,
  pushReflog,
  setBranch,
  short,
  subject,
  topoLog,
  treeOf,
  tryParseRev,
  ancestorsOf,
  type Ctx,
  type Files,
  type Repo,
} from './model';
import {
  abortMerge,
  abortPick,
  abortRebase,
  commitStat,
  continuePick,
  continueRebase,
  mergeInto,
  needHead,
  pickMany,
  resetTo,
  skipPick,
  skipRebase,
  startRebase,
  unmergedError,
  ahead,
} from './ops';
import { reflogExpire } from './plumbing';
import { decorationMap, decor, fmtDate, renderDiff, renderLog, renderStatus, trackingText, commitBlock } from './render';

/** Local (non-network) git commands. Every handler returns the text git would print and throws GitError for a failure. */

export type Handler = (c: Ctx, args: string[]) => string;

const fatal = (m: string) => new GitError(`fatal: ${m}`);

function requireInit(c: Ctx) {
  if (!c.r.initialised) throw fatal('not a git repository (or any of the parent directories): .git');
}

function matchPaths(files: Files, specs: string[]): string[] {
  const set = new Set<string>();
  for (const raw of specs) {
    const p = normPath(raw);
    for (const f of Object.keys(files)) if (p === '.' || f === p || f.startsWith(`${p}/`)) set.add(f);
  }
  return [...set].sort();
}

// ---------------------------------------------------------------------------------------------------------------

export const init: Handler = (c, args) => {
  const p = parseArgs(args, ['-b', '--initial-branch']);
  const r = c.r;
  if (r.initialised) return 'Reinitialized existing Git repository in /project/.git/';
  r.initialised = true;
  const b = opt(p, '-b', '--initial-branch');
  if (b) r.head = { branch: b };
  return `Initialized empty Git repository in /project/.git/`;
};

export const config: Handler = (c, args) => {
  const p = parseArgs(args, ['--get']);
  const r = c.r;
  const pos = p.pos;
  if (has(p, '-l', '--list')) return Object.entries(r.config).map(([k, v]) => `${k}=${v}`).join('\n');
  const getKey = opt(p, '--get');
  if (getKey) return r.config[getKey] ?? '';
  if (has(p, '--unset')) {
    delete r.config[pos[0] ?? ''];
    return '';
  }
  if (pos.length === 1) {
    const v = r.config[pos[0] as string];
    if (v === undefined) throw new GitError('');
    return v;
  }
  if (pos.length >= 2) {
    r.config[pos[0] as string] = pos.slice(1).join(' ');
    return '';
  }
  throw new GitError('usage: git config [<options>] <name> [<value>]');
};

export const add: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args);
  const r = c.r;
  const all = has(p, '-A', '--all') || (has(p, '.') );
  const updateOnly = has(p, '-u', '--update');
  const force = has(p, '-f', '--force');
  const targets = [...p.pos, ...p.rest];
  if (!targets.length && !all && !updateOnly) return 'Nothing specified, nothing added.\nhint: Maybe you wanted to say \'git add .\'?';
  const paths = all && !targets.length ? ['.'] : targets;
  const specs = updateOnly && !targets.length ? ['.'] : paths;
  for (const spec of specs) {
    const n = normPath(spec);
    const universe = { ...r.worktree, ...Object.fromEntries(Object.keys(r.index).map((k) => [k, r.index[k] as string])) };
    const hits = matchPaths(universe, [n]);
    if (!hits.length) throw fatal(`pathspec '${spec}' did not match any files`);
    const ignoredHits: string[] = [];
    for (const f of hits) {
      const inWork = r.worktree[f] !== undefined;
      if (updateOnly && r.index[f] === undefined) continue;
      if (inWork) {
        if (r.index[f] === undefined && isIgnored(r, f) && !force) {
          ignoredHits.push(f);
          continue;
        }
        r.index[f] = r.worktree[f] as string;
      } else delete r.index[f];
      delete r.conflicts[f];
    }
    if (ignoredHits.length && n !== '.' && ignoredHits.length === hits.length) {
      throw new GitError(`The following paths are ignored by one of your .gitignore files:\n${ignoredHits.join('\n')}\nhint: Use -f if you really want to add them.\nhint: Turn this message off by running\nhint: "git config advice.addIgnoredFile false"`);
    }
  }
  return '';
};

export const rm: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args);
  const r = c.r;
  const cached = has(p, '--cached');
  const out: string[] = [];
  const targets = [...p.pos, ...p.rest];
  if (!targets.length) throw new GitError('usage: git rm [<options>] [--] <file>...');
  for (const t of targets) {
    const hits = matchPaths(r.index, [t]);
    if (!hits.length) throw fatal(`pathspec '${t}' did not match any files`);
    for (const f of hits) {
      const head = treeOf(r, headId(r))[f];
      if (!has(p, '-f', '--force') && !cached && r.worktree[f] !== r.index[f]) throw new GitError(`error: the following file has local modifications:\n    ${f}\n(use --cached to keep the file, or -f to force removal)`);
      if (!has(p, '-f', '--force') && !cached && r.index[f] !== head && head !== undefined) throw new GitError(`error: the following file has changes staged in the index:\n    ${f}\n(use --cached to keep the file, or -f to force removal)`);
      delete r.index[f];
      delete r.conflicts[f];
      if (!cached) delete r.worktree[f];
      out.push(`rm '${f}'`);
    }
  }
  return out.join('\n');
};

export const mv: Handler = (c, args) => {
  requireInit(c);
  const [from, to] = args.filter((a) => !a.startsWith('-'));
  const r = c.r;
  if (!from || !to) throw new GitError('usage: git mv <source> <destination>');
  const src = normPath(from);
  const dst = normPath(to);
  if (r.index[src] === undefined) throw fatal(`not under version control, source=${src}, destination=${dst}`);
  r.index[dst] = r.index[src] as string;
  r.worktree[dst] = r.worktree[src] ?? (r.index[src] as string);
  delete r.index[src];
  delete r.worktree[src];
  return '';
};

export const restore: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-s', '--source']);
  const r = c.r;
  const staged = has(p, '-S', '--staged');
  const worktree = has(p, '-W', '--worktree') || !staged;
  const source = opt(p, '-s', '--source');
  const paths = [...p.pos, ...p.rest];
  if (!paths.length) throw fatal('you must specify path(s) to restore');
  const srcTree = source ? treeOf(r, parseRev(r, source)) : staged ? treeOf(r, headId(r)) : r.index;
  const universe = { ...srcTree, ...r.index, ...r.worktree };
  for (const spec of paths) {
    const hits = matchPaths(universe, [spec]);
    if (!hits.length) throw new GitError(`error: pathspec '${spec}' did not match any file(s) known to git`);
    for (const f of hits) {
      const v = srcTree[f];
      if (staged) {
        if (v === undefined) delete r.index[f];
        else r.index[f] = v;
      }
      if (worktree) {
        const fromTree = staged && !source ? r.index[f] : v;
        if (fromTree === undefined) delete r.worktree[f];
        else r.worktree[f] = fromTree;
      }
      if (has(p, '--ours') || has(p, '--theirs')) continue;
      if (worktree && staged === false && r.conflicts[f]) delete r.conflicts[f];
    }
  }
  return '';
};

export const clean: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args);
  const r = c.r;
  const dry = has(p, '-n', '--dry-run');
  if (!dry && !has(p, '-f', '--force') && !has(p, '-fd', '-df')) {
    // -fd arrives as separate flags -f and -d through the bundled parser
    throw fatal('clean.requireForce defaults to true and neither -i, -n, nor -f given; refusing to clean');
  }
  const s = computeStatus(r);
  const out: string[] = [];
  for (const f of s.untracked) {
    if (f.includes('/') && !has(p, '-d')) continue;
    out.push(`${dry ? 'Would remove' : 'Removing'} ${f}`);
    if (!dry) delete r.worktree[f];
  }
  return out.join('\n');
};

export const lsFiles: Handler = (c) => Object.keys(c.r.index).sort().join('\n');

export const revParse: Handler = (c, args) => {
  const p = parseArgs(args);
  const r = c.r;
  const out: string[] = [];
  if (has(p, '--abbrev-ref')) {
    const spec = p.pos[0] ?? 'HEAD';
    if (spec === 'HEAD') out.push(currentBranch(r) ?? 'HEAD');
    else out.push(spec);
    return out.join('\n');
  }
  for (const spec of p.pos) {
    const id = parseRev(r, spec);
    out.push(has(p, '--short') ? short(id) : id);
  }
  if (has(p, '--show-toplevel')) out.push('/project');
  if (has(p, '--is-inside-work-tree')) out.push('true');
  return out.join('\n');
};

// ---------------------------------------------------------------------------------------------------------------
// status / diff / show / log

export const status: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args);
  return renderStatus(c.r, has(p, '-s', '--short', '-sb'), has(p, '-b', '--branch', '-sb'));
};

export const diff: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args);
  const r = c.r;
  const opts = { stat: has(p, '--stat'), nameOnly: has(p, '--name-only'), nameStatus: has(p, '--name-status') };
  let paths = [...p.rest];
  const revs: string[] = [];
  for (const a of p.pos) {
    if (/\.\.\.?/.test(a) || tryParseRev(r, a)) revs.push(a);
    else paths.push(a);
  }
  paths = paths.map(normPath);
  let a: Files;
  let b: Files;
  if (revs.length === 0) {
    if (has(p, '--staged', '--cached')) {
      a = treeOf(r, headId(r));
      b = r.index;
    } else {
      a = r.index;
      b = Object.fromEntries(Object.entries(r.worktree).filter(([k]) => r.index[k] !== undefined));
    }
  } else if (revs.length === 1 && /\.\./.test(revs[0] as string)) {
    const [x, y] = (revs[0] as string).split(/\.\.\.?/);
    a = treeOf(r, parseRev(r, x || 'HEAD'));
    b = treeOf(r, parseRev(r, y || 'HEAD'));
  } else if (revs.length === 1) {
    a = treeOf(r, parseRev(r, revs[0] as string));
    b = has(p, '--staged', '--cached') ? r.index : Object.fromEntries(Object.entries(r.worktree).filter(([k]) => r.index[k] !== undefined || a[k] !== undefined));
  } else {
    a = treeOf(r, parseRev(r, revs[0] as string));
    b = treeOf(r, parseRev(r, revs[1] as string));
  }
  if (opts.stat) {
    const only = (f: Files) => (paths.length ? Object.fromEntries(Object.entries(f).filter(([k]) => paths.some((x) => x === '.' || k === x || k.startsWith(`${x}/`)))) : f);
    return formatStat(only(a), only(b)).split('\n').filter((l) => !/ (create|delete) mode /.test(l)).join('\n');
  }
  return renderDiff(a, b, { ...opts, paths });
};

export const show: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args);
  const r = c.r;
  const spec = p.pos[0] ?? 'HEAD';
  const colon = spec.indexOf(':');
  if (colon > 0) {
    const id = parseRev(r, spec.slice(0, colon));
    const f = treeOf(r, id)[spec.slice(colon + 1)];
    if (f === undefined) throw fatal(`path '${spec.slice(colon + 1)}' does not exist in '${spec.slice(0, colon)}'`);
    return f.replace(/\n$/, '');
  }
  const id = parseRev(r, spec);
  const cm = commitOf(r, id);
  const deco = decorationMap(r);
  const out: string[] = [];
  const tag = r.tags[spec];
  if (tag?.annotated) out.push(`tag ${spec}`, `Tagger: ${cm.author} <${cm.email}>`, `Date:   ${fmtDate(cm.time)}`, '', tag.annotated, '');
  out.push(...commitBlock(r, cm, {}, deco));
  const body = has(p, '--stat') ? formatStat(treeOf(r, cm.parents[0] ?? null), cm.tree) : renderDiff(treeOf(r, cm.parents[0] ?? null), cm.tree, has(p, '--name-only') ? { nameOnly: true } : {});
  if (body) out.push('', body);
  return out.join('\n');
};

export const log: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-n', '--max-count', '--format', '--pretty', '--author', '--grep', '--since', '-S']);
  const r = c.r;
  const tips: string[] = [];
  const excl: string[] = [];
  const pathSpecs = [...p.rest];
  let limit = Number(opt(p, '-n', '--max-count') ?? NaN);
  for (const f of p.flags) if (/^-\d+$/.test(f)) limit = Number(f.slice(1));
  for (const a of p.pos) {
    if (/^-\d+$/.test(a)) {
      limit = Number(a.slice(1));
      continue;
    }
    if (a.startsWith('^')) {
      excl.push(parseRev(r, a.slice(1)));
      continue;
    }
    const dots = /^(.*?)(\.\.\.?)(.*)$/.exec(a);
    if (dots) {
      const x = parseRev(r, dots[1] || 'HEAD');
      const y = parseRev(r, dots[3] || 'HEAD');
      if (dots[2] === '..') {
        excl.push(x);
        tips.push(y);
      } else {
        tips.push(x, y);
        excl.push(...[...ancestorsOf(r, [x])].filter((id) => ancestorsOf(r, [y]).has(id)));
      }
      continue;
    }
    const id = tryParseRev(r, a);
    if (id) tips.push(id);
    else pathSpecs.push(a);
  }
  if (has(p, '--all')) {
    tips.push(...Object.values(r.branches), ...Object.values(r.remoteRefs), ...Object.values(r.tags).map((t) => t.target));
  }
  if (!tips.length) {
    const h = headId(r);
    if (!h) throw fatal(`your current branch '${currentBranch(r) ?? 'main'}' does not have any commits yet`);
    tips.push(h);
  }
  const exclude = ancestorsOf(r, excl);
  let ids = topoLog(r, [...new Set(tips)], exclude, has(p, '--first-parent'));
  if (has(p, '--merges')) ids = ids.filter((id) => commitOf(r, id).parents.length > 1);
  if (has(p, '--no-merges')) ids = ids.filter((id) => commitOf(r, id).parents.length < 2);
  const author = opt(p, '--author');
  if (author) ids = ids.filter((id) => commitOf(r, id).author.includes(author));
  const grep = opt(p, '--grep');
  if (grep) ids = ids.filter((id) => commitOf(r, id).message.includes(grep));
  // pickaxe: commits that change the number of occurrences of a string
  const pickaxe = opt(p, '-S');
  if (pickaxe) {
    const count = (t: Files) => Object.values(t).reduce((n, v) => n + v.split(pickaxe).length - 1, 0);
    ids = ids.filter((id) => {
      const cm = commitOf(r, id);
      return count(cm.tree) !== count(treeOf(r, cm.parents[0] ?? null));
    });
  }
  if (pathSpecs.length) {
    const specs = pathSpecs.map(normPath);
    ids = ids.filter((id) => {
      const cm = commitOf(r, id);
      const before = treeOf(r, cm.parents[0] ?? null);
      return [...new Set([...Object.keys(before), ...Object.keys(cm.tree)])].some((f) => before[f] !== cm.tree[f] && specs.some((x) => f === x || f.startsWith(`${x}/`)));
    });
  }
  if (has(p, '--reverse')) ids.reverse();
  if (Number.isFinite(limit)) ids = ids.slice(0, limit);
  let format = opt(p, '--format', '--pretty');
  let oneline = has(p, '--oneline');
  if (format === 'oneline') {
    oneline = true;
    format = undefined;
  }
  if (format?.startsWith('format:')) format = format.slice(7);
  if (format === 'short' || format === 'medium' || format === 'full') format = undefined;
  return renderLog(r, ids, {
    oneline,
    graph: has(p, '--graph'),
    patch: has(p, '-p', '--patch'),
    stat: has(p, '--stat'),
    nameOnly: has(p, '--name-only'),
    ...(format ? { format } : {}),
  });
};

// ---------------------------------------------------------------------------------------------------------------
// commit

export const commit: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-m', '--message', '--fixup', '--author']);
  const r = c.r;
  const msgs = [...(p.all['-m'] ?? []), ...(p.all['--message'] ?? [])];
  let message = msgs.join('\n\n');
  const amend = has(p, '--amend');
  const head = headId(r);
  if (has(p, '-a', '--all')) for (const f of Object.keys(r.index)) {
    if (r.conflicts[f]) continue;
    if (r.worktree[f] === undefined) delete r.index[f];
    else r.index[f] = r.worktree[f] as string;
  }
  const fixup = opt(p, '--fixup');
  if (fixup) message = `fixup! ${subject(commitOf(r, parseRev(r, fixup)))}`;
  const op = r.op;
  if (op?.kind === 'merge') {
    if (Object.keys(r.conflicts).length) throw unmergedError();
    const parents = [needHead(r), op.other];
    const cm = mkCommit(c, { parents, tree: { ...r.index }, message: message || op.message });
    const before = treeOf(r, parents[0] ?? null);
    moveHead(r, cm.id, `commit (merge): ${subject(cm)}`);
    r.op = null;
    return commitStat(c, cm.id, before);
  }
  if (op?.kind === 'pick') {
    if (Object.keys(r.conflicts).length) throw unmergedError();
    const cm0 = commitOf(r, op.id);
    const before = treeOf(r, head);
    const nc = mkCommit(c, { parents: [needHead(r)], tree: { ...r.index }, message: message || op.message, author: op.revert ? undefined : cm0.author, email: op.revert ? undefined : cm0.email });
    moveHead(r, nc.id, `commit: ${subject(nc)}`);
    r.op = { ...op, id: op.id };
    r.op = null;
    return commitStat(c, nc.id, before);
  }
  if (op?.kind === 'rebase' && Object.keys(r.conflicts).length) throw unmergedError();
  if (Object.keys(r.conflicts).length) throw unmergedError();
  const tree = { ...r.index };
  const before = treeOf(r, head);
  if (amend) {
    if (!head) throw fatal('You have nothing to amend.');
    const prev = commitOf(r, head);
    const nc = mkCommit(c, { parents: prev.parents, tree, message: message || prev.message, author: prev.author, email: prev.email });
    moveHead(r, nc.id, `commit (amend): ${subject(nc)}`);
    return commitStat(c, nc.id, treeOf(r, prev.parents[0] ?? null));
  }
  const same = Object.keys(tree).length === Object.keys(before).length && Object.keys(tree).every((k) => before[k] === tree[k]);
  if (same && !has(p, '--allow-empty')) {
    const s = computeStatus(r);
    const where = `On branch ${currentBranch(r) ?? '(detached HEAD)'}`;
    if (Object.keys(s.unstaged).length) throw new GitError(`${where}\nChanges not staged for commit:\n  (use "git add <file>..." to update what will be committed)\n  (use "git restore <file>..." to discard changes in working directory)\n${Object.keys(s.unstaged).sort().map((f) => `\t${s.unstaged[f] === 'D' ? 'deleted:    ' : 'modified:   '}${f}`).join('\n')}\n\nno changes added to commit (use "git add" and/or "git commit -a")`);
    if (s.untracked.length) throw new GitError(`${where}\nUntracked files:\n  (use "git add <file>..." to include in what will be committed)\n${s.untracked.map((f) => `\t${f}`).join('\n')}\n\nnothing added to commit but untracked files present (use "git add" to track)`);
    throw new GitError(`${where}\nnothing to commit, working tree clean`);
  }
  if (!message) throw new GitError('Aborting commit: the simulator has no text editor, so give the message with -m.\nhint: git commit -m "your message"');
  const nc = mkCommit(c, { parents: head ? [head] : [], tree, message });
  moveHead(r, nc.id, `${head ? 'commit' : 'commit (initial)'}: ${subject(nc)}`);
  return commitStat(c, nc.id, before, !head);
};

// ---------------------------------------------------------------------------------------------------------------
// branches, switch, checkout

function validBranchName(n: string): boolean {
  return /^[\w][\w./-]*$/.test(n) && !n.includes('..') && !n.endsWith('/') && !n.endsWith('.lock') && !n.includes('//');
}

function switchTo(c: Ctx, id: string, label: string, branch: string | null): string {
  const r = c.r;
  if (Object.keys(r.conflicts).length) throw new GitError('error: you need to resolve your current index first');
  const from = headId(r);
  const fromName = currentBranch(r) ?? short(from ?? '');
  switchTree(r, treeOf(r, from), treeOf(r, id), 'checkout');
  r.head = branch ? { branch } : { detached: id };
  pushReflog(r, 'HEAD', id, `checkout: moving from ${fromName} to ${label}`);
  if (r.op?.kind === 'merge') r.op = null;
  if (branch) {
    const t = trackingText(r, branch);
    return `Switched to branch '${branch}'${t ? `\n${t}` : ''}`;
  }
  return `Note: switching to '${label}'.\n\nYou are in 'detached HEAD' state. You can look around, make experimental\nchanges and commit them, and you can discard any commits you make in this\nstate without impacting any branches by switching back to a branch.\n\nIf you want to create a new branch to retain commits you create, you may\ndo so (now or later) by using -c with the switch command. Example:\n\n  git switch -c <new-branch-name>\n\nOr undo this operation with:\n\n  git switch -\n\nTurn off this advice by setting config variable advice.detachedHead to false\n\nHEAD is now at ${short(id)} ${subject(commitOf(r, id))}`;
}

function createBranchAndSwitch(c: Ctx, name: string, start: string | undefined, force: boolean): string {
  const r = c.r;
  if (!validBranchName(name)) throw fatal(`'${name}' is not a valid branch name`);
  if (r.branches[name] && !force) throw fatal(`a branch named '${name}' already exists`);
  const id = start ? parseRev(r, start) : headId(r);
  if (!id) {
    // first branch of an empty repository: just rename the unborn branch
    r.head = { branch: name };
    return `Switched to a new branch '${name}'`;
  }
  const from = headId(r);
  switchTree(r, treeOf(r, from), treeOf(r, id), 'checkout');
  const fromName = currentBranch(r) ?? short(from ?? '');
  setBranch(r, name, id, `branch: Created from ${start ?? 'HEAD'}`);
  r.head = { branch: name };
  pushReflog(r, 'HEAD', id, `checkout: moving from ${fromName} to ${name}`);
  if (start && r.remoteRefs[start]) {
    r.upstream[name] = start;
    return `branch '${name}' set up to track '${start}'.\nSwitched to a new branch '${name}'`;
  }
  return `Switched to a new branch '${name}'`;
}

function dwimSwitch(c: Ctx, name: string): string | null {
  const r = c.r;
  const hits = Object.keys(r.remoteRefs).filter((k) => k.slice(k.indexOf('/') + 1) === name);
  if (hits.length !== 1) return null;
  const ref = hits[0] as string;
  const id = r.remoteRefs[ref] as string;
  switchTree(r, treeOf(r, headId(r)), treeOf(r, id), 'checkout');
  const fromName = currentBranch(r) ?? short(headId(r) ?? '');
  setBranch(r, name, id, `branch: Created from ${ref}`);
  r.head = { branch: name };
  pushReflog(r, 'HEAD', id, `checkout: moving from ${fromName} to ${name}`);
  r.upstream[name] = ref;
  return `branch '${name}' set up to track '${ref}'.\nSwitched to a new branch '${name}'`;
}

function previousBranch(r: Repo): string | null {
  const log = r.reflog.HEAD ?? [];
  for (let i = log.length - 1; i >= 0; i--) {
    const m = /^checkout: moving from (.+) to (.+)$/.exec(log[i]?.msg ?? '');
    if (m) return m[1] as string;
  }
  return null;
}

export const switchCmd: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-c', '-C', '--create', '--force-create']);
  const r = c.r;
  const create = opt(p, '-c', '--create');
  const fcreate = opt(p, '-C', '--force-create');
  if (create || fcreate) return createBranchAndSwitch(c, (create ?? fcreate) as string, p.pos[0], Boolean(fcreate));
  let target = p.pos[0];
  if (!target) throw fatal('missing branch or commit argument');
  if (target === '-') {
    const prev = previousBranch(r);
    if (!prev) throw fatal('invalid reference: @{-1}');
    target = prev;
  }
  if (has(p, '-d', '--detach')) {
    const id = parseRev(r, target);
    return switchTo(c, id, target, null);
  }
  if (currentBranch(r) === target) return `Already on '${target}'`;
  if (r.branches[target]) return switchTo(c, r.branches[target] as string, target, target);
  const dwim = dwimSwitch(c, target);
  if (dwim) return dwim;
  throw fatal(`invalid reference: ${target}`);
};

export const checkout: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-b', '-B']);
  const r = c.r;
  const nb = opt(p, '-b');
  const nB = opt(p, '-B');
  if (nb || nB) return createBranchAndSwitch(c, (nb ?? nB) as string, p.pos[0], Boolean(nB));
  // checkout -- <paths>   or   checkout <rev> -- <paths>   or   checkout .
  if (p.dashdash || (p.pos.length === 1 && p.pos[0] === '.')) {
    const paths = p.dashdash ? p.rest : ['.'];
    const rev = p.dashdash ? p.pos[0] : undefined;
    const src = rev ? treeOf(r, parseRev(r, rev)) : r.index;
    const universe = { ...src, ...r.worktree };
    for (const spec of paths) {
      const hits = matchPaths(universe, [spec]);
      if (!hits.length) throw new GitError(`error: pathspec '${spec}' did not match any file(s) known to git`);
      for (const f of hits) {
        const v = src[f];
        if (rev) {
          if (v === undefined) {
            delete r.index[f];
            delete r.worktree[f];
          } else {
            r.index[f] = v;
            r.worktree[f] = v;
          }
        } else if (v === undefined) {
          if (r.index[f] === undefined) continue;
          delete r.worktree[f];
        } else r.worktree[f] = v;
      }
    }
    return '';
  }
  let target = p.pos[0];
  if (!target) throw fatal('you must specify a branch or revision');
  if (target === '-') {
    const prev = previousBranch(r);
    if (!prev) throw fatal('invalid reference: @{-1}');
    target = prev;
  }
  if (currentBranch(r) === target) return `Already on '${target}'`;
  if (r.branches[target]) return switchTo(c, r.branches[target] as string, target, target);
  // a path known to the index (checkout file) is also valid
  if (p.pos.length >= 1 && p.pos.every((x) => r.index[normPath(x)] !== undefined) ) {
    for (const x of p.pos) {
      const f = normPath(x);
      r.worktree[f] = r.index[f] as string;
    }
    return '';
  }
  const dwim = dwimSwitch(c, target);
  if (dwim) return dwim;
  const id = tryParseRev(r, target);
  if (id) return switchTo(c, id, target, null);
  throw new GitError(`error: pathspec '${target}' did not match any file(s) known to git`);
};

export const branch: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-m', '-M', '--set-upstream-to', '-u', '--move']);
  const r = c.r;
  const cur = currentBranch(r);
  const del = has(p, '-d', '--delete', '-D');
  if (del) {
    const force = has(p, '-D') || (has(p, '-d', '--delete') && has(p, '-f', '--force'));
    const out: string[] = [];
    for (const n of p.pos) {
      if (!r.branches[n]) throw new GitError(`error: branch '${n}' not found.`);
      if (n === cur) throw new GitError(`error: cannot delete branch '${n}' used by worktree at '/project'`);
      const id = r.branches[n] as string;
      if (!force) {
        const base = headId(r);
        const merged = base && isAncestor(r, id, base);
        const up = r.upstream[n] ? r.remoteRefs[r.upstream[n] as string] : undefined;
        if (!merged && !(up && isAncestor(r, id, up))) throw new GitError(`error: the branch '${n}' is not fully merged.\nIf you are sure you want to delete it, run 'git branch -D ${n}'.`);
      }
      delete r.branches[n];
      delete r.upstream[n];
      out.push(`Deleted branch ${n} (was ${short(id)}).`);
    }
    return out.join('\n');
  }
  const mv = opt(p, '-m', '-M', '--move');
  if (mv !== undefined || has(p, '-m', '-M', '--move')) {
    const names = [mv, ...p.pos].filter((x): x is string => Boolean(x));
    const [from, to] = names.length >= 2 ? [names[0] as string, names[1] as string] : [cur as string, names[0] as string];
    if (!from || !to) throw new GitError('usage: git branch -m [<old>] <new>');
    if (!r.branches[from] && from !== cur) throw new GitError(`error: refname refs/heads/${from} not found\nfatal: Branch rename failed`);
    if (r.branches[to] && !has(p, '-M')) throw fatal(`a branch named '${to}' already exists`);
    if (r.branches[from]) {
      r.branches[to] = r.branches[from] as string;
      delete r.branches[from];
      if (r.upstream[from]) {
        r.upstream[to] = r.upstream[from] as string;
        delete r.upstream[from];
      }
      if (r.reflog[`refs/heads/${from}`]) {
        r.reflog[`refs/heads/${to}`] = r.reflog[`refs/heads/${from}`] as never;
        delete r.reflog[`refs/heads/${from}`];
      }
    }
    if (cur === from) r.head = { branch: to };
    return '';
  }
  const up = opt(p, '--set-upstream-to', '-u');
  if (up) {
    const target = p.pos[0] ?? cur;
    if (!target || !r.branches[target]) throw fatal(`branch '${target ?? ''}' does not exist`);
    if (!r.remoteRefs[up]) throw fatal(`the requested upstream branch '${up}' does not exist`);
    r.upstream[target] = up;
    return `branch '${target}' set up to track '${up}'.`;
  }
  if (has(p, '--unset-upstream')) {
    delete r.upstream[p.pos[0] ?? cur ?? ''];
    return '';
  }
  if (has(p, '--show-current')) return cur ?? '';
  if (p.pos.length >= 1 && !has(p, '-l', '--list')) {
    const name = p.pos[0] as string;
    if (!validBranchName(name)) throw fatal(`'${name}' is not a valid branch name`);
    if (r.branches[name] && !has(p, '-f', '--force')) throw fatal(`a branch named '${name}' already exists`);
    const id = p.pos[1] ? parseRev(r, p.pos[1]) : headId(r);
    if (!id) throw fatal('not a valid object name: \'' + (cur ?? 'main') + '\'');
    setBranch(r, name, id, `branch: Created from ${p.pos[1] ?? 'HEAD'}`);
    if (p.pos[1] && r.remoteRefs[p.pos[1]]) {
      r.upstream[name] = p.pos[1];
      return `branch '${name}' set up to track '${p.pos[1]}'.`;
    }
    return '';
  }
  // list
  const verbose = has(p, '-v', '-vv', '--verbose');
  const lines: string[] = [];
  const names = has(p, '-r', '--remotes') ? [] : Object.keys(r.branches).sort();
  const width = Math.max(0, ...names.map((n) => n.length));
  if (!headId(r) && cur && !has(p, '-r')) lines.push(`* ${cur}`);
  for (const n of names) {
    const mark = n === cur ? '* ' : '  ';
    if (verbose) {
      const id = r.branches[n] as string;
      const upText = r.upstream[n] && has(p, '-vv') ? ` [${r.upstream[n]}${(() => { const u = r.remoteRefs[r.upstream[n] as string]; if (!u) return ': gone'; const a = ahead(r, id, u); const b = ahead(r, u, id); return a || b ? `: ${[a ? `ahead ${a}` : '', b ? `behind ${b}` : ''].filter(Boolean).join(', ')}` : ''; })()}]` : '';
      lines.push(`${mark}${n.padEnd(width)} ${short(id)}${upText} ${subject(commitOf(r, id))}`);
    } else lines.push(`${mark}${n}`);
  }
  if (has(p, '-a', '--all', '-r', '--remotes')) {
    for (const [n, id] of Object.entries(r.remoteRefs).sort()) lines.push(verbose ? `  remotes/${n} ${short(id)} ${subject(commitOf(r, id))}` : `  ${has(p, '-r', '--remotes') ? '' : 'remotes/'}${n}`);
  }
  return lines.join('\n');
};

export const tag: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-m', '-a']);
  const r = c.r;
  const delName = has(p, '-d', '--delete') ? p.pos[0] : undefined;
  if (delName) {
    const t = r.tags[delName];
    if (!t) throw new GitError(`error: tag '${delName}' not found.`);
    delete r.tags[delName];
    return `Deleted tag '${delName}' (was ${short(t.target)})`;
  }
  const annotatedName = opt(p, '-a');
  const msg = opt(p, '-m');
  const name = annotatedName ?? p.pos[0];
  if (!name || has(p, '-l', '--list')) {
    const pat = p.pos[0];
    const re = pat ? new RegExp(`^${pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`) : null;
    return Object.keys(r.tags).sort().filter((t) => !re || re.test(t)).join('\n');
  }
  const startSpec = annotatedName ? p.pos[0] : p.pos[1];
  const id = startSpec ? parseRev(r, startSpec) : needHead(r);
  const old = r.tags[name];
  if (old && !has(p, '-f', '--force')) throw fatal(`tag '${name}' already exists`);
  if (annotatedName && msg === undefined) throw new GitError('fatal: no tag message?\nhint: the simulator has no text editor: use git tag -a <name> -m "message"');
  r.tags[name] = { target: id, annotated: annotatedName || msg !== undefined ? (msg ?? '') : null };
  return old ? `Updated tag '${name}' (was ${short(old.target)})` : '';
};

// ---------------------------------------------------------------------------------------------------------------
// merge / rebase / cherry-pick / revert / reset

export const merge: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-m', '--message']);
  const r = c.r;
  if (has(p, '--abort')) return abortMerge(r);
  if (has(p, '--continue')) return commit(c, []);
  const spec = p.pos[0];
  if (!spec) throw fatal('No remote for the current branch.');
  let id: string;
  try {
    id = parseRev(r, spec);
  } catch {
    throw new GitError(`merge: ${spec} - not something we can merge`);
  }
  const opts: { noFf?: boolean; ffOnly?: boolean; squash?: boolean; message?: string } = {};
  if (has(p, '--no-ff')) opts.noFf = true;
  if (has(p, '--ff-only')) opts.ffOnly = true;
  if (has(p, '--squash')) opts.squash = true;
  const m = opt(p, '-m', '--message');
  if (m) opts.message = m;
  return mergeInto(c, spec, id, opts);
};

export const rebase: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['--onto']);
  const r = c.r;
  if (has(p, '--abort')) return abortRebase(c);
  if (has(p, '--continue')) return continueRebase(c);
  if (has(p, '--skip')) return skipRebase(c);
  const interactive = has(p, '-i', '--interactive');
  let up = p.pos[0];
  if (!up) {
    const cur = currentBranch(r);
    up = cur ? r.upstream[cur] : undefined;
    if (!up) throw new GitError('There is no tracking information for the current branch.\nPlease specify which branch you want to rebase against.\nSee git-rebase(1) for details.\n\n    git rebase \'<branch>\'\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=<remote>/<branch> ' + (cur ?? 'main'));
  }
  const branchArg = p.pos[1];
  if (branchArg) checkout(c, [branchArg]);
  const upId = parseRev(r, up);
  const o: { onto?: string; interactive?: boolean; autosquash?: boolean } = {};
  const onto = opt(p, '--onto');
  if (onto) o.onto = onto;
  if (interactive) o.interactive = true;
  if (has(p, '--autosquash')) o.autosquash = true;
  return startRebase(c, upId, up, o);
};

export const cherryPick: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-m', '--mainline']);
  const r = c.r;
  if (has(p, '--abort')) return abortPick(c);
  if (has(p, '--continue')) return continuePick(c);
  if (has(p, '--skip')) return skipPick(c);
  if (!p.pos.length) throw new GitError('error: no commit specified\nusage: git cherry-pick [<options>] <commit-ish>...');
  const ids: string[] = [];
  for (const spec of p.pos) {
    const dots = /^(.+)\.\.(.+)$/.exec(spec);
    if (dots) ids.push(...topoLog(r, [parseRev(r, dots[2] as string)], ancestorsOf(r, [parseRev(r, dots[1] as string)])).reverse());
    else ids.push(parseRev(r, spec));
  }
  return pickMany(c, ids, { revert: false, mainline: Number(opt(p, '-m', '--mainline') ?? 0), noCommit: has(p, '-n', '--no-commit') });
};

export const revert: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args, ['-m', '--mainline']);
  const r = c.r;
  if (has(p, '--abort')) return abortPick(c);
  if (has(p, '--continue')) return continuePick(c);
  if (has(p, '--skip')) return skipPick(c);
  if (!p.pos.length) throw new GitError('error: no commit specified\nusage: git revert [<options>] <commit-ish>...');
  const ids: string[] = [];
  for (const spec of p.pos) {
    const dots = /^(.+)\.\.(.+)$/.exec(spec);
    // a range is reverted newest first, like real Git
    if (dots) ids.push(...topoLog(r, [parseRev(r, dots[2] as string)], ancestorsOf(r, [parseRev(r, dots[1] as string)])));
    else ids.push(parseRev(r, spec));
  }
  return pickMany(c, ids, { revert: true, mainline: Number(opt(p, '-m', '--mainline') ?? 0), noCommit: has(p, '-n', '--no-commit') });
};

export const reset: Handler = (c, args) => {
  requireInit(c);
  const p = parseArgs(args);
  const r = c.r;
  const mode = has(p, '--hard') ? 'hard' : has(p, '--soft') ? 'soft' : 'mixed';
  const [first, ...more] = p.pos;
  let spec = 'HEAD';
  let paths = [...p.rest];
  if (first !== undefined) {
    if (!p.dashdash && !tryParseRev(r, first)) paths = [first, ...more];
    else {
      spec = first;
      paths = [...more, ...p.rest];
    }
  }
  if (paths.length) {
    const tree = treeOf(r, parseRev(r, spec));
    const universe = { ...tree, ...r.index };
    const lines: string[] = [];
    for (const f of matchPaths(universe, paths)) {
      const v = tree[f];
      if (v === undefined) delete r.index[f];
      else r.index[f] = v;
      delete r.conflicts[f];
      if (r.worktree[f] !== v) lines.push(`${r.worktree[f] === undefined ? 'D' : 'M'}\t${f}`);
    }
    return lines.length ? `Unstaged changes after reset:\n${lines.join('\n')}` : '';
  }
  if (!headId(r) && spec === 'HEAD') {
    r.index = {};
    return '';
  }
  return resetTo(c, spec, mode);
};

// ---------------------------------------------------------------------------------------------------------------
// stash

function stashLabel(r: Repo, i: number): string {
  const e = r.stash[i];
  return e ? e.message : '';
}

function stashIndex(arg: string | undefined): number {
  if (!arg) return 0;
  const m = /^(?:stash@\{)?(\d+)\}?$/.exec(arg);
  if (!m) throw fatal(`'${arg}' is not a stash-like commit`);
  return Number(m[1]);
}

export const stash: Handler = (c, args) => {
  requireInit(c);
  const sub = args[0] && !args[0].startsWith('-') ? args[0] : 'push';
  const rest = sub === args[0] ? args.slice(1) : args;
  const r = c.r;
  switch (sub) {
    case 'push':
    case 'save': {
      const p = parseArgs(rest, ['-m', '--message']);
      const head = headId(r);
      if (!head) throw new GitError('You do not have the initial commit yet');
      const includeUntracked = has(p, '-u', '--include-untracked');
      const s = computeStatus(r);
      const changed = Object.keys(s.staged).length || Object.keys(s.unstaged).length;
      if (!changed && !(includeUntracked && s.untracked.length)) return 'No local changes to save';
      const cm = commitOf(r, head);
      const msg = opt(p, '-m', '--message') ?? (sub === 'save' ? p.pos.join(' ') : '');
      const message = msg ? `On ${currentBranch(r) ?? '(no branch)'}: ${msg}` : `WIP on ${currentBranch(r) ?? '(no branch)'}: ${short(head)} ${subject(cm)}`;
      const work: Files = {};
      for (const f of new Set([...Object.keys(r.index), ...Object.keys(cm.tree)])) if (r.worktree[f] !== undefined) work[f] = r.worktree[f] as string;
      const untracked: Files = {};
      if (includeUntracked) for (const f of s.untracked) untracked[f] = r.worktree[f] as string;
      r.stash.unshift({ message, base: head, index: { ...r.index }, work, untracked });
      hardResetTo(r, cm.tree);
      for (const f of Object.keys(untracked)) delete r.worktree[f];
      return `Saved working directory and index state ${message}`;
    }
    case 'list':
      return r.stash.map((_e, i) => `stash@{${i}}: ${stashLabel(r, i)}`).join('\n');
    case 'show': {
      const e = r.stash[stashIndex(rest[0])];
      if (!e) throw fatal('log for \'stash\' only has 0 entries');
      return formatStat(treeOf(r, e.base), e.work);
    }
    case 'drop': {
      const i = stashIndex(rest[0]);
      const e = r.stash[i];
      if (!e) throw new GitError(`error: stash@{${i}} is not a valid reference`);
      r.stash.splice(i, 1);
      return `Dropped refs/stash@{${i}} (${blobId(e.message + i).slice(0, 40)})`;
    }
    case 'clear':
      r.stash = [];
      return '';
    case 'pop':
    case 'apply': {
      const i = stashIndex(rest[0]);
      const e = r.stash[i];
      if (!e) throw new GitError('No stash entries found.');
      const head = needHead(r);
      const headTree = treeOf(r, head);
      const base = treeOf(r, e.base);
      const touched = changedPaths(base, e.work);
      assertNoLocalChanges(r, headTree, touched, 'merge', e.work);
      const merged = mergeTrees(base, headTree, e.work, { ours: 'Updated upstream', theirs: 'Stashed changes' });
      for (const f of changedPaths(headTree, merged.tree)) {
        const v = merged.tree[f];
        if (v === undefined) delete r.worktree[f];
        else r.worktree[f] = v;
        if (merged.conflicts[f]) r.conflicts[f] = merged.conflicts[f] as string;
        else if (v !== undefined && headTree[f] === undefined && e.index[f] !== undefined) r.index[f] = v;
      }
      for (const [f, v] of Object.entries(e.untracked)) r.worktree[f] = v;
      if (Object.keys(r.conflicts).length) {
        return `${Object.keys(merged.conflicts).map((f) => `Auto-merging ${f}\nCONFLICT (content): Merge conflict in ${f}`).join('\n')}\nThe stash entry is kept in case you need it again.`;
      }
      const out = renderStatus(r);
      if (sub === 'pop') r.stash.splice(i, 1);
      return `${out}${sub === 'pop' ? `\nDropped refs/stash@{${i}} (${blobId(e.message + i).slice(0, 40)})` : ''}`;
    }
    default:
      throw new GitError(`error: unknown stash subcommand '${sub}'`);
  }
};

// ---------------------------------------------------------------------------------------------------------------
// reflog

export const reflog: Handler = (c, args) => {
  requireInit(c);
  if (args[0] === 'expire') return reflogExpire(c, args.slice(1));
  const p = parseArgs(args);
  const r = c.r;
  const sub = p.pos[0] === 'show' ? p.pos.slice(1) : p.pos;
  const ref = sub[0] ?? 'HEAD';
  const key = ref === 'HEAD' ? 'HEAD' : `refs/heads/${ref}`;
  const log = r.reflog[key] ?? [];
  if (!log.length) throw fatal(`ambiguous argument '${ref}': unknown revision or path not in the working tree.`);
  const deco = decorationMap(r);
  const lines = log.map((e, i) => ({ e, n: log.length - 1 - i })).reverse();
  let limited = lines;
  for (const f of p.flags) if (/^-\d+$/.test(f)) limited = lines.slice(0, Number(f.slice(1)));
  const nIdx = p.opts['-n'];
  if (nIdx) limited = lines.slice(0, Number(nIdx));
  return limited.map(({ e, n }) => `${short(e.id)}${decor(deco, e.id)} ${ref}@{${n}}: ${e.msg}`).join('\n');
};

// ---------------------------------------------------------------------------------------------------------------
// bisect (manual and `run`)

export const bisect: Handler = (c, args) => {
  requireInit(c);
  const r = c.r;
  const sub = args[0];
  const rest = args.slice(1);
  const step = (): string => {
    const op = r.op;
    if (op?.kind !== 'bisect') throw new GitError('You need to start by "git bisect start"');
    if (!op.bad || !op.good.length) return `status: waiting for ${op.bad ? 'a good commit' : op.good.length ? 'a bad commit' : 'both good and bad commits'}`;
    const goodSet = ancestorsOf(r, op.good);
    const candidates = topoLog(r, [op.bad], goodSet);
    if (candidates.length <= 1) {
      const first = candidates[0] ?? op.bad;
      const cm = commitOf(r, first);
      return `${cm.id} is the first bad commit\ncommit ${cm.id}\nAuthor: ${cm.author} <${cm.email}>\nDate:   ${fmtDate(cm.time)}\n\n    ${subject(cm)}`;
    }
    const mid = candidates[Math.floor(candidates.length / 2)] as string;
    const left = candidates.length - 1;
    const steps = Math.max(0, Math.ceil(Math.log2(left + 1)) - 0);
    switchTree(r, treeOf(r, headId(r)), treeOf(r, mid), 'checkout');
    r.head = { detached: mid };
    pushReflog(r, 'HEAD', mid, `checkout: moving to ${short(mid)}`);
    return `Bisecting: ${Math.floor(left / 2)} revision${Math.floor(left / 2) === 1 ? '' : 's'} left to test after this (roughly ${steps} step${steps === 1 ? '' : 's'})\n[${mid}] ${subject(commitOf(r, mid))}`;
  };
  switch (sub) {
    case 'start': {
      if (r.op) throw new GitError('error: a different operation is in progress');
      needHead(r);
      r.op = { kind: 'bisect', bad: null, good: [], start: needHead(r), branch: currentBranch(r) };
      const [bad, good] = rest.filter((x) => !x.startsWith('-'));
      if (bad) bisect(c, ['bad', bad]);
      if (good) return bisect(c, ['good', good]);
      return bad ? '' : 'status: waiting for both good and bad commits';
    }
    case 'good':
    case 'old':
    case 'bad':
    case 'new': {
      const op = r.op;
      if (op?.kind !== 'bisect') throw new GitError('You need to start by "git bisect start"');
      const id = rest[0] ? parseRev(r, rest[0]) : needHead(r);
      if (sub === 'good' || sub === 'old') op.good.push(id);
      else op.bad = id;
      return step();
    }
    case 'reset': {
      const op = r.op;
      if (op?.kind !== 'bisect') return "We are not bisecting.";
      r.op = null;
      const back = op.branch && r.branches[op.branch] ? (r.branches[op.branch] as string) : op.start;
      switchTree(r, treeOf(r, headId(r)), treeOf(r, back), 'checkout');
      r.head = op.branch ? { branch: op.branch } : { detached: back };
      pushReflog(r, 'HEAD', back, `checkout: moving to ${op.branch ?? short(back)}`);
      return `Previous HEAD position was ${short(headId(r) ?? back)}\nSwitched to branch '${op.branch ?? 'HEAD'}'`;
    }
    case 'log':
      return r.op?.kind === 'bisect' ? `git bisect start\n# bad: ${r.op.bad ?? '?'}\n# good: ${r.op.good.join(' ')}` : 'We are not bisecting.';
    default:
      throw new GitError(`usage: git bisect (start|bad|good|reset)`);
  }
};
