import { grade as gradeGit, type CheckItem, type GitCheck, type GitVerdict } from '../git/check';
import { commitOf, subject, treeOf, tryParseRev, type Repo, type Session } from '../git/model';
import { findCodeowners, ownersOf, parseCodeowners } from './codeowners';
import { checkRows, defaultBranch, fillPr, type FullPr } from './hub';
import { mergeStatus, ruleFor } from './protect';
import type { Hub, Run } from './types';
import { validateWorkflow } from './validate';

/**
 * Grading of GitHub problems (`github_checks`): the learner's result is the state of the simulated GitHub
 * (pull requests, issues, rules, runs, releases) plus the repositories. Types that are not GitHub types are Git
 * checks and go to the Git grader, so one list can mix both (`remote_log`, `file`, `tag`, ...).
 * Pull requests and issues are found by `title` (exact) or `number`; never by commit id.
 */

export const GITHUB_CHECK_TYPES = [
  'pr_state', 'pr_merge_method', 'pr_label', 'pr_review', 'pr_reviewer_requested', 'pr_checks', 'pr_mergeable', 'pr_auto_merge', 'pr_count',
  'issue_state', 'issue_label', 'issue_closed_by', 'label_exists',
  'protection', 'no_protection', 'codeowners_owner', 'env_protected', 'secret_exists',
  'workflow_valid', 'workflow_diag', 'run', 'run_job', 'run_log', 'release', 'remote_file', 'actions_cache',
] as const;

const str = (c: GitCheck, k: string): string => String(c[k] ?? '');
const strs = (c: GitCheck, k: string): string[] => (Array.isArray(c[k]) ? (c[k] as unknown[]).map(String) : []);
const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

function remoteOf(s: Session): { rr: Repo; hub: Hub | undefined } | null {
  const rr = s.remotes.origin ?? Object.values(s.remotes)[0];
  return rr ? { rr, hub: rr.hub } : null;
}

function findPr(rr: Repo, c: GitCheck, me: string): FullPr | null {
  const hit = c.number !== undefined ? rr.prs.find((p) => p.n === Number(c.number)) : rr.prs.filter((p) => p.title === c.title).at(-1);
  return hit ? fillPr(hit, me) : null;
}

const prName = (c: GitCheck) => (c.title !== undefined ? `"${str(c, 'title')}"` : `#${str(c, 'number')}`);

function latestRun(hub: Hub, c: GitCheck): Run | null {
  const wf = str(c, 'workflow');
  const runs = hub.runs.filter((r) => (r.path.endsWith(wf) || r.workflow === wf) && (c.branch === undefined || r.branch === c.branch) && (c.event === undefined || r.event === c.event));
  return runs.at(-1) ?? null;
}

