import { has, opt, parseArgs } from './args';
import { mergeInto, ahead, needHead, startRebase } from './ops';
import {
  GitError,
  ancestorsOf,
  currentBranch,
  emptyRepo,
  isAncestor,
  mkCommit,
  moveHead,
  parseRev,
  pushReflog,
  short,
  subject,
  commitOf,
  type Ctx,
  type Repo,
} from './model';
import type { Handler } from './cmd';

/** Network-flavoured commands. The "network" is the other Repo objects held by the session. */

const fatal = (m: string) => new GitError(`fatal: ${m}`);

function remoteRepo(c: Ctx, name: string): Repo {
  const url = c.r.remotes[name]?.url;
  if (!url) throw fatal(`'${name}' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.`);
  const remote = c.s.remotes[name];
  if (!remote) throw fatal(`unable to access '${url}': Could not resolve host`);
  return remote;
}

/** Copy a commit and everything it needs from one repository's object store to another. */
function copyCommits(from: Repo, to: Repo, ids: string[]): void {
  for (const id of ancestorsOf(from, ids)) {
    if (!to.commits[id]) to.commits[id] = structuredClone(from.commits[id]!);
  }
}

export const remote: Handler = (c, args) => {
  if (!c.r.initialised) throw fatal('not a git repository (or any of the parent directories): .git');
  const r = c.r;
  const sub = args[0];
  if (!sub || sub === '-v' || sub === '--verbose') {
    const names = Object.keys(r.remotes).sort();
    if (!sub) return names.join('\n');
    return names.flatMap((n) => [`${n}\t${r.remotes[n]?.url} (fetch)`, `${n}\t${r.remotes[n]?.url} (push)`]).join('\n');
  }
  const [name, url] = args.slice(1);
  switch (sub) {
    case 'add': {
      if (!name || !url) throw new GitError('usage: git remote add <name> <url>');
      if (r.remotes[name]) throw new GitError(`error: remote ${name} already exists.`);
      r.remotes[name] = { url };
      if (!c.s.remotes[name]) {
        const fresh = emptyRepo();
        fresh.initialised = true;
        c.s.remotes[name] = fresh;
      }
      return '';
    }
    case 'remove':
    case 'rm': {
      if (!name || !r.remotes[name]) throw new GitError(`error: No such remote: '${name ?? ''}'`);
      delete r.remotes[name];
      for (const k of Object.keys(r.remoteRefs)) if (k.startsWith(`${name}/`)) delete r.remoteRefs[k];
      for (const [b, u] of Object.entries(r.upstream)) if (u.startsWith(`${name}/`)) delete r.upstream[b];
      return '';
    }
    case 'rename': {
      if (!name || !url || !r.remotes[name]) throw new GitError(`error: No such remote: '${name ?? ''}'`);
      r.remotes[url] = r.remotes[name] as { url: string };
      delete r.remotes[name];
      if (c.s.remotes[name]) {
        c.s.remotes[url] = c.s.remotes[name] as Repo;
        delete c.s.remotes[name];
      }
      for (const k of Object.keys(r.remoteRefs)) if (k.startsWith(`${name}/`)) {
        r.remoteRefs[`${url}/${k.slice(name.length + 1)}`] = r.remoteRefs[k] as string;
        delete r.remoteRefs[k];
      }
      for (const [b, u] of Object.entries(r.upstream)) if (u.startsWith(`${name}/`)) r.upstream[b] = `${url}/${u.slice(name.length + 1)}`;
      return '';
    }
    case 'set-url': {
      if (!name || !url || !r.remotes[name]) throw new GitError(`error: No such remote '${name ?? ''}'`);
      r.remotes[name] = { url };
      return '';
    }
    case 'get-url':
      if (!name || !r.remotes[name]) throw new GitError(`error: No such remote '${name ?? ''}'`);
      return (r.remotes[name] as { url: string }).url;
    case 'show': {
      if (!name || !r.remotes[name]) throw new GitError(`error: No such remote '${name ?? ''}'`);
      const rr = c.s.remotes[name];
      return [`* remote ${name}`, `  Fetch URL: ${r.remotes[name]?.url}`, `  Push  URL: ${r.remotes[name]?.url}`, `  HEAD branch: ${rr ? currentBranch(rr) ?? '(unknown)' : '(unknown)'}`].join('\n');
    }
    default:
      throw new GitError(`error: Unknown subcommand: ${sub}`);
  }
};

