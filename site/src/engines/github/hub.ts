import { commitOf, currentBranch, emptyRepo, mergeBases, subject, treeOf, topoLog, type Ctx, type Files, type PullRequest, type Repo, type Session } from '../git/model';
import type { Hub, Role } from './types';

/** State helpers for the simulated GitHub side of a repository. */

export class HubError extends Error {}

export const WORKFLOW_DIR = '.github/workflows/';
export const isWorkflowPath = (p: string) => p.startsWith(WORKFLOW_DIR) && /\.ya?ml$/.test(p) && !p.slice(WORKFLOW_DIR.length).includes('/');

export function workflowFiles(tree: Files): Array<[string, string]> {
  return Object.entries(tree)
    .filter(([p]) => isWorkflowPath(p))
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

export function parseRemoteUrl(url: string | undefined): { owner: string; name: string } {
  const m = /github\.com[/:]([^/]+)\/([^/.]+?)(?:\.git)?\/?$/.exec(url ?? '');
  return m ? { owner: m[1] as string, name: m[2] as string } : { owner: 'acme', name: 'project' };
}

export const DEFAULT_LABELS: Record<string, { color: string; description: string }> = {
  bug: { color: 'd73a4a', description: "Something isn't working" },
  documentation: { color: '0075ca', description: 'Improvements or additions to documentation' },
  enhancement: { color: 'a2eeef', description: 'New feature or request' },
  'good first issue': { color: '7057ff', description: 'Good for newcomers' },
  question: { color: 'd876e3', description: 'Further information is requested' },
  dependencies: { color: '0366d6', description: 'Pull requests that update a dependency file' },
};

export function newHub(owner: string, name: string, me: string): Hub {
  return {
    owner,
    name,
    me,
    roles: { [me]: 'admin' },
    teams: {},
    labels: structuredClone(DEFAULT_LABELS),
    issues: [],
    rules: [],
    secrets: [],
    vars: {},
    envs: {},
    runs: [],
    releases: [],
    cache: {},
    seen: {},
    seenTags: {},
    seenPr: {},
    nextRun: 1,
  };
}

/** The remote this session treats as the GitHub repository (`origin` or the first one). */
export function githubRemote(c: Ctx): { name: string; rr: Repo } | null {
  const name = c.r.remotes.origin ? 'origin' : Object.keys(c.r.remotes)[0];
  if (!name) return null;
  const rr = c.s.remotes[name];
  return rr ? { name, rr } : null;
}

export function hubOf(s: Session, rr: Repo, url?: string): Hub {
  if (!rr.hub) {
    const { owner, name } = parseRemoteUrl(url ?? s.repo.remotes.origin?.url);
    rr.hub = newHub(owner, name, s.repo.config['user.name'] ?? 'You');
  }
  return rr.hub;
}

export const actorOf = (s: Session): string => s.actor ?? s.repo.config['user.name'] ?? 'You';

export function roleOf(hub: Hub, user: string): Role {
  return hub.roles[user] ?? (user === hub.me ? 'admin' : 'write');
}

export const rank = (r: Role): number => (r === 'admin' ? 3 : r === 'write' ? 2 : 1);

export const defaultBranch = (rr: Repo): string => (rr.branches.main ? 'main' : rr.branches.master ? 'master' : (currentBranch(rr) ?? Object.keys(rr.branches)[0] ?? 'main'));

export function nextNumber(rr: Repo): number {
  const nums = [...rr.prs.map((p) => p.n), ...(rr.hub?.issues.map((i) => i.n) ?? [])];
  return (nums.length ? Math.max(...nums) : 0) + 1;
}

export interface FullPr extends PullRequest {
  author: string;
  body: string;
  draft: boolean;
  labels: string[];
  assignees: string[];
  reviewers: string[];
  reviews: NonNullable<PullRequest['reviews']>;
  comments: NonNullable<PullRequest['comments']>;
  auto: 'merge' | 'squash' | 'rebase' | null;
}

/** Fill the optional fields of a pull request created by the plain git layer. */
export function fillPr(pr: PullRequest, me = 'You'): FullPr {
  pr.author ??= me;
  pr.body ??= '';
  pr.draft ??= false;
  pr.labels ??= [];
  pr.assignees ??= [];
  pr.reviewers ??= [];
  pr.reviews ??= [];
  pr.comments ??= [];
  pr.auto ??= null;
  return pr as FullPr;
}

export function findPr(rr: Repo, n: number | string | undefined, me = 'You'): FullPr {
  const num = Number(n);
  const pr = rr.prs.find((p) => p.n === num);
  if (!pr) throw new HubError(`no pull request found for "${n ?? ''}"`);
  return fillPr(pr, me);
}

export const prUrl = (hub: Hub, n: number, kind: 'pull' | 'issues' = 'pull') => `https://github.com/${hub.owner}/${hub.name}/${kind}/${n}`;

/** Files that differ between the merge base of (base, head) and head: what the pull request changes. */
export function changedFiles(rr: Repo, baseId: string, headId: string): string[] {
  const mb = mergeBases(rr, baseId, headId)[0] ?? null;
  const a = treeOf(rr, mb);
  const b = treeOf(rr, headId);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]).sort();
}

export function changedBetween(rr: Repo, prev: string | undefined, next: string, fallbackBase?: string): string[] {
  const from = prev && rr.commits[prev] ? prev : fallbackBase && rr.commits[fallbackBase] ? (mergeBases(rr, fallbackBase, next)[0] ?? null) : null;
  const a = treeOf(rr, from);
  const b = treeOf(rr, next);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]).sort();
}

export function commitsOnly(rr: Repo, baseId: string, headId: string): string[] {
  const exclude = new Set<string>();
  const stack = [baseId];
  while (stack.length) {
    const id = stack.pop() as string;
    if (exclude.has(id) || !rr.commits[id]) continue;
    exclude.add(id);
    stack.push(...commitOf(rr, id).parents);
  }
  return topoLog(rr, [headId], exclude).reverse();
}

export const subjectOf = (rr: Repo, id: string) => subject(commitOf(rr, id));

export function ensureRemoteRepo(s: Session, name: string): Repo {
  const rr = s.remotes[name] ?? emptyRepo();
  s.remotes[name] = rr;
  return rr;
}

/** Collapse the check results of a commit: the newest run of each check name wins. */
export interface CheckRow {
  name: string;
  state: 'success' | 'failure' | 'pending' | 'skipped' | 'cancelled';
  runId: number;
}

export function checkRows(hub: Hub, sha: string): CheckRow[] {
  const byName = new Map<string, CheckRow>();
  for (const run of hub.runs) {
    if (run.sha !== sha) continue;
    for (const j of run.jobs) {
      const state: CheckRow['state'] = j.conclusion === 'waiting' ? 'pending' : j.conclusion;
      byName.set(j.name, { name: j.name, state, runId: run.id });
    }
  }
  return [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}
