import { commitOf, type Repo, type Session } from '../git/model';
import { startWorkflows, type TriggerEvent } from './actions';
import { changedBetween, changedFiles, defaultBranch, fillPr, hubOf, roleOf, workflowFiles } from './hub';
import { mergeStatus, ownersToRequest, performMerge, ruleFor } from './protect';
import { treeOf } from '../git/model';

/**
 * After every command the hub catches up with the repository, the way GitHub reacts to what lands on the server:
 * a moved branch or a new tag starts `push` workflows, a pull request whose head moved starts `pull_request` runs and
 * dismisses stale approvals, and auto-merge merges a pull request as soon as its gate is open.
 */

function hasWorkflows(rr: Repo): boolean {
  return Object.values(rr.branches).some((id) => workflowFiles(treeOf(rr, id)).length > 0);
}

function syncOne(s: Session, name: string, rr: Repo): boolean {
  const hub = hubOf(s, rr, s.repo.remotes[name]?.url);
  let changed = false;
  const def = rr.branches[defaultBranch(rr)];
  for (const [branch, tip] of Object.entries(rr.branches)) {
    if (hub.seen[branch] === tip) continue;
    const prev = hub.seen[branch];
    hub.seen[branch] = tip;
    changed = true;
    const ev: TriggerEvent = { name: 'push', branch, sha: tip, actor: commitOf(rr, tip).author, changed: changedBetween(rr, prev, tip, def) };
    startWorkflows(s, rr, hub, ev);
  }
  for (const b of Object.keys(hub.seen)) if (!rr.branches[b]) delete hub.seen[b];
  for (const [tag, v] of Object.entries(rr.tags)) {
    if (hub.seenTags[tag] === v.target) continue;
    hub.seenTags[tag] = v.target;
    changed = true;
    startWorkflows(s, rr, hub, { name: 'push', branch: '', tag, sha: v.target, actor: commitOf(rr, v.target).author, changed: [] });
  }
  for (const t of Object.keys(hub.seenTags)) if (!rr.tags[t]) delete hub.seenTags[t];
  for (const pr0 of rr.prs) {
    if (pr0.state !== 'open') continue;
    const pr = fillPr(pr0, hub.me);
    const head = rr.branches[pr.head];
    const base = rr.branches[pr.base];
    if (!head || !base || hub.seenPr[pr.n] === head) continue;
    const first = hub.seenPr[pr.n] === undefined;
    hub.seenPr[pr.n] = head;
    changed = true;
    const rule = ruleFor(hub, pr.base);
    if (!first && rule?.dismissStale) for (const r of pr.reviews) if (r.state === 'APPROVED' && r.sha !== head) r.state = 'DISMISSED';
    if (first) {
      for (const o of ownersToRequest(rr, pr)) if (!pr.reviewers.includes(o)) pr.reviewers.push(o);
    }
    const ev: TriggerEvent = {
      name: 'pull_request',
      branch: pr.head,
      base: pr.base,
      sha: head,
      actor: pr.author,
      changed: changedFiles(rr, base, head),
      type: first ? 'opened' : 'synchronize',
      pr: { n: pr.n, title: pr.title, body: pr.body, draft: pr.draft },
      noSecrets: pr.author.endsWith('[bot]'),
    };
    startWorkflows(s, rr, hub, ev);
  }
  // auto-merge
  for (const pr0 of rr.prs) {
    if (pr0.state !== 'open' || !pr0.auto) continue;
    const pr = fillPr(pr0, hub.me);
    const st = mergeStatus(s, rr, hub, pr, { method: pr.auto ?? 'merge', actor: pr.author });
    if (st.ok && roleOf(hub, pr.author) !== 'read') {
      performMerge(s, rr, hub, pr, pr.auto ?? 'merge', pr.author);
      changed = true;
    }
  }
  return changed;
}

export function syncHub(s: Session): void {
  for (let round = 0; round < 4; round++) {
    let changed = false;
    for (const [name, rr] of Object.entries(s.remotes)) {
      if (!rr.hub && !hasWorkflows(rr)) continue;
      if (syncOne(s, name, rr)) changed = true;
    }
    if (!changed) return;
  }
}
