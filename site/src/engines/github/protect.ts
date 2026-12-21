import { commitOf, isAncestor, mergeBases, mkCommit, pushReflog, setBranch, treeOf, type Ctx, type Repo, type Session } from '../git/model';
import { mergeTrees } from '../git/merge';
import { findCodeowners, ownersOf, parseCodeowners } from './codeowners';
import { globMatch } from './glob';
import { changedFiles, checkRows, commitsOnly, defaultBranch, fillPr, rank, roleOf, type FullPr } from './hub';
import type { Hub, ProtectionRule } from './types';

/** Branch protection, the merge gate of a pull request, and the three ways of merging. */

export const emptyRule = (pattern: string): ProtectionRule => ({
  pattern,
  requirePr: false,
  approvals: 0,
  codeowners: false,
  dismissStale: false,
  checks: [],
  strict: false,
  enforceAdmins: false,
  linear: false,
  allowForce: false,
  allowDelete: false,
});

/** The rule that applies to a branch: an exact name wins over a glob. */
export function ruleFor(hub: Hub, branch: string): ProtectionRule | null {
  return hub.rules.find((r) => r.pattern === branch) ?? hub.rules.find((r) => r.pattern.includes('*') && globMatch(r.pattern, branch)) ?? null;
}

/** Why a direct push to `branch` must be refused, or null. */
export function pushBlock(hub: Hub | undefined, branch: string, o: { deleting: boolean; force: boolean; actor: string }): string | null {
  const rule = hub ? ruleFor(hub, branch) : null;
  if (!rule || !hub) return null;
  const admin = roleOf(hub, o.actor) === 'admin' && !rule.enforceAdmins;
  if (o.deleting && !rule.allowDelete) return `remote: error: GH006: Protected branch update failed for refs/heads/${branch}.\nremote: error: Cannot delete this protected branch.`;
  if (o.force && !rule.allowForce && !admin) return `remote: error: GH006: Protected branch update failed for refs/heads/${branch}.\nremote: error: Cannot force-push to this protected branch.`;
  if (rule.requirePr && !admin) {
    const need: string[] = ['Changes must be made through a pull request.'];
    if (rule.approvals) need.push(`At least ${rule.approvals} approving review${rule.approvals > 1 ? 's are' : ' is'} required by reviewers with write access.`);
    if (rule.checks.length) need.push(`Required status check${rule.checks.length > 1 ? 's' : ''} ${rule.checks.map((c) => `"${c}"`).join(', ')} ${rule.checks.length > 1 ? 'are' : 'is'} expected.`);
    return `remote: error: GH006: Protected branch update failed for refs/heads/${branch}.\n${need.map((n) => `remote: error: ${n}`).join('\n')}`;
  }
  if (rule.checks.length && !admin) return `remote: error: GH006: Protected branch update failed for refs/heads/${branch}.\nremote: error: Required status check${rule.checks.length > 1 ? 's' : ''} ${rule.checks.map((c) => `"${c}"`).join(', ')} ${rule.checks.length > 1 ? 'are' : 'is'} expected.`;
  return null;
}

export interface ApprovalState {
  approvedBy: string[];
  changesBy: string[];
}

export function reviewState(hub: Hub, pr: FullPr): ApprovalState {
  const latest = new Map<string, 'APPROVED' | 'CHANGES_REQUESTED'>();
  for (const r of pr.reviews) {
    if (r.state === 'COMMENTED') continue;
    if (r.state === 'DISMISSED') latest.delete(r.user);
    else latest.set(r.user, r.state);
  }
  const approvedBy: string[] = [];
  const changesBy: string[] = [];
  for (const [u, st] of latest) {
    if (st === 'CHANGES_REQUESTED') changesBy.push(u);
    else if (u !== pr.author && rank(roleOf(hub, u)) >= rank('write')) approvedBy.push(u);
  }
  return { approvedBy, changesBy };
}