export function fetchRemote(c: Ctx, name: string, prune = false): string {
  const r = c.r;
  const rr = remoteRepo(c, name);
  const url = r.remotes[name]?.url ?? '';
  const out: string[] = [];
  const w = Math.max(0, ...Object.keys(rr.branches).map((b) => b.length));
  for (const [b, id] of Object.entries(rr.branches).sort()) {
    const ref = `${name}/${b}`;
    const old = r.remoteRefs[ref];
    if (old === id) continue;
    copyCommits(rr, r, [id]);
    r.remoteRefs[ref] = id;
    pushReflog(r, `refs/remotes/${ref}`, id, 'fetch: fast-forward');
    if (!old) out.push(` * [new branch]      ${b.padEnd(w)} -> ${ref}`);
    else if (isAncestor(r, old, id)) out.push(`   ${short(old)}..${short(id)}  ${b.padEnd(w)} -> ${ref}`);
    else out.push(` + ${short(old)}...${short(id)} ${b.padEnd(w)} -> ${ref}  (forced update)`);
  }
  if (prune) {
    for (const ref of Object.keys(r.remoteRefs)) {
      if (ref.startsWith(`${name}/`) && !rr.branches[ref.slice(name.length + 1)]) {
        delete r.remoteRefs[ref];
        out.push(` - [deleted]         (none)     -> ${ref}`);
      }
    }
  }
  for (const [t, v] of Object.entries(rr.tags)) {
    if (!r.tags[t]) {
      copyCommits(rr, r, [v.target]);
      r.tags[t] = { ...v };
      out.push(` * [new tag]         ${t.padEnd(w)} -> ${t}`);
    }
  }
  return out.length ? `From ${url}\n${out.join('\n')}` : '';
}

export const fetch: Handler = (c, args) => {
  if (!c.r.initialised) throw fatal('not a git repository (or any of the parent directories): .git');
  const p = parseArgs(args);
  const r = c.r;
  const names = has(p, '--all') ? Object.keys(r.remotes) : [p.pos[0] ?? upstreamRemote(r) ?? (r.remotes.origin ? 'origin' : '')];
  if (!names[0]) throw fatal("No remote repository specified.  Please, specify either a URL or a\nremote name from which new revisions should be fetched.");
  return names.map((n) => fetchRemote(c, n, has(p, '--prune', '-p'))).filter(Boolean).join('\n');
};

function upstreamRemote(r: Repo): string | undefined {
  const cur = currentBranch(r);
  const up = cur ? r.upstream[cur] : undefined;
  return up ? up.slice(0, up.indexOf('/')) : undefined;
}