function evaluate(s: Session, c: GitCheck): { ok: boolean; label: string } | null {
  const t = c.type;
  if (!(GITHUB_CHECK_TYPES as readonly string[]).includes(t)) return null;
  const rem = remoteOf(s);
  const rr = rem?.rr;
  const hub = rem?.hub;
  const none = (label: string) => ({ ok: false, label });
  if (!rr) return none('אין שרת מרוחק');
  const me = hub?.me ?? 'You';
  switch (t) {
    case 'pr_count': {
      const n = rr.prs.filter((p) => c.state === undefined || p.state === c.state).length;
      return { ok: n === Number(c.n), label: `מספר ה-pull requests${c.state ? ` (${str(c, 'state')})` : ''}` };
    }
    case 'pr_state': {
      const pr = findPr(rr, c, me);
      const want = str(c, 'state');
      const state = pr ? (pr.state === 'open' && pr.draft ? 'draft' : pr.state) : null;
      return { ok: state === want, label: `מצב ה-pull request ${prName(c)}` };
    }
    case 'pr_merge_method': {
      const pr = findPr(rr, c, me);
      const got = pr?.state === 'merged' ? (pr.method ?? null) : null;
      return { ok: got === str(c, 'method'), label: `שיטת המיזוג של ${prName(c)}` };
    }
    case 'pr_label': {
      const pr = findPr(rr, c, me);
      const present = c.present !== false;
      return { ok: Boolean(pr) && pr!.labels.includes(str(c, 'label')) === present, label: `תווית ב-${prName(c)}` };
    }
    case 'pr_review': {
      const pr = findPr(rr, c, me);
      const ok = Boolean(pr?.reviews.some((r) => r.user === str(c, 'user') && r.state === str(c, 'state')));
      return { ok, label: `ביקורת על ${prName(c)}` };
    }
    case 'pr_reviewer_requested': {
      const pr = findPr(rr, c, me);
      return { ok: Boolean(pr?.reviewers.includes(str(c, 'user'))), label: `בקשת ביקורת ל-${str(c, 'user')}` };
    }
    case 'pr_checks': {
      const pr = findPr(rr, c, me);
      const head = pr ? rr.branches[pr.head] : undefined;
      const row = head && hub ? checkRows(hub, head).find((x) => x.name === str(c, 'check')) : undefined;
      const state = row ? row.state : 'missing';
      return { ok: state === str(c, 'status'), label: `הבדיקה ${str(c, 'check')} ב-${prName(c)}` };
    }
    case 'pr_mergeable': {
      const pr = findPr(rr, c, me);
      if (!pr || !hub) return none(`מצב המיזוג של ${prName(c)}`);
      const st = mergeStatus(s, rr, hub, pr, { actor: me });
      return { ok: st.ok === (c.mergeable !== false), label: `האם אפשר למזג את ${prName(c)}` };
    }
    case 'pr_auto_merge': {
      const pr = findPr(rr, c, me);
      return { ok: Boolean(pr) && Boolean(pr!.auto) === (c.enabled !== false), label: `מיזוג אוטומטי ב-${prName(c)}` };
    }
    case 'issue_state':
    case 'issue_label':
    case 'issue_closed_by': {
      const i = hub?.issues.filter((x) => (c.number !== undefined ? x.n === Number(c.number) : x.title === c.title)).at(-1);
      const name = c.title !== undefined ? `"${str(c, 'title')}"` : `#${str(c, 'number')}`;
      if (!i) return none(`ה-issue ${name}`);
      if (t === 'issue_state') return { ok: i.state === str(c, 'state'), label: `מצב ה-issue ${name}` };
      if (t === 'issue_label') return { ok: i.labels.includes(str(c, 'label')) === (c.present !== false), label: `תווית ב-issue ${name}` };
      const closer = rr.prs.find((p) => p.n === i.closedBy);
      return { ok: Boolean(closer) && (c.pr_title === undefined || closer!.title === c.pr_title), label: `ה-issue ${name} נסגר על ידי pull request` };
    }
    case 'label_exists': {
      const l = hub?.labels[str(c, 'name')];
      return { ok: Boolean(l) && (c.color === undefined || l!.color === str(c, 'color').replace('#', '')), label: `התווית ${str(c, 'name')}` };
    }
    case 'protection': {
      const r = hub ? hub.rules.find((x) => x.pattern === str(c, 'branch')) : undefined;
      if (!r) return none(`הגנה על ${str(c, 'branch')}`);
      let ok = true;
      for (const k of ['requirePr', 'approvals', 'codeowners', 'dismissStale', 'strict', 'enforceAdmins', 'linear', 'allowForce', 'allowDelete'] as const) if (c[k] !== undefined) ok &&= r[k] === c[k];
      if (c.checks !== undefined) ok &&= same(r.checks, strs(c, 'checks'));
      return { ok, label: `כללי ההגנה על ${str(c, 'branch')}` };
    }
    case 'no_protection':
      return { ok: !hub || !ruleFor(hub, str(c, 'branch')), label: `אין הגנה על ${str(c, 'branch')}` };
    case 'codeowners_owner': {
      const br = str(c, 'branch') || defaultBranch(rr);
      const tip = rr.branches[br];
      const co = tip ? findCodeowners(treeOf(rr, tip)) : null;
      const owners = co ? ownersOf(parseCodeowners(co.text).rules, str(c, 'path')) : [];
      return { ok: owners.includes(str(c, 'owner').replace(/^@/, '')), label: `הבעלים של ${str(c, 'path')} ב-CODEOWNERS` };
    }
    case 'env_protected': {
      const e = hub?.envs[str(c, 'name')];
      if (!e) return none(`הסביבה ${str(c, 'name')}`);
      let ok = true;
      if (c.reviewers !== undefined) ok &&= same(e.reviewers, strs(c, 'reviewers'));
      if (c.branches !== undefined) ok &&= same(e.branches, strs(c, 'branches'));
      if (c.secrets !== undefined) ok &&= same(e.secrets, strs(c, 'secrets'));
      return { ok, label: `הגדרות הסביבה ${str(c, 'name')}` };
    }
    case 'secret_exists': {
      const inEnv = c.env !== undefined ? hub?.envs[str(c, 'env')]?.secrets.includes(str(c, 'name')) : hub?.secrets.includes(str(c, 'name'));
      return { ok: Boolean(inEnv) === (c.present !== false), label: `הסוד ${str(c, 'name')}${c.env ? ` בסביבה ${str(c, 'env')}` : ''}` };
    }
    case 'workflow_valid':
    case 'workflow_diag': {
      const at = str(c, 'at') || 'worktree';
      const path = str(c, 'path');
      const files = at === 'worktree' ? s.repo.worktree : (() => {
        const rep = at.startsWith('remote:') ? rr : s.repo;
        const id = tryParseRev(rep, at.replace(/^remote:/, '')) ?? (at.startsWith('remote:') ? rr.branches[at.slice(7)] : undefined);
        return id ? treeOf(rep, id) : {};
      })();
      const text = files[path];
      if (text === undefined) return none(`הקובץ ${path}`);
      const d = validateWorkflow(text, { files, path });
      if (t === 'workflow_valid') return { ok: !d.some((x) => x.severity === 'error') && (c.strict !== true || !d.length), label: `קובץ ה-workflow ${path} תקין` };
      const has = d.some((x) => x.rule === str(c, 'rule'));
      return { ok: has === (c.present !== false), label: `ממצא ${str(c, 'rule')} ב-${path}` };
    }
    case 'run': {
      if (!hub) return none('ריצה');
      const runs = hub.runs.filter((r) => (r.path.endsWith(str(c, 'workflow')) || r.workflow === str(c, 'workflow')) && (c.branch === undefined || r.branch === c.branch) && (c.event === undefined || r.event === c.event));
      if (c.count !== undefined) return { ok: runs.length === Number(c.count), label: `מספר ריצות של ${str(c, 'workflow')}` };
      const r = runs.at(-1);
      return { ok: Boolean(r) && (c.conclusion === undefined || r!.conclusion === c.conclusion), label: `ריצה של ${str(c, 'workflow')}` };
    }
    case 'run_job': {
      const r = hub ? latestRun(hub, c) : null;
      const j = r?.jobs.find((x) => x.name === str(c, 'job') || x.id === str(c, 'job'));
      return { ok: Boolean(j) && j!.conclusion === str(c, 'conclusion'), label: `המשימה ${str(c, 'job')} בריצה של ${str(c, 'workflow')}` };
    }
    case 'run_log': {
      const r = hub ? latestRun(hub, c) : null;
      const found = Boolean(r?.jobs.some((j) => j.steps.some((st) => st.log.some((l) => l.includes(str(c, 'text'))))));
      return { ok: found === (c.present !== false), label: `פלט הריצה של ${str(c, 'workflow')}` };
    }
    case 'actions_cache':
      return { ok: Object.keys(hub?.cache ?? {}).some((k) => k.startsWith(str(c, 'prefix'))) === (c.present !== false), label: 'מטמון (cache) שנשמר' };
    case 'release': {
      const r = hub?.releases.find((x) => x.tag === str(c, 'tag'));
      if (c.exists === false) return { ok: !r, label: `אין release ל-${str(c, 'tag')}` };
      let ok = Boolean(r);
      if (r && c.prerelease !== undefined) ok &&= r.prerelease === c.prerelease;
      if (r && c.title !== undefined) ok &&= r.title === c.title;
      if (r && c.notes_contains !== undefined) ok &&= r.notes.includes(str(c, 'notes_contains'));
      if (r && c.points_to !== undefined) {
        const tag = rr.tags[r.tag];
        ok &&= Boolean(tag) && subject(commitOf(rr, tag!.target)) === str(c, 'points_to');
      }
      return { ok, label: `ה-release ${str(c, 'tag')}` };
    }
    case 'remote_file': {
      const br = str(c, 'branch') || defaultBranch(rr);
      const tip = rr.branches[br];
      const v = tip ? treeOf(rr, tip)[str(c, 'path')] : undefined;
      if (c.exists === false) return { ok: v === undefined, label: `הקובץ ${str(c, 'path')} ב-${br} בשרת` };
      if (v === undefined) return none(`הקובץ ${str(c, 'path')} ב-${br} בשרת`);
      let ok = true;
      for (const x of strs(c, 'contains')) ok &&= v.includes(x);
      for (const x of strs(c, 'not_contains')) ok &&= !v.includes(x);
      return { ok, label: `תוכן ${str(c, 'path')} ב-${br} בשרת` };
    }
    default:
      return null;
  }
}

/** Grade a GitHub problem (see the check types above). */
export function gradeGithub(s: Session, checks: GitCheck[]): GitVerdict {
  const items: CheckItem[] = checks.map((c) => {
    let res: { ok: boolean; label: string } | null;
    try {
      res = evaluate(s, c);
    } catch {
      res = { ok: false, label: String(c.type) };
    }
    if (res) return { ok: res.ok, label_he: res.label, hint_he: res.ok ? null : typeof c.hint_he === 'string' ? c.hint_he : null };
    const v = gradeGit(s, [c]);
    return v.items[0] as CheckItem;
  });
  return { passed: items.every((i) => i.ok), items };
}