/** Code owners that still have to approve: one entry per owner set that nobody from it approved. */
export function missingOwners(rr: Repo, hub: Hub, pr: FullPr): Array<{ owners: string[]; files: string[] }> {
  const base = rr.branches[pr.base];
  const head = rr.branches[pr.head];
  if (!base || !head) return [];
  const co = findCodeowners(treeOf(rr, base));
  if (!co) return [];
  const rules = parseCodeowners(co.text).rules;
  const { approvedBy } = reviewState(hub, pr);
  const groups = new Map<string, { owners: string[]; files: string[] }>();
  for (const f of changedFiles(rr, base, head)) {
    const owners = ownersOf(rules, f);
    if (!owners.length) continue;
    const key = owners.join(',');
    const g = groups.get(key) ?? { owners, files: [] };
    g.files.push(f);
    groups.set(key, g);
  }
  return [...groups.values()].filter((g) => !g.owners.some((o) => (o.includes('/') ? (hub.teams[o.split('/')[1] as string] ?? hub.teams[o] ?? []).some((m) => approvedBy.includes(m)) : approvedBy.includes(o))));
}

/** Everyone CODEOWNERS wants to hear from, as the reviewers to request (teams stay `org/team`). */
export function ownersToRequest(rr: Repo, pr: FullPr): string[] {
  const base = rr.branches[pr.base];
  const head = rr.branches[pr.head];
  if (!base || !head) return [];
  const co = findCodeowners(treeOf(rr, base));
  if (!co) return [];
  const rules = parseCodeowners(co.text).rules;
  const out = new Set<string>();
  for (const f of changedFiles(rr, base, head)) for (const o of ownersOf(rules, f)) if (o !== pr.author) out.add(o);
  return [...out];
}

export interface MergeStatus {
  ok: boolean;
  blockers: string[];
  /** true when the pull request can only be merged by an admin bypassing the rules */
  adminBypass: boolean;
  conflicts: boolean;
  behind: boolean;
  approvals: number;
  needApprovals: number;
  checks: ReturnType<typeof checkRows>;
}

export function mergeStatus(_s: Session, rr: Repo, hub: Hub, pr0: FullPr, o: { method?: 'merge' | 'squash' | 'rebase'; actor?: string } = {}): MergeStatus {
  const pr = fillPr(pr0);
  const blockers: string[] = [];
  const baseId = rr.branches[pr.base];
  const headId = rr.branches[pr.head];
  const rule = ruleFor(hub, pr.base);
  const checks = headId ? checkRows(hub, headId) : [];
  let conflicts = false;
  let behind = false;
  if (!baseId || !headId) blockers.push('The base or the head branch no longer exists');
  else {
    if (!isAncestor(rr, baseId, headId)) {
      behind = true;
      const mb = mergeBases(rr, baseId, headId)[0];
      if (!mb) conflicts = true;
      else if (Object.keys(mergeTrees(treeOf(rr, mb), treeOf(rr, baseId), treeOf(rr, headId), { ours: pr.base, theirs: pr.head }).conflicts).length) conflicts = true;
    }
  }
  if (pr.state !== 'open') blockers.push(`The pull request is ${pr.state}`);
  if (pr.draft) blockers.push('This pull request is still a draft: mark it ready for review');
  if (conflicts) blockers.push('This branch has conflicts that must be resolved');
  const { approvedBy, changesBy } = reviewState(hub, pr);
  let needApprovals = 0;
  if (rule) {
    needApprovals = rule.requirePr ? rule.approvals : 0;
    if (rule.requirePr && approvedBy.length < rule.approvals) blockers.push(`At least ${rule.approvals} approving review${rule.approvals > 1 ? 's are' : ' is'} required by reviewers with write access (${approvedBy.length} so far)`);
    if (changesBy.length) blockers.push(`Changes requested by ${changesBy.join(', ')}`);
    if (rule.codeowners) {
      for (const g of missingOwners(rr, hub, pr)) blockers.push(`Review required from code owners: ${g.owners.map((x) => `@${x}`).join(' or ')} (for ${g.files.slice(0, 2).join(', ')}${g.files.length > 2 ? ', ...' : ''})`);
    }
    for (const name of rule.checks) {
      const row = checks.find((c) => c.name === name);
      if (!row) blockers.push(`Required status check "${name}" is expected`);
      else if (row.state === 'failure' || row.state === 'cancelled') blockers.push(`Required status check "${name}" is failing`);
      else if (row.state === 'pending') blockers.push(`Required status check "${name}" is waiting for approval or still running`);
    }
    if (rule.strict && behind) blockers.push('This branch is out-of-date with the base branch: update it (merge or rebase the base into it) before merging');
    if (rule.linear && o.method === 'merge') blockers.push('Merge commits are not allowed here: the branch requires a linear history (use squash or rebase)');
  } else if (changesBy.length) {
    // without a rule a "changes requested" review is advisory
  }
  const admin = Boolean(rule) && roleOf(hub, o.actor ?? hub.me) === 'admin' && !(rule as ProtectionRule).enforceAdmins;
  const hard = blockers.filter((b) => /draft|conflicts|is (merged|closed)|no longer exists/.test(b));
  return { ok: blockers.length === 0, blockers, adminBypass: blockers.length > 0 && admin && hard.length === 0, conflicts, behind, approvals: approvedBy.length, needApprovals, checks };
}