export const pull: Handler = (c, args) => {
  if (!c.r.initialised) throw fatal('not a git repository (or any of the parent directories): .git');
  const p = parseArgs(args);
  const r = c.r;
  const cur = currentBranch(r);
  if (!cur) throw new GitError('You are not currently on a branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>');
  const up = r.upstream[cur];
  let remoteName = p.pos[0];
  let remoteBranch = p.pos[1];
  if (!remoteName) {
    if (!up) {
      throw new GitError(`There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=origin/<branch> ${cur}`);
    }
    remoteName = up.slice(0, up.indexOf('/'));
    remoteBranch = up.slice(up.indexOf('/') + 1);
  }
  remoteBranch ??= cur;
  const out: string[] = [];
  const fetched = fetchRemote(c, remoteName);
  if (fetched) out.push(fetched);
  const ref = `${remoteName}/${remoteBranch}`;
  const target = r.remoteRefs[ref];
  if (!target) throw fatal(`couldn't find remote ref ${remoteBranch}`);
  const head = needHead(r);
  const wantRebase = has(p, '--rebase', '-r') || (!has(p, '--no-rebase') && r.config['pull.rebase'] === 'true');
  const ffOnly = has(p, '--ff-only') || r.config['pull.ff'] === 'only';
  const diverged = !isAncestor(r, target, head) && !isAncestor(r, head, target);
  if (isAncestor(r, target, head)) {
    out.push('Already up to date.');
    return out.join('\n');
  }
  if (diverged && !wantRebase && !ffOnly && !has(p, '--no-rebase') && r.config['pull.rebase'] !== 'false') {
    out.push(
      'hint: You have divergent branches and need to specify how to reconcile them.\nhint: You can do so by running one of the following commands sometime before\nhint: your next pull:\nhint:\nhint:   git config pull.rebase false  # merge\nhint:   git config pull.rebase true   # rebase\nhint:   git config pull.ff only       # fast-forward only\nhint:\nhint: You can replace "git config" with "git config --global" to set a default\nhint: preference for all repositories. You can also pass --rebase, --no-rebase,\nhint: or --ff-only on the command line to override the configured default per\nhint: invocation.',
    );
    throw new GitError(`${out.join('\n')}\nfatal: Need to specify how to reconcile divergent branches.`);
  }
  if (diverged && ffOnly) throw new GitError(`${out.join('\n')}\nfatal: Not possible to fast-forward, aborting.`);
  if (wantRebase && diverged) {
    out.push(startRebase(c, target, ref));
    return out.filter(Boolean).join('\n');
  }
  const url = r.remotes[remoteName]?.url ?? '';
  out.push(mergeInto(c, ref, target, { of: url }));
  return out.filter(Boolean).join('\n');
};

