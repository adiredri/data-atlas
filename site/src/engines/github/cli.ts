import { has, opt, parseArgs, type Parsed } from '../git/args';
import { GitError, commitOf, currentBranch, isAncestor, mkCommit, parseRev, pushReflog, setBranch, subject, treeOf, type Ctx, type Repo } from '../git/model';
import type { Handler } from '../git/cmd';
import { approveRun, rerunRun, startWorkflows, type TriggerEvent } from './actions';
import { findCodeowners, parseCodeowners } from './codeowners';
import {
  actorOf, changedFiles, checkRows, commitsOnly, defaultBranch, fillPr, findPr, githubRemote, HubError, hubOf, nextNumber, prUrl, rank, roleOf, workflowFiles, type FullPr,
} from './hub';
import { emptyRule, mergeStatus, ownersToRequest, performMerge, reviewState } from './protect';
import { syncHub } from './sync';
import type { Hub, Issue, Release, Role, Run } from './types';
import { formatDiagnostics, validateDependabot, validateWorkflow } from './validate';
import { get, isScalar, parseYaml, str } from './yaml';
import { parseWorkflow } from './validate';

/** `gh`, the GitHub command line, for the simulated GitHub. Real subcommands behave like the real ones where the lessons need it. */

const fail = (m: string) => new GitError(m);
const list = (p: Parsed, ...names: string[]): string[] => names.flatMap((n) => p.all[n] ?? []).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean);

interface G {
  c: Ctx;
  remote: string;
  rr: Repo;
  hub: Hub;
  actor: string;
}

function need(g: G, min: Role, what: string) {
  if (rank(roleOf(g.hub, g.actor)) < rank(min)) throw fail(`HTTP 403: ${g.actor} does not have ${min === 'admin' ? 'admin' : 'write'} access: ${what}`);
}

function ctxOf(c: Ctx): G {
  const r = githubRemote(c);
  if (!r) throw fail('error: no GitHub remote found: add one with git remote add origin <url>');
  const hub = hubOf(c.s, r.rr, c.r.remotes[r.name]?.url);
  return { c, remote: r.name, rr: r.rr, hub, actor: actorOf(c.s) };
}