export function safeBranchName(b: string): string {
  return b.replace(/^refs\/heads\//, '');
}

/** Merge a pull request on the remote repository. Returns the new tip of the base branch. */
export function performMerge(s: Session, rr: Repo, hub: Hub, pr0: FullPr, method: 'merge' | 'squash' | 'rebase', actor: string): string {
  const pr = fillPr(pr0);
  const baseId = rr.branches[pr.base] as string;
  const headId = rr.branches[pr.head] as string;
  const c: Ctx = { s, r: rr };
  const email = `${actor.toLowerCase().replace(/\s+/g, '.')}@users.noreply.github.com`;
  let tip: string;
  const mb = mergeBases(rr, baseId, headId)[0] ?? null;
  const baseTree = treeOf(rr, baseId);
  const headTree = treeOf(rr, headId);
  const merged = isAncestor(rr, baseId, headId) ? { tree: headTree, conflicts: {} as Record<string, string> } : mergeTrees(treeOf(rr, mb), baseTree, headTree, { ours: pr.base, theirs: pr.head });
  if (Object.keys(merged.conflicts).length) throw new Error('conflicts');
  if (method === 'merge') {
    tip = mkCommit(c, { parents: [baseId, headId], tree: merged.tree, message: `Merge pull request #${pr.n} from ${hub.owner}/${pr.head}\n\n${pr.title}`, author: actor, email }).id;
  } else if (method === 'squash') {
    const who = pr.author;
    tip = mkCommit(c, { parents: [baseId], tree: merged.tree, message: `${pr.title} (#${pr.n})`, author: who, email: `${who.toLowerCase().replace(/\s+/g, '.')}@users.noreply.github.com` }).id;
  } else {
    // rebase: replay the pull request's commits, oldest first, on top of the base
    let cur = baseId;
    for (const id of commitsOnly(rr, baseId, headId)) {
      const cm = commitOf(rr, id);
      const parentTree = treeOf(rr, cm.parents[0] ?? null);
      const m = mergeTrees(parentTree, treeOf(rr, cur), cm.tree, { ours: pr.base, theirs: cm.message.split('\n')[0] ?? '' });
      if (Object.keys(m.conflicts).length) throw new Error('conflicts');
      cur = mkCommit(c, { parents: [cur], tree: m.tree, message: cm.message, author: cm.author, email: cm.email }).id;
    }
    tip = cur;
  }
  setBranch(rr, pr.base, tip, `merge pull request #${pr.n}`);
  if ('branch' in rr.head && rr.head.branch === pr.base) {
    rr.index = { ...treeOf(rr, tip) };
    rr.worktree = { ...rr.index };
    pushReflog(rr, 'HEAD', tip, `merge pull request #${pr.n}`);
  }
  pr.state = 'merged';
  pr.method = method;
  pr.mergedSha = tip;
  pr.mergedBy = actor;
  // close the issues the description promises to close
  if (pr.base === defaultBranch(rr)) {
    for (const m of `${pr.title}\n${pr.body}`.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi)) {
      const issue = hub.issues.find((i) => i.n === Number(m[1]));
      if (issue && issue.state === 'open') {
        issue.state = 'closed';
        issue.closedBy = pr.n;
      }
    }
  }
  return tip;
}