export const push: Handler = (c, args) => {
  if (!c.r.initialised) throw fatal('not a git repository (or any of the parent directories): .git');
  const p = parseArgs(args, ['--set-upstream-to']);
  const r = c.r;
  const cur = currentBranch(r);
  const setUp = has(p, '-u', '--set-upstream');
  const force = has(p, '-f', '--force');
  const lease = [...p.flags].some((f) => f.startsWith('--force-with-lease'));
  const deleting = has(p, '-d', '--delete');
  let remoteName = p.pos[0];
  let specs = p.pos.slice(1);
  const upstream = cur ? r.upstream[cur] : undefined;
  if (!remoteName) {
    remoteName = upstream ? upstream.slice(0, upstream.indexOf('/')) : r.remotes.origin ? 'origin' : undefined;
    if (!remoteName) throw new GitError('fatal: No configured push destination.\nEither specify the URL from the command-line or configure a remote repository using\n\n    git remote add <name> <url>\n\nand then push using the remote name\n\n    git push <name>');
    if (!specs.length && !has(p, '--all', '--tags') && cur && !upstream && !setUp) {
      throw new GitError(`fatal: The current branch ${cur} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream ${remoteName} ${cur}\n\nTo have this happen automatically for branches without a tracking\nupstream, see 'push.autoSetupRemote' in 'git help config'.`);
    }
  }
  const rr = remoteRepo(c, remoteName);
  const url = r.remotes[remoteName]?.url ?? '';
  if (!specs.length) {
    if (has(p, '--all')) specs = Object.keys(r.branches);
    else if (!has(p, '--tags')) {
      if (!cur) throw fatal('You are not currently on a branch.');
      const target = upstream && upstream.startsWith(`${remoteName}/`) ? upstream.slice(remoteName.length + 1) : cur;
      specs = [`${cur}:${target}`];
    }
  }
  const lines: string[] = [];
  const errors: string[] = [];
  let rejected: 'fetch first' | 'non-fast-forward' | 'stale info' | 'protected' | null = null;
  const w = Math.max(...specs.map((s) => (s.includes(':') ? s.split(':')[1] ?? '' : s).length), 0);
  for (const raw of specs) {
    let src: string;
    let dst: string;
    if (deleting) {
      src = '';
      dst = raw;
    } else if (raw.includes(':')) {
      [src = '', dst = ''] = raw.split(':');
      if (!dst) dst = src;
    } else {
      src = raw === 'HEAD' ? (cur ?? '') : raw;
      dst = src;
    }
    dst = dst.replace(/^refs\/heads\//, '');
    if (rr.protectedBranches.includes(dst)) {
      lines.push(` ! [remote rejected] ${src || '(delete)'} -> ${dst} (protected branch hook declined)`);
      errors.push(`remote: error: GH006: Protected branch update failed for refs/heads/${dst}.\nremote: error: Changes must be made through a pull request.`);
      rejected = 'protected';
      continue;
    }
    if (!src) {
      if (!rr.branches[dst]) throw new GitError(`error: unable to delete '${dst}': remote ref does not exist`);
      delete rr.branches[dst];
      delete r.remoteRefs[`${remoteName}/${dst}`];
      lines.push(` - [deleted]         ${dst}`);
      continue;
    }
    const id = parseRev(r, src);
    if (!r.branches[src] && !/^[0-9a-f]{7,40}$/.test(src) && !r.tags[src]) {
      if (!r.branches[src]) throw new GitError(`error: src refspec ${src} does not match any\nerror: failed to push some refs to '${url}'`);
    }
    const tip = rr.branches[dst];
    const label = `${src} -> ${dst}`.padEnd(w * 2 + 4);
    if (tip === id) {
      lines.push(` = [up to date]      ${label}`.trimEnd());
      r.remoteRefs[`${remoteName}/${dst}`] = id;
      continue;
    }
    let forced = false;
    if (tip && !isAncestor(r, tip, id)) {
      if (lease) {
        const known = r.remoteRefs[`${remoteName}/${dst}`];
        if (known !== tip) {
          lines.push(` ! [rejected]        ${src} -> ${dst} (stale info)`);
          rejected ??= 'stale info';
          continue;
        }
        forced = true;
      } else if (force) forced = true;
      else {
        const why = r.commits[tip] ? 'non-fast-forward' : 'fetch first';
        lines.push(` ! [rejected]        ${src} -> ${dst} (${why})`);
        rejected ??= why;
        continue;
      }
    }
    for (const cid of ancestorsOf(r, [id])) if (!rr.commits[cid]) rr.commits[cid] = structuredClone(r.commits[cid]!);
    rr.branches[dst] = id;
    pushReflog(rr, `refs/heads/${dst}`, id, 'push');
    r.remoteRefs[`${remoteName}/${dst}`] = id;
    if (!tip) lines.push(` * [new branch]      ${src} -> ${dst}`);
    else if (forced) lines.push(` + ${short(tip)}...${short(id)} ${src} -> ${dst} (forced update)`);
    else lines.push(`   ${short(tip)}..${short(id)}  ${src} -> ${dst}`);
    if (setUp && src === cur) {
      r.upstream[src] = `${remoteName}/${dst}`;
      lines.push(`branch '${src}' set up to track '${remoteName}/${dst}'.`);
    }
  }
  if (has(p, '--tags')) {
    for (const [t, v] of Object.entries(r.tags)) {
      if (rr.tags[t]) continue;
      for (const cid of ancestorsOf(r, [v.target])) if (!rr.commits[cid]) rr.commits[cid] = structuredClone(r.commits[cid]!);
      rr.tags[t] = { ...v };
      lines.push(` * [new tag]         ${t} -> ${t}`);
    }
  }
  if (!lines.length) return 'Everything up-to-date';
  if (lines.every((l) => l.startsWith(' = '))) return 'Everything up-to-date';
  const head = `To ${url}`;
  if (rejected) {
    const hint =
      rejected === 'fetch first'
        ? "hint: Updates were rejected because the remote contains work that you do not\nhint: have locally. This is usually caused by another repository pushing to\nhint: the same ref. If you want to integrate the remote changes, use\nhint: 'git pull' before pushing again.\nhint: See the 'Note about fast-forwards' in 'git push --help' for details."
        : rejected === 'non-fast-forward'
          ? "hint: Updates were rejected because the tip of your current branch is behind\nhint: its remote counterpart. If you want to integrate the remote changes,\nhint: use 'git pull' before pushing again.\nhint: See the 'Note about fast-forwards' in 'git push --help' for details."
          : '';
    throw new GitError(`${errors.join('\n')}${errors.length ? '\n' : ''}${head}\n${lines.join('\n')}\nerror: failed to push some refs to '${url}'${hint ? `\n${hint}` : ''}`);
  }
  void opt;
  return `${head}\n${lines.join('\n')}`;
};

// ---------------------------------------------------------------------------------------------------------------
// a tiny `gh` (GitHub CLI) for the pull-request story

export const gh: Handler = (c, args) => {
  const r = c.r;
  const name = r.remotes.origin ? 'origin' : Object.keys(r.remotes)[0];
  if (!name) throw new GitError('error: no GitHub remote found: add one with git remote add origin <url>');
  const rr = remoteRepo(c, name);
  const [group, sub, ...rest] = args;
  if (group !== 'pr') throw new GitError('gh: only `gh pr create|list|view|merge` is available in the simulator');
  const p = parseArgs(rest, ['--title', '-t', '--base', '-B', '--head', '-H', '--body', '-b']);
  if (sub === 'create') {
    const base = opt(p, '--base', '-B') ?? 'main';
    const head = opt(p, '--head', '-H') ?? currentBranch(r);
    const title = opt(p, '--title', '-t');
    if (!head) throw new GitError('error: no head branch: pass --head');
    if (!title) throw new GitError('error: --title is required in the simulator (there is no editor)');
    if (!rr.branches[head]) throw new GitError(`error: branch '${head}' is not on the remote yet. Push it first: git push -u ${name} ${head}`);
    const n = rr.prs.length + 1;
    rr.prs.push({ n, title, base, head, state: 'open' });
    return `https://github.com/example/project/pull/${n}`;
  }
  if (sub === 'list') {
    const open = rr.prs.filter((x) => x.state === 'open');
    return open.length ? open.map((x) => `#${x.n}\t${x.title}\t${x.head}`).join('\n') : 'no open pull requests';
  }
  const n = Number(p.pos[0]);
  const pr = rr.prs.find((x) => x.n === n);
  if (sub === 'view') {
    if (!pr) throw new GitError(`error: no pull request #${p.pos[0] ?? ''}`);
    return `${pr.title} #${pr.n}\n${pr.state}\n${pr.head} -> ${pr.base}`;
  }
  if (sub === 'merge') {
    if (!pr) throw new GitError(`error: no pull request #${p.pos[0] ?? ''}`);
    if (pr.state !== 'open') throw new GitError(`error: pull request #${pr.n} is ${pr.state}`);
    const headId0 = rr.branches[pr.head];
    const baseId = rr.branches[pr.base];
    if (!headId0 || !baseId) throw new GitError('error: branches of the pull request are missing');
    const rc: Ctx = { s: c.s, r: rr };
    const saved = rr.head;
    rr.head = { branch: pr.base };
    rr.index = { ...(rr.commits[baseId]?.tree ?? {}) };
    rr.worktree = { ...rr.index };
    try {
      if (has(p, '--rebase', '-r')) throw new GitError('error: gh pr merge --rebase is not available in the simulator, use --merge or --squash');
      if (has(p, '--squash', '-s')) {
        mergeInto(rc, pr.head, headId0, { squash: true });
        if (Object.keys(rr.conflicts).length) throw new GitError('CONFLICT');
        const nc = mkCommit(rc, { parents: [baseId], tree: { ...rr.index }, message: `${pr.title} (#${pr.n})` });
        moveHead(rr, nc.id, `squash merge: ${pr.title}`);
      } else {
        mergeInto(rc, pr.head, headId0, { noFf: true, message: `Merge pull request #${pr.n} from ${pr.head}` });
      }
    } catch (e) {
      rr.head = saved;
      rr.op = null;
      rr.conflicts = {};
      if (e instanceof GitError && /CONFLICT|conflict/.test(e.message)) throw new GitError('error: Pull request is not mergeable: it has conflicts with the base branch. Resolve them locally first.');
      throw e;
    }
    if (rr.op) {
      rr.op = null;
      rr.conflicts = {};
      rr.head = saved;
      throw new GitError('error: Pull request is not mergeable: it has conflicts with the base branch. Resolve them locally first.');
    }
    pr.state = 'merged';
    rr.head = saved;
    return `Merged pull request #${pr.n} (${subject(commitOf(rr, rr.branches[pr.base] as string))})`;
  }
  throw new GitError('gh: only `gh pr create|list|view|merge` is available in the simulator');
};

export { ahead };