function prArg(g: G, p: Parsed, i = 0): FullPr {
  const a = p.pos[i];
  if (a !== undefined && /^#?\d+$/.test(a)) return findPr(g.rr, a.replace('#', ''), g.hub.me);
  const branch = a ?? currentBranch(g.c.r);
  if (!branch) throw fail('error: no pull request given and you are not on a branch');
  const pr = [...g.rr.prs].reverse().find((x) => x.head === branch && x.state === 'open') ?? [...g.rr.prs].reverse().find((x) => x.head === branch);
  if (!pr) throw fail(`no pull requests found for branch "${branch}"`);
  return fillPr(pr, g.hub.me);
}

const stateLabel = (pr: FullPr) => (pr.state === 'merged' ? 'MERGED' : pr.state === 'closed' ? 'CLOSED' : pr.draft ? 'DRAFT' : 'OPEN');

function checkLine(st: 'success' | 'failure' | 'pending' | 'skipped' | 'cancelled'): string {
  return st === 'success' ? 'pass' : st === 'failure' ? 'fail' : st === 'pending' ? 'pending' : st === 'skipped' ? 'skipping' : 'cancel';
}

// ---------------------------------------------------------------------------------------------------------------
// pr

function prView(g: G, pr: FullPr): string {
  const head = g.rr.branches[pr.head];
  const base = g.rr.branches[pr.base];
  const n = head && base ? commitsOnly(g.rr, base, head).length : 0;
  const lines = [`${pr.title} #${pr.n}`, `${stateLabel(pr)} · ${pr.author} wants to merge ${n} commit${n === 1 ? '' : 's'} into ${pr.base} from ${pr.head}`];
  if (pr.labels.length) lines.push(`labels: ${pr.labels.join(', ')}`);
  if (pr.assignees.length) lines.push(`assignees: ${pr.assignees.join(', ')}`);
  if (pr.reviewers.length) lines.push(`reviewers: ${pr.reviewers.join(', ')} (requested)`);
  const { approvedBy, changesBy } = reviewState(g.hub, pr);
  if (approvedBy.length || changesBy.length) lines.push(`reviews: ${[...approvedBy.map((u) => `${u} approved`), ...changesBy.map((u) => `${u} requested changes`)].join(', ')}`);
  if (pr.state === 'open') {
    const st = mergeStatus(g.c.s, g.rr, g.hub, pr, { actor: g.actor });
    lines.push(`checks: ${st.checks.length ? st.checks.map((x) => `${x.state === 'success' ? '✓' : x.state === 'failure' ? '✗' : '…'} ${x.name}`).join('  ') : 'none'}`);
    lines.push(st.ok ? 'merge: ready to merge' : `merge: blocked\n${st.blockers.map((b) => `  - ${b}`).join('\n')}`);
    if (pr.auto) lines.push(`auto-merge: enabled (${pr.auto})`);
  }
  if (pr.state === 'merged') lines.push(`merged by ${pr.mergedBy ?? '?'} (${pr.method ?? 'merge'})`);
  if (pr.body) lines.push('', pr.body);
  for (const cm of pr.comments) lines.push('', `${cm.user} commented: ${cm.body}`);
  lines.push('', prUrl(g.hub, pr.n));
  return lines.join('\n');
}

function createPr(g: G, p: Parsed): string {
  const r = g.c.r;
  const base = opt(p, '--base', '-B') ?? defaultBranch(g.rr);
  const head = opt(p, '--head', '-H') ?? currentBranch(r);
  if (!head) throw fail('error: no head branch: pass --head');
  if (!g.rr.branches[head]) throw fail(`error: branch '${head}' is not on the remote yet. Push it first: git push -u ${g.remote} ${head}`);
  if (!g.rr.branches[base]) throw fail(`error: base branch '${base}' does not exist on ${g.remote}`);
  if (head === base) throw fail(`error: head and base are the same branch (${base})`);
  if (isAncestor(g.rr, g.rr.branches[head] as string, g.rr.branches[base] as string)) throw fail(`pull request create failed: GraphQL: No commits between ${base} and ${head} (A pull request cannot be created without new commits)`);
  const dup = g.rr.prs.find((x) => x.state === 'open' && x.head === head && x.base === base);
  if (dup) throw fail(`a pull request for branch "${head}" into branch "${base}" already exists:\n${prUrl(g.hub, dup.n)}`);
  let title = opt(p, '--title', '-t');
  let body = opt(p, '--body', '-b') ?? '';
  if (has(p, '--fill', '-f')) {
    const cs = commitsOnly(g.rr, g.rr.branches[base] as string, g.rr.branches[head] as string);
    if (!cs.length) throw fail('error: no commits to fill from');
    title ??= subject(commitOf(g.rr, cs[0] as string));
    if (!body) body = cs.slice(1).map((id) => `- ${subject(commitOf(g.rr, id))}`).join('\n');
  }
  if (!title) throw fail('error: --title is required in the simulator (there is no editor). Use --title and --body, or --fill');
  const labels = list(p, '--label', '-l');
  for (const l of labels) if (!g.hub.labels[l]) throw fail(`could not add label: '${l}' not found`);
  const pr = fillPr({ n: nextNumber(g.rr), title, base, head, state: 'open' }, g.hub.me);
  pr.author = g.actor;
  pr.body = body;
  pr.draft = has(p, '--draft', '-d');
  pr.labels = labels;
  pr.assignees = list(p, '--assignee', '-a').map((a) => (a === '@me' ? g.actor : a));
  pr.reviewers = list(p, '--reviewer', '-r');
  for (const o of ownersToRequest(g.rr, pr)) if (!pr.reviewers.includes(o)) pr.reviewers.push(o);
  g.rr.prs.push(pr);
  syncHub(g.c.s);
  return prUrl(g.hub, pr.n);
}

function mergePr(g: G, p: Parsed): string {
  const pr = prArg(g, p);
  need(g, 'write', 'merge a pull request');
  if (pr.state !== 'open') throw fail(`error: pull request #${pr.n} is ${pr.state}`);
  const method = has(p, '--squash', '-s') ? 'squash' : has(p, '--rebase', '-r') ? 'rebase' : has(p, '--merge', '-m') ? 'merge' : null;
  if (!method) throw fail('error: --merge, --rebase, or --squash required when not running interactively');
  const st = mergeStatus(g.c.s, g.rr, g.hub, pr, { method, actor: g.actor });
  const lines: string[] = [];
  if (has(p, '--auto')) {
    if (st.conflicts || pr.draft) throw fail(`error: pull request #${pr.n} cannot be merged automatically: ${st.conflicts ? 'it has conflicts' : 'it is a draft'}`);
    if (!st.ok) {
      pr.auto = method;
      return `✓ Pull request #${pr.n} will be automatically merged via ${method} when all requirements are met`;
    }
  } else if (has(p, '--disable-auto')) {
    pr.auto = null;
    return `✓ Auto-merge disabled for pull request #${pr.n}`;
  } else if (!st.ok) {
    if (has(p, '--admin')) {
      if (!st.adminBypass) throw fail(`error: --admin cannot bypass this: ${roleOf(g.hub, g.actor) !== 'admin' ? 'you are not an admin' : 'the rule applies to administrators too ("Do not allow bypassing the above settings"), or the pull request has conflicts or is a draft'}`);
      lines.push(`! Merging pull request #${pr.n} with administrator rights, bypassing: ${st.blockers.join('; ')}`);
    } else {
      throw fail(`GraphQL: Pull request #${pr.n} is not mergeable: the base branch policy prohibits the merge.\n${st.blockers.map((b) => `- ${b}`).join('\n')}\nuse --auto to merge when the requirements are met, or --admin to override (administrators only)`);
    }
  }
  try {
    performMerge(g.c.s, g.rr, g.hub, pr, method, g.actor);
  } catch {
    throw fail(`GraphQL: Pull request #${pr.n} is not mergeable: it has conflicts with the base branch. Resolve them locally first.`);
  }
  pr.auto = null;
  lines.push(`✓ ${method === 'squash' ? 'Squashed and merged' : method === 'rebase' ? 'Rebased and merged' : 'Merged'} pull request #${pr.n} (${pr.title})`);
  if (has(p, '--delete-branch', '-d')) {
    delete g.rr.branches[pr.head];
    delete g.c.r.remoteRefs[`${g.remote}/${pr.head}`];
    if (g.c.r.branches[pr.head] && currentBranch(g.c.r) !== pr.head) delete g.c.r.branches[pr.head];
    lines.push(`✓ Deleted branch ${pr.head}`);
  }
  syncHub(g.c.s);
  return lines.join('\n');
}

/** Short options that take a value differ per subcommand: `-a` is an assignee in `create` and "approve" in `review`. */
const PR_SHORT: Record<string, string[]> = {
  create: ['-t', '-B', '-H', '-b', '-l', '-r', '-a'],
  list: ['-B', '-H', '-l', '-a', '-s', '-A'],
  review: ['-b'],
  merge: ['-b', '-t'],
  close: ['-c'],
  reopen: ['-c'],
  comment: ['-b'],
  edit: ['-t', '-B', '-b'],
};

function prCmd(g: G, sub: string | undefined, rest: string[]): string {
  const p = parseArgs(rest, [...(PR_SHORT[sub ?? ''] ?? []), '--title', '--base', '--head', '--body', '--label', '--reviewer', '--assignee', '--state', '--author', '--add-label', '--remove-label', '--add-reviewer', '--remove-reviewer']);
  switch (sub) {
    case 'create':
      need(g, 'write', 'open a pull request');
      return createPr(g, p);
    case 'list': {
      const state = opt(p, '--state', '-s') ?? 'open';
      const label = opt(p, '--label', '-l');
      const author = opt(p, '--author', '-A');
      const rows = g.rr.prs.map((x) => fillPr(x, g.hub.me)).filter((x) => (state === 'all' || (state === 'open' ? x.state === 'open' : state === 'merged' ? x.state === 'merged' : x.state === 'closed')) && (!label || x.labels.includes(label)) && (!author || x.author === (author === '@me' ? g.actor : author)));
      return rows.length ? rows.map((x) => `#${x.n}\t${x.title}\t${x.head}\t${stateLabel(x)}`).join('\n') : `no ${state === 'all' ? '' : `${state} `}pull requests match`;
    }
    case 'view':
      return prView(g, prArg(g, p));
    case 'checks': {
      const pr = prArg(g, p);
      const head = g.rr.branches[pr.head];
      const rows = head ? checkRows(g.hub, head) : [];
      if (!rows.length) throw fail(`no checks reported on the '${pr.head}' branch`);
      const text = rows.map((r) => `${r.name}\t${checkLine(r.state)}\t0s\t${prUrl(g.hub, r.runId).replace(/(pull|issues)\/\d+$/, `actions/runs/${r.runId}`)}`).join('\n');
      if (rows.some((r) => r.state === 'failure' || r.state === 'cancelled')) throw fail(`${text}\n\nSome checks were not successful`);
      if (rows.some((r) => r.state === 'pending')) throw fail(`${text}\n\nSome checks are still pending`);
      return text;
    }
    case 'review': {
      const pr = prArg(g, p);
      const kind = has(p, '--approve', '-a') ? 'APPROVED' : has(p, '--request-changes', '-r') ? 'CHANGES_REQUESTED' : has(p, '--comment', '-c') ? 'COMMENTED' : null;
      if (!kind) throw fail('error: specify one of --approve, --request-changes or --comment');
      const body = opt(p, '--body', '-b') ?? '';
      if (kind !== 'APPROVED' && !body) throw fail(`error: body cannot be blank for ${kind === 'COMMENTED' ? 'comment' : 'request-changes'} review`);
      if (pr.state !== 'open') throw fail(`error: pull request #${pr.n} is ${pr.state}`);
      if (kind !== 'COMMENTED' && pr.author === g.actor) throw fail(`GraphQL: Can not ${kind === 'APPROVED' ? 'approve' : 'request changes on'} your own pull request`);
      pr.reviews.push({ user: g.actor, state: kind, sha: g.rr.branches[pr.head] as string, body });
      pr.reviewers = pr.reviewers.filter((r) => r !== g.actor);
      syncHub(g.c.s);
      return `✓ ${kind === 'APPROVED' ? 'Approved' : kind === 'CHANGES_REQUESTED' ? 'Requested changes on' : 'Reviewed'} pull request #${pr.n}`;
    }
    case 'merge':
      return mergePr(g, p);
    case 'ready': {
      const pr = prArg(g, p);
      pr.draft = has(p, '--undo');
      return pr.draft ? `✓ Pull request #${pr.n} is converted to "draft"` : `✓ Pull request #${pr.n} is marked as "ready for review"`;
    }
    case 'close':
    case 'reopen': {
      const pr = prArg(g, p);
      if (sub === 'close') {
        if (pr.state !== 'open') throw fail(`error: pull request #${pr.n} is already ${pr.state}`);
        pr.state = 'closed';
        pr.auto = null;
        return `✓ Closed pull request #${pr.n} (${pr.title})`;
      }
      if (pr.state === 'merged') throw fail(`error: pull request #${pr.n} was merged and cannot be reopened`);
      pr.state = 'open';
      return `✓ Reopened pull request #${pr.n} (${pr.title})`;
    }
    case 'comment': {
      const pr = prArg(g, p);
      const body = opt(p, '--body', '-b');
      if (!body) throw fail('error: --body is required');
      pr.comments.push({ user: g.actor, body });
      return prUrl(g.hub, pr.n);
    }
    case 'edit': {
      const pr = prArg(g, p);
      const t = opt(p, '--title', '-t');
      if (t) pr.title = t;
      const b = opt(p, '--body', '-b');
      if (b !== undefined) pr.body = b;
      const bs = opt(p, '--base', '-B');
      if (bs) pr.base = bs;
      for (const l of list(p, '--add-label')) {
        if (!g.hub.labels[l]) throw fail(`could not add label: '${l}' not found`);
        if (!pr.labels.includes(l)) pr.labels.push(l);
      }
      pr.labels = pr.labels.filter((l) => !list(p, '--remove-label').includes(l));
      for (const r of list(p, '--add-reviewer')) if (!pr.reviewers.includes(r)) pr.reviewers.push(r);
      pr.reviewers = pr.reviewers.filter((r) => !list(p, '--remove-reviewer').includes(r));
      syncHub(g.c.s);
      return prUrl(g.hub, pr.n);
    }
    default:
      throw fail('gh pr: use create, list, view, checks, review, merge, ready, close, reopen, comment or edit');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// issue, label

function issueArg(g: G, p: Parsed): Issue {
  const n = Number((p.pos[0] ?? '').replace('#', ''));
  const i = g.hub.issues.find((x) => x.n === n);
  if (!i) throw fail(`could not find issue #${p.pos[0] ?? ''}`);
  return i;
}

function issueCmd(g: G, sub: string | undefined, rest: string[]): string {
  const p = parseArgs(rest, ['--title', '-t', '--body', '-b', '--label', '-l', '--assignee', '-a', '--state', '-s', '--add-label', '--remove-label', '--add-assignee', '--remove-assignee', '--comment', '-c']);
  const hub = g.hub;
  switch (sub) {
    case 'create': {
      const title = opt(p, '--title', '-t');
      if (!title) throw fail('error: --title is required in the simulator (there is no editor)');
      const labels = list(p, '--label', '-l');
      for (const l of labels) if (!hub.labels[l]) throw fail(`could not add label: '${l}' not found`);
      const i: Issue = { n: nextNumber(g.rr), title, body: opt(p, '--body', '-b') ?? '', state: 'open', author: g.actor, labels, assignees: list(p, '--assignee', '-a').map((a) => (a === '@me' ? g.actor : a)), comments: [], closedBy: null };
      hub.issues.push(i);
      return prUrl(hub, i.n, 'issues');
    }
    case 'list': {
      const state = opt(p, '--state', '-s') ?? 'open';
      const label = opt(p, '--label', '-l');
      const assignee = opt(p, '--assignee', '-a');
      const rows = hub.issues.filter((i) => (state === 'all' || i.state === state) && (!label || i.labels.includes(label)) && (!assignee || i.assignees.includes(assignee === '@me' ? g.actor : assignee)));
      return rows.length ? rows.map((i) => `#${i.n}\t${i.title}\t${i.labels.join(', ')}\t${i.state.toUpperCase()}`).join('\n') : `no ${state === 'all' ? '' : `${state} `}issues match`;
    }
    case 'view': {
      const i = issueArg(g, p);
      return [`${i.title} #${i.n}`, `${i.state.toUpperCase()} · opened by ${i.author}${i.closedBy ? ` · closed by pull request #${i.closedBy}` : ''}`, `labels: ${i.labels.join(', ') || '-'}`, `assignees: ${i.assignees.join(', ') || '-'}`, '', i.body, ...i.comments.map((c) => `\n${c.user} commented: ${c.body}`), '', prUrl(hub, i.n, 'issues')].join('\n');
    }
    case 'close':
    case 'reopen': {
      const i = issueArg(g, p);
      const c = opt(p, '--comment', '-c');
      if (c) i.comments.push({ user: g.actor, body: c });
      i.state = sub === 'close' ? 'closed' : 'open';
      if (sub === 'reopen') i.closedBy = null;
      return `✓ ${sub === 'close' ? 'Closed' : 'Reopened'} issue #${i.n} (${i.title})`;
    }
    case 'comment': {
      const i = issueArg(g, p);
      const body = opt(p, '--body', '-b');
      if (!body) throw fail('error: --body is required');
      i.comments.push({ user: g.actor, body });
      return prUrl(hub, i.n, 'issues');
    }
    case 'edit': {
      const i = issueArg(g, p);
      const t = opt(p, '--title', '-t');
      if (t) i.title = t;
      for (const l of list(p, '--add-label')) {
        if (!hub.labels[l]) throw fail(`could not add label: '${l}' not found`);
        if (!i.labels.includes(l)) i.labels.push(l);
      }
      i.labels = i.labels.filter((l) => !list(p, '--remove-label').includes(l));
      for (const a of list(p, '--add-assignee')) if (!i.assignees.includes(a)) i.assignees.push(a);
      i.assignees = i.assignees.filter((a) => !list(p, '--remove-assignee').includes(a));
      return prUrl(hub, i.n, 'issues');
    }
    default:
      throw fail('gh issue: use create, list, view, close, reopen, comment or edit');
  }
}

function labelCmd(g: G, sub: string | undefined, rest: string[]): string {
  const p = parseArgs(rest, ['--color', '-c', '--description', '-d']);
  const name = p.pos[0];
  switch (sub) {
    case 'create': {
      need(g, 'write', 'create a label');
      if (!name) throw fail('error: label name required');
      if (g.hub.labels[name]) throw fail(`label with name "${name}" already exists; use \`--force\` to update its color and description`);
      g.hub.labels[name] = { color: (opt(p, '--color', '-c') ?? 'ededed').replace('#', ''), description: opt(p, '--description', '-d') ?? '' };
      return `✓ Label "${name}" created in ${g.hub.owner}/${g.hub.name}`;
    }
    case 'list':
      return Object.entries(g.hub.labels).map(([n, l]) => `${n}\t${l.description}\t#${l.color}`).join('\n');
    case 'delete': {
      need(g, 'write', 'delete a label');
      if (!name || !g.hub.labels[name]) throw fail(`label "${name ?? ''}" not found`);
      delete g.hub.labels[name];
      for (const i of g.hub.issues) i.labels = i.labels.filter((l) => l !== name);
      for (const pr of g.rr.prs) if (pr.labels) pr.labels = pr.labels.filter((l) => l !== name);
      return `✓ Label "${name}" deleted from ${g.hub.owner}/${g.hub.name}`;
    }
    default:
      throw fail('gh label: use create, list or delete');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// workflow, run

function runArg(g: G, p: Parsed): Run {
  const id = Number(p.pos[0]);
  const r = g.hub.runs.find((x) => x.id === id);
  if (!r) throw fail(`could not find any workflow run with ID ${p.pos[0] ?? ''}`);
  return r;
}

function runLabel(r: Run): string {
  return r.status === 'waiting' ? 'waiting' : r.conclusion;
}

function runView(r: Run, logs: boolean): string {
  const out = [`${r.conclusion === 'success' ? '✓' : r.conclusion === 'failure' ? 'X' : '*'} ${r.branch}: ${r.workflow}${r.title ? ` · ${r.title}` : ''} (run ${r.id})`, `Triggered via ${r.event} by ${r.actor}, commit ${r.sha.slice(0, 7)}`];
  if (r.note) out.push('', `! ${r.note}`);
  out.push('', 'JOBS');
  for (const j of r.jobs) {
    out.push(`${j.conclusion === 'success' ? '✓' : j.conclusion === 'failure' ? 'X' : j.conclusion === 'waiting' ? '*' : '-'} ${j.name}${j.environment ? ` (environment: ${j.environment})` : ''}`);
    for (const s of j.steps) {
      out.push(`  ${s.conclusion === 'success' ? '✓' : s.conclusion === 'failure' ? 'X' : '-'} ${s.name}`);
      if (logs || s.conclusion === 'failure') for (const l of s.log) out.push(`      ${l}`);
    }
  }
  return out.join('\n');
}

function workflowCmd(g: G, sub: string | undefined, rest: string[]): string {
  const p = parseArgs(rest, ['--ref', '-r', '--field', '-f', '--raw-field', '-F']);
  const def = g.rr.branches[defaultBranch(g.rr)];
  const files = def ? workflowFiles(treeOf(g.rr, def)) : [];
  if (sub === 'list') return files.length ? files.map(([path, text]) => `${(str(get(parseWorkflow(text).root ?? undefined, 'name')) ?? path.replace('.github/workflows/', ''))}\tactive\t${path}`).join('\n') : 'no workflows found';
  const file = p.pos[0];
  if (sub === 'run' || sub === 'view') {
    if (!file) throw fail('error: workflow file required, for example ci.yml');
    const ref = opt(p, '--ref', '-r') ?? defaultBranch(g.rr);
    const tip = g.rr.branches[ref];
    if (!tip) throw fail(`error: ref "${ref}" does not exist on the remote`);
    const path = `.github/workflows/${file.replace('.github/workflows/', '')}`;
    const text = treeOf(g.rr, tip)[path];
    if (text === undefined) throw fail(`could not find any workflows named ${file}`);
    if (sub === 'view') return `${str(get(parseWorkflow(text).root ?? undefined, 'name')) ?? path}\n${path}\n\n${text}`;
    need(g, 'write', 'run a workflow');
    const doc = parseWorkflow(text).root;
    const on = get(doc ?? undefined, 'on');
    const hasDispatch = on && ((isScalar(on) && on.raw === 'workflow_dispatch') || (on.t === 'seq' && on.items.some((i) => isScalar(i) && i.raw === 'workflow_dispatch')) || (on.t === 'map' && on.entries.some((e) => e.key === 'workflow_dispatch')));
    if (!hasDispatch) throw fail(`HTTP 422: Workflow does not have 'workflow_dispatch' trigger (${path})`);
    const inputs: Record<string, string> = {};
    for (const kv of [...(p.all['--field'] ?? []), ...(p.all['-f'] ?? []), ...(p.all['--raw-field'] ?? []), ...(p.all['-F'] ?? [])]) {
      const i = kv.indexOf('=');
      if (i > 0) inputs[kv.slice(0, i)] = kv.slice(i + 1);
    }
    const defs = get(get(on, 'workflow_dispatch'), 'inputs');
    if (defs && defs.t === 'map') {
      for (const d of defs.entries) {
        const required = str(get(d.value, 'required')) === 'true' && get(d.value, 'default') === undefined;
        if (required && inputs[d.key] === undefined) throw fail(`error: required input '${d.key}' not provided`);
        const opts = d.value.t === 'map' && get(d.value, 'options')?.t === 'seq' ? (get(d.value, 'options') as { items: Array<{ t: string; raw?: string }> }).items.map((x) => x.raw ?? '') : [];
        if (inputs[d.key] !== undefined && opts.length && !opts.includes(inputs[d.key] as string)) throw fail(`HTTP 422: Provided value '${inputs[d.key]}' for input '${d.key}' not in the list of allowed values`);
      }
    }
    const ev: TriggerEvent = { name: 'workflow_dispatch', branch: ref, sha: tip, actor: g.actor, changed: [], inputs };
    const runs = startWorkflows(g.c.s, g.rr, g.hub, ev, path);
    return `✓ Created workflow_dispatch event for ${file} at ${ref}${runs[0] ? ` (run ${runs[0].id})` : ''}`;
  }
  throw fail('gh workflow: use list, view or run');
}

function runCmd(g: G, sub: string | undefined, rest: string[]): string {
  const p = parseArgs(rest, ['--workflow', '-w', '--branch', '-b', '--status', '-s', '--event', '-e', '--limit', '-L']);
  switch (sub) {
    case 'list': {
      const wf = opt(p, '--workflow', '-w');
      const br = opt(p, '--branch', '-b');
      const status = opt(p, '--status', '-s');
      const ev = opt(p, '--event', '-e');
      const rows = [...g.hub.runs].reverse().filter((r) => (!wf || r.workflow === wf || r.path.endsWith(wf)) && (!br || r.branch === br) && (!status || runLabel(r) === status) && (!ev || r.event === ev));
      return rows.length ? rows.map((r) => `${r.conclusion === 'success' ? '✓' : r.conclusion === 'failure' ? 'X' : '*'}\t${runLabel(r)}\t${r.title || r.workflow}\t${r.workflow}\t${r.branch}\t${r.event}\t${r.id}`).join('\n') : 'no runs found';
    }
    case 'view':
      return runView(runArg(g, p), has(p, '--log'));
    case 'rerun': {
      need(g, 'write', 'rerun a workflow');
      const r = runArg(g, p);
      rerunRun(g.c.s, g.rr, g.hub, r, has(p, '--failed'));
      return `✓ Requested rerun of run ${r.id}`;
    }
    case 'cancel': {
      const r = runArg(g, p);
      if (r.status !== 'waiting') throw fail(`HTTP 409: Cannot cancel a workflow run that is completed (run ${r.id})`);
      r.status = 'completed';
      r.conclusion = 'cancelled';
      for (const j of r.jobs) if (j.conclusion === 'waiting') {
        j.conclusion = 'cancelled';
        j.status = 'completed';
      }
      return `✓ Request to cancel workflow submitted (run ${r.id})`;
    }
    default:
      throw fail('gh run: use list, view [--log], rerun or cancel');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// release, secret, variable

function releaseNotes(g: G, tip: string, prevTag: string | undefined): string {
  const prevId = prevTag ? g.rr.tags[prevTag]?.target : undefined;
  const merged = g.rr.prs.filter((x) => x.state === 'merged' && x.mergedSha && (!prevId || !isAncestor(g.rr, x.mergedSha, prevId)) && isAncestor(g.rr, x.mergedSha, tip));
  const lines = merged.map((x) => `* ${x.title} by @${x.author ?? '?'} in #${x.n}`);
  return `## What's Changed\n${lines.join('\n') || '* (no merged pull requests)'}${prevTag ? `\n\n**Full Changelog**: ${prevTag}...` : ''}`;
}

function releaseCmd(g: G, sub: string | undefined, rest: string[]): string {
  const p = parseArgs(rest, ['--title', '-t', '--notes', '-n', '--target', '--notes-file', '-F']);
  const tag = p.pos[0];
  switch (sub) {
    case 'create': {
      need(g, 'write', 'create a release');
      if (!tag) throw fail('error: tag name required (for example v1.0.0)');
      if (g.hub.releases.some((r) => r.tag === tag)) throw fail(`HTTP 422: Release.tag_name already exists (${tag})`);
      const target = opt(p, '--target') ?? defaultBranch(g.rr);
      const tip = g.rr.branches[target] ?? (g.rr.commits[target] ? target : undefined);
      let at = g.rr.tags[tag]?.target;
      if (!at) {
        if (!tip) throw fail(`error: target "${target}" does not exist on the remote`);
        g.rr.tags[tag] = { target: tip, annotated: null };
        pushReflog(g.rr, `refs/tags/${tag}`, tip, 'release');
        at = tip;
      }
      const prev = [...g.hub.releases].reverse()[0]?.tag;
      const notes = opt(p, '--notes', '-n') ?? (has(p, '--generate-notes') ? releaseNotes(g, at, prev) : '');
      const rel: Release = { tag, title: opt(p, '--title', '-t') ?? tag, notes, prerelease: has(p, '--prerelease', '-p'), draft: has(p, '--draft', '-d'), target, author: g.actor };
      g.hub.releases.push(rel);
      if (!rel.draft) {
        const ev: TriggerEvent = { name: 'release', branch: target, tag, sha: at, actor: g.actor, changed: [], type: 'published', release: { tag, title: rel.title, prerelease: rel.prerelease } };
        startWorkflows(g.c.s, g.rr, g.hub, ev);
      }
      syncHub(g.c.s);
      return `https://github.com/${g.hub.owner}/${g.hub.name}/releases/tag/${tag}`;
    }
    case 'list':
      return g.hub.releases.length ? [...g.hub.releases].reverse().map((r) => `${r.title}\t${r.draft ? 'Draft' : r.prerelease ? 'Pre-release' : 'Latest'}\t${r.tag}`).join('\n') : 'no releases found';
    case 'view': {
      const r = g.hub.releases.find((x) => x.tag === tag);
      if (!r) throw fail(`release not found: ${tag ?? ''}`);
      return `${r.title}\n${r.draft ? 'Draft' : r.prerelease ? 'Pre-release' : 'Release'} · ${r.tag} · by ${r.author}\n\n${r.notes}`;
    }
    case 'delete': {
      need(g, 'write', 'delete a release');
      const i = g.hub.releases.findIndex((x) => x.tag === tag);
      if (i === -1) throw fail(`release not found: ${tag ?? ''}`);
      g.hub.releases.splice(i, 1);
      return `✓ Deleted release ${tag ?? ''} (the tag stays: delete it with git push --delete)`;
    }
    default:
      throw fail('gh release: use create, list, view or delete');
  }
}

function secretCmd(g: G, sub: string | undefined, rest: string[], kind: 'secret' | 'variable'): string {
  const p = parseArgs(rest, ['--body', '-b', '--env', '-e']);
  const name = p.pos[0];
  const env = opt(p, '--env', '-e');
  if (sub === 'list') {
    const names = kind === 'secret' ? (env ? (g.hub.envs[env]?.secrets ?? []) : g.hub.secrets) : Object.keys(g.hub.vars);
    return names.length ? names.map((n) => `${n}\t${kind === 'variable' ? (g.hub.vars[n] ?? '') : 'Updated just now'}`).join('\n') : `no ${kind}s found`;
  }
  need(g, 'admin', `manage ${kind}s`);
  if (!name) throw fail(`error: ${kind} name required`);
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw fail(`error: ${kind} names may use letters, digits and _ only, and cannot start with a digit`);
  if (/^GITHUB_/i.test(name)) throw fail(`HTTP 422: ${kind} names cannot start with GITHUB_`);
  if (sub === 'set') {
    const body = opt(p, '--body', '-b');
    if (body === undefined) throw fail(`error: --body is required in the simulator (value of the ${kind})`);
    if (kind === 'variable') g.hub.vars[name] = body;
    else if (env) {
      const e = (g.hub.envs[env] ??= { reviewers: [], branches: [], secrets: [] });
      if (!e.secrets.includes(name)) e.secrets.push(name);
    } else if (!g.hub.secrets.includes(name)) g.hub.secrets.push(name);
    return `✓ Set ${kind === 'secret' ? 'Actions secret' : 'variable'} ${name} for ${env ? `environment ${env} of ` : ''}${g.hub.owner}/${g.hub.name}`;
  }
  if (sub === 'delete') {
    if (kind === 'variable') delete g.hub.vars[name];
    else if (env && g.hub.envs[env]) g.hub.envs[env].secrets = g.hub.envs[env].secrets.filter((x) => x !== name);
    else g.hub.secrets = g.hub.secrets.filter((x) => x !== name);
    return `✓ Deleted ${kind} ${name}`;
  }
  throw fail(`gh ${kind}: use set, list or delete`);
}

// ---------------------------------------------------------------------------------------------------------------
// gh sim: the parts of the GitHub web settings that the real `gh` has no command for

function simCmd(g: G, sub: string | undefined, rest: string[]): string {
  const p = parseArgs(rest, ['--approvals', '--checks', '--reviewer', '--branch', '--secret', '--ecosystem', '--file', '--env']);
  const a = p.pos;
  switch (sub) {
    case 'protect': {
      need(g, 'admin', 'change branch protection (Settings → Branches)');
      const pattern = a[0];
      if (!pattern) throw fail('usage: gh sim protect <branch> [--require-pr] [--approvals N] [--checks a,b] [--codeowners] [--dismiss-stale] [--strict] [--linear] [--enforce-admins] [--allow-force-push] [--allow-deletions] | --remove');
      if (has(p, '--remove')) {
        g.hub.rules = g.hub.rules.filter((r) => r.pattern !== pattern);
        return `✓ Removed branch protection from ${pattern}`;
      }
      const rule = g.hub.rules.find((r) => r.pattern === pattern) ?? emptyRule(pattern);
      if (!g.hub.rules.includes(rule)) g.hub.rules.push(rule);
      const n = opt(p, '--approvals');
      if (n !== undefined) {
        rule.approvals = Number(n);
        if (!Number.isInteger(rule.approvals) || rule.approvals < 0 || rule.approvals > 6) throw fail('error: --approvals must be a number from 0 to 6');
        if (rule.approvals > 0) rule.requirePr = true;
      }
      if (has(p, '--require-pr')) rule.requirePr = true;
      const checks = opt(p, '--checks');
      if (checks !== undefined) rule.checks = checks.split(',').map((x) => x.trim()).filter(Boolean);
      if (has(p, '--codeowners')) {
        rule.codeowners = true;
        rule.requirePr = true;
      }
      if (has(p, '--dismiss-stale')) rule.dismissStale = true;
      if (has(p, '--strict')) rule.strict = true;
      if (has(p, '--linear')) rule.linear = true;
      if (has(p, '--enforce-admins')) rule.enforceAdmins = true;
      if (has(p, '--allow-force-push')) rule.allowForce = true;
      if (has(p, '--allow-deletions')) rule.allowDelete = true;
      return `✓ Branch protection for ${pattern}: ${describeRule(rule)}`;
    }
    case 'env': {
      need(g, 'admin', 'create an environment');
      const name = a[0];
      if (!name) throw fail('usage: gh sim env <name> [--reviewer user]... [--branch pattern]... [--secret NAME]...');
      const e = (g.hub.envs[name] ??= { reviewers: [], branches: [], secrets: [] });
      for (const r of list(p, '--reviewer')) if (!e.reviewers.includes(r)) e.reviewers.push(r);
      for (const b of list(p, '--branch')) if (!e.branches.includes(b)) e.branches.push(b);
      for (const s of list(p, '--secret')) if (!e.secrets.includes(s)) e.secrets.push(s);
      return `✓ Environment ${name}: reviewers [${e.reviewers.join(', ')}], branches [${e.branches.join(', ') || 'any'}], secrets [${e.secrets.join(', ')}]`;
    }
    case 'team': {
      const [name, ...users] = a;
      if (!name) throw fail('usage: gh sim team <name> <user>...');
      g.hub.teams[name] = users;
      return `✓ Team ${g.hub.owner}/${name}: ${users.join(', ')}`;
    }
    case 'role': {
      need(g, 'admin', 'change collaborator permissions');
      const [user, role] = a;
      if (!user || !['read', 'write', 'admin'].includes(role ?? '')) throw fail('usage: gh sim role <user> <read|write|admin>');
      g.hub.roles[user] = role as Role;
      return `✓ ${user} now has ${role} access`;
    }
    case 'approve': {
      const r = g.hub.runs.find((x) => x.id === Number(a[0]));
      if (!r) throw fail(`could not find any workflow run with ID ${a[0] ?? ''}`);
      const waiting = r.jobs.filter((j) => j.conclusion === 'waiting' && j.environment);
      const envName = opt(p, '--env') ?? waiting[0]?.environment ?? undefined;
      if (!envName || !waiting.some((j) => j.environment === envName)) throw fail(`error: run ${r.id} is not waiting for a deployment review`);
      const reviewers = g.hub.envs[envName]?.reviewers ?? [];
      if (!reviewers.includes(g.actor)) throw fail(`HTTP 403: ${g.actor} is not a required reviewer of environment ${envName} (reviewers: ${reviewers.join(', ')})`);
      const created = githubRemote(g.c);
      if (!created) throw fail('error: no remote');
      approveRun(g.c.s, g.rr, g.hub, r, envName);
      return `✓ ${g.actor} approved the deployment to ${envName} (run ${r.id})`;
    }
    case 'dependabot':
      return dependabotPr(g, a, opt(p, '--ecosystem'), opt(p, '--file'));
    default:
      throw fail('gh sim: protect, env, team, role, approve or dependabot (simulator shortcuts for settings the real gh has no command for)');
  }
}

export function describeRule(r: { requirePr: boolean; approvals: number; checks: string[]; codeowners: boolean; dismissStale: boolean; strict: boolean; linear: boolean; enforceAdmins: boolean; allowForce: boolean; allowDelete: boolean }): string {
  const parts = [r.requirePr ? 'pull request required' : 'direct pushes allowed'];
  if (r.approvals) parts.push(`${r.approvals} approval${r.approvals > 1 ? 's' : ''}`);
  if (r.codeowners) parts.push('code owner review');
  if (r.dismissStale) parts.push('stale approvals dismissed');
  if (r.checks.length) parts.push(`checks: ${r.checks.join(', ')}`);
  if (r.strict) parts.push('branch must be up to date');
  if (r.linear) parts.push('linear history');
  if (r.enforceAdmins) parts.push('applies to admins');
  if (r.allowForce) parts.push('force pushes allowed');
  if (r.allowDelete) parts.push('deletions allowed');
  return parts.join(', ');
}

/** A Dependabot-style version bump: a branch, one edited manifest line, a labelled pull request by dependabot[bot]. */
function dependabotPr(g: G, a: string[], ecosystem?: string, file?: string): string {
  const [pkg, from, to] = a;
  if (!pkg || !from || !to) throw fail('usage: gh sim dependabot <package> <from> <to> [--ecosystem pip|npm|github-actions] [--file path]');
  const rr = g.rr;
  const baseName = defaultBranch(rr);
  const baseId = rr.branches[baseName] as string;
  const tree = { ...treeOf(rr, baseId) };
  const eco = ecosystem ?? (file?.endsWith('package.json') ? 'npm' : file?.includes('.github/workflows') ? 'github-actions' : 'pip');
  const path = file ?? (eco === 'npm' ? 'package.json' : eco === 'github-actions' ? '.github/workflows/ci.yml' : 'requirements.txt');
  const text = tree[path];
  if (text === undefined) throw fail(`error: ${path} does not exist on ${baseName}`);
  const re = new RegExp(`(${pkg.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?:==|@|": "\\^?|>=|~=))${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  if (!re.test(text)) throw fail(`error: ${path} does not pin ${pkg} at ${from}`);
  tree[path] = text.replace(re, `$1${to}`);
  const branch = `dependabot/${eco === 'github-actions' ? 'github_actions' : eco}/${pkg.replace(/\//g, '/')}-${to}`;
  const bot = 'dependabot[bot]';
  const msg = `Bump ${pkg} from ${from} to ${to}`;
  const c: Ctx = { s: g.c.s, r: rr };
  const commit = mkCommit(c, { parents: [baseId], tree: tree, message: msg, author: bot, email: 'support@github.com' });
  setBranch(rr, branch, commit.id, 'dependabot');
  const pr = fillPr({ n: nextNumber(rr), title: msg, base: baseName, head: branch, state: 'open' }, g.hub.me);
  pr.author = bot;
  pr.body = `Bumps ${pkg} from ${from} to ${to}.\n\n[//]: # (dependabot-start)\nDependabot will resolve conflicts with this PR as long as you don't alter it yourself.`;
  pr.labels = g.hub.labels.dependencies ? ['dependencies'] : [];
  g.rr.prs.push(pr);
  syncHub(g.c.s);
  return `✓ dependabot[bot] opened pull request #${pr.n}: ${msg}\n${prUrl(g.hub, pr.n)}`;
}

// ---------------------------------------------------------------------------------------------------------------

export const ghCommand: Handler = (c, args) => {
  const [group, sub, ...rest] = args;
  if (!group || group === 'help' || group === '--help') {
    return 'gh (simulator): pr, issue, label, workflow, run, release, secret, variable, sim\n  gh pr create|list|view|checks|review|merge|ready|close|reopen|comment|edit\n  gh issue create|list|view|close|reopen|comment|edit    gh label create|list|delete\n  gh workflow list|view|run    gh run list|view|rerun|cancel    gh release create|list|view|delete\n  gh secret|variable set|list|delete    gh sim protect|env|team|role|approve|dependabot  (simulator shortcuts)';
  }
  if (group === '--version') return 'gh version 2.65.0 (Data Atlas simulator)';
  try {
    const g = ctxOf(c);
    let out: string;
    switch (group) {
      case 'pr':
        out = prCmd(g, sub, rest);
        break;
      case 'issue':
        out = issueCmd(g, sub, rest);
        break;
      case 'label':
        out = labelCmd(g, sub, rest);
        break;
      case 'workflow':
        out = workflowCmd(g, sub, rest);
        break;
      case 'run':
        out = runCmd(g, sub, rest);
        break;
      case 'release':
        out = releaseCmd(g, sub, rest);
        break;
      case 'secret':
        out = secretCmd(g, sub, rest, 'secret');
        break;
      case 'variable':
        out = secretCmd(g, sub, rest, 'variable');
        break;
      case 'sim':
        out = simCmd(g, sub, rest);
        break;
      default:
        throw fail(`unknown command "${group}" for "gh". Try: gh --help`);
    }
    return out;
  } catch (e) {
    if (e instanceof HubError) throw new GitError(`error: ${e.message}`);
    throw e;
  }
};

/** `actionlint [file...]`: lint the workflow files of the working tree (or the given ones). */
export const actionlint: Handler = (c, args) => {
  const files = args.filter((a) => !a.startsWith('-'));
  const tree = c.r.worktree;
  const targets = files.length ? files : workflowFiles(tree).map(([p]) => p);
  if (!targets.length) return '';
  const out: string[] = [];
  let bad = false;
  for (const t of targets) {
    const text = tree[t];
    if (text === undefined) throw fail(`${t}: no such file`);
    const d = t.endsWith('dependabot.yml') ? validateDependabot(text) : validateWorkflow(text, { files: tree, path: t });
    if (d.some((x) => x.severity === 'error')) bad = true;
    out.push(formatDiagnostics(t, d));
  }
  const text = out.filter(Boolean).join('\n');
  if (bad) throw fail(text);
  return text;
};

export { parseCodeowners, findCodeowners, parseYaml, changedFiles, parseRev, rank };
