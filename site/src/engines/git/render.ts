import { unifiedHunks } from './diff';
import { renderGraph } from './graph';
import { ahead } from './ops';
import {
  blobId,
  commitOf,
  computeStatus,
  currentBranch,
  headId,
  short,
  subject,
  topoLog,
  treeOf,
  type Commit,
  type Files,
  type Repo,
} from './model';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtDate(time: number): string {
  const d = new Date(time * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} ${d.getUTCFullYear()} +0000`;
}

// ---------------------------------------------------------------------------------------------------------------
// refs shown next to commits

export function decorationMap(r: Repo): Map<string, string[]> {
  const m = new Map<string, string[]>();
  const add = (id: string, label: string) => {
    const l = m.get(id) ?? [];
    l.push(label);
    m.set(id, l);
  };
  const cur = currentBranch(r);
  const head = headId(r);
  if (head) {
    if (cur) add(head, `HEAD -> ${cur}`);
    else add(head, 'HEAD');
  }
  for (const [n, t] of Object.entries(r.tags).sort()) add(t.target, `tag: ${n}`);
  for (const [n, id] of Object.entries(r.remoteRefs).sort()) add(id, n);
  for (const [n, id] of Object.entries(r.branches).sort()) if (n !== cur) add(id, n);
  return m;
}

export const decor = (m: Map<string, string[]>, id: string): string => {
  const l = m.get(id);
  return l?.length ? ` (${l.join(', ')})` : '';
};

// ---------------------------------------------------------------------------------------------------------------
// tracking info

export function trackingText(r: Repo, branch: string): string | null {
  const up = r.upstream[branch];
  const id = r.branches[branch];
  if (!up || !id) return null;
  const upId = r.remoteRefs[up];
  if (!upId) return `Your branch is based on '${up}', but the upstream is gone.\n  (use "git branch --unset-upstream" to fixup)`;
  const a = ahead(r, id, upId);
  const b = ahead(r, upId, id);
  const plural = (n: number) => `${n} commit${n === 1 ? '' : 's'}`;
  if (!a && !b) return `Your branch is up to date with '${up}'.`;
  if (a && !b) return `Your branch is ahead of '${up}' by ${plural(a)}.\n  (use "git push" to publish your local commits)`;
  if (!a && b) return `Your branch is behind '${up}' by ${plural(b)}, and can be fast-forwarded.\n  (use "git pull" to update your local branch)`;
  return `Your branch and '${up}' have diverged,\nand have ${a} and ${b} different commits each, respectively.\n  (use "git pull" if you want to integrate the remote branch with yours)`;
}

// ---------------------------------------------------------------------------------------------------------------
// status

export function renderStatus(r: Repo, shortFmt = false, withBranch = false): string {
  const s = computeStatus(r);
  const cur = currentBranch(r);
  const head = headId(r);
  const lines: string[] = [];
  if (shortFmt) {
    if (withBranch) {
      const up = cur ? r.upstream[cur] : undefined;
      let l = `## ${cur ?? 'HEAD (no branch)'}`;
      if (!head && cur) l = `## No commits yet on ${cur}`;
      if (cur && up && r.branches[cur] && r.remoteRefs[up]) {
        const a = ahead(r, r.branches[cur] as string, r.remoteRefs[up] as string);
        const b = ahead(r, r.remoteRefs[up] as string, r.branches[cur] as string);
        l += `...${up}${a || b ? ` [${[a ? `ahead ${a}` : '', b ? `behind ${b}` : ''].filter(Boolean).join(', ')}]` : ''}`;
      }
      lines.push(l);
    }
    const paths = new Set([...Object.keys(s.staged), ...Object.keys(s.unstaged), ...Object.keys(s.conflicts)]);
    for (const p of [...paths].sort()) {
      if (s.conflicts[p]) {
        const k = s.conflicts[p];
        lines.push(`${k === 'both added' ? 'AA' : k === 'deleted by us' ? 'DU' : k === 'deleted by them' ? 'UD' : 'UU'} ${p}`);
        continue;
      }
      const x = s.staged[p] ?? ' ';
      const y = s.unstaged[p] ?? ' ';
      lines.push(`${x}${y} ${s.renamed[p] ? `${s.renamed[p]} -> ${p}` : p}`);
    }
    for (const p of s.untracked) lines.push(`?? ${p}`);
    return lines.join('\n');
  }
  lines.push(cur ? `On branch ${cur}` : `HEAD detached at ${short(head ?? '')}`);
  if (cur) {
    const t = trackingText(r, cur);
    if (t) lines.push(t);
  }
  const op = r.op;
  if (op?.kind === 'merge') {
    lines.push(Object.keys(s.conflicts).length ? 'You have unmerged paths.\n  (fix conflicts and run "git commit")\n  (use "git merge --abort" to abort the merge)' : 'All conflicts fixed but you are still merging.\n  (use "git commit" to conclude merge)');
  } else if (op?.kind === 'rebase') {
    lines.push(`interactive rebase in progress; onto ${short(op.onto)}\nYou are currently rebasing branch '${op.branch ?? 'HEAD'}' on '${short(op.onto)}'.\n  (fix conflicts and then run "git rebase --continue")\n  (use "git rebase --skip" to skip this patch)\n  (use "git rebase --abort" to check out the original branch)`);
  } else if (op?.kind === 'pick') {
    const verb = op.revert ? 'reverting' : 'cherry-picking';
    const cmd = op.revert ? 'revert' : 'cherry-pick';
    lines.push(`You are currently ${verb} commit ${short(op.id)}.\n  (fix conflicts and run "git ${cmd} --continue")\n  (use "git ${cmd} --skip" to skip this patch)\n  (use "git ${cmd} --abort" to cancel the ${cmd} operation)`);
  } else if (op?.kind === 'bisect') {
    lines.push(`You are currently bisecting, started from branch '${op.branch ?? 'HEAD'}'.\n  (use "git bisect reset" to get back to the original branch)`);
  }
  if (!head) lines.push('\nNo commits yet');
  lines.push('');
  const staged = Object.keys(s.staged).sort();
  if (staged.length) {
    lines.push('Changes to be committed:', head ? '  (use "git restore --staged <file>..." to unstage)' : '  (use "git rm --cached <file>..." to unstage)');
    for (const p of staged) {
      const code = s.staged[p];
      lines.push(`\t${code === 'A' ? 'new file:   ' : code === 'D' ? 'deleted:    ' : code === 'R' ? 'renamed:    ' : 'modified:   '}${code === 'R' ? `${s.renamed[p]} -> ${p}` : p}`);
    }
    lines.push('');
  }
  const unstaged = Object.keys(s.unstaged).sort();
  if (unstaged.length) {
    lines.push('Changes not staged for commit:', '  (use "git add <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)');
    for (const p of unstaged) lines.push(`\t${s.unstaged[p] === 'D' ? 'deleted:    ' : 'modified:   '}${p}`);
    lines.push('');
  }
  const conflicts = Object.keys(s.conflicts).sort();
  if (conflicts.length) {
    lines.push('Unmerged paths:', '  (use "git add <file>..." to mark resolution)');
    for (const p of conflicts) lines.push(`\t${s.conflicts[p]}:   ${p}`);
    lines.push('');
  }
  if (s.untracked.length) {
    lines.push('Untracked files:', '  (use "git add <file>..." to include in what will be committed)');
    const tracked = new Set(Object.keys(r.index));
    const shown = new Set<string>();
    for (const p of s.untracked) {
      const top = p.includes('/') ? `${p.split('/')[0]}/` : p;
      const dir = top.endsWith('/') && ![...tracked].some((t) => t.startsWith(top)) ? top : p;
      if (!shown.has(dir)) {
        shown.add(dir);
        lines.push(`\t${dir}`);
      }
    }
    lines.push('');
  }
  if (!staged.length && !unstaged.length && !conflicts.length) {
    if (s.untracked.length) lines.push(`nothing added to commit but untracked files present (use "git add" to track)`);
    else lines.push(head ? 'nothing to commit, working tree clean' : 'nothing to commit (create/copy files and use "git add" to track)');
  } else if (!staged.length && (unstaged.length || conflicts.length) && !conflicts.length) {
    lines.push('no changes added to commit (use "git add" and/or "git commit -a")');
  }
  return lines.join('\n').replace(/\n+$/, '');
}

// ---------------------------------------------------------------------------------------------------------------
// diff

export interface DiffOptions {
  stat?: boolean;
  nameOnly?: boolean;
  nameStatus?: boolean;
  paths?: string[];
}

export function renderDiff(a: Files, b: Files, o: DiffOptions = {}): string {
  const inPaths = (p: string) => !o.paths?.length || o.paths.some((x) => x === '.' || p === x || p.startsWith(`${x}/`));
  const paths = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p] && inPaths(p)).sort();
  if (o.nameOnly) return paths.join('\n');
  if (o.nameStatus) return paths.map((p) => `${a[p] === undefined ? 'A' : b[p] === undefined ? 'D' : 'M'}\t${p}`).join('\n');
  const out: string[] = [];
  for (const p of paths) {
    const x = a[p];
    const y = b[p];
    out.push(`diff --git a/${p} b/${p}`);
    if (x === undefined) out.push('new file mode 100644', `index 0000000..${blobId(y as string).slice(0, 7)}`, '--- /dev/null', `+++ b/${p}`);
    else if (y === undefined) out.push('deleted file mode 100644', `index ${blobId(x).slice(0, 7)}..0000000`, `--- a/${p}`, '+++ /dev/null');
    else out.push(`index ${blobId(x).slice(0, 7)}..${blobId(y).slice(0, 7)} 100644`, `--- a/${p}`, `+++ b/${p}`);
    out.push(...unifiedHunks(x ?? '', y ?? ''));
  }
  return out.join('\n');
}

// ---------------------------------------------------------------------------------------------------------------
// log / show

export interface LogOptions {
  oneline?: boolean;
  graph?: boolean;
  format?: string;
  patch?: boolean;
  stat?: boolean;
  nameOnly?: boolean;
}

function expandFormat(fmt: string, c: Commit, deco: string): string {
  return fmt
    .replace(/%H/g, c.id)
    .replace(/%h/g, short(c.id))
    .replace(/%s/g, subject(c))
    .replace(/%an/g, c.author)
    .replace(/%ae/g, c.email)
    .replace(/%ad|%cd/g, fmtDate(c.time))
    .replace(/%d/g, deco)
    .replace(/%P/g, c.parents.join(' '))
    .replace(/%p/g, c.parents.map(short).join(' '))
    .replace(/%b/g, c.message.split('\n').slice(1).join('\n').trim())
    .replace(/%n/g, '\n');
}

export function commitBlock(r: Repo, c: Commit, o: LogOptions, deco: Map<string, string[]>): string[] {
  const d = decor(deco, c.id);
  if (o.format) return expandFormat(o.format, c, d).split('\n');
  if (o.oneline) return [`${short(c.id)}${d} ${subject(c)}`];
  const lines = [`commit ${c.id}${d}`];
  if (c.parents.length > 1) lines.push(`Merge: ${c.parents.map(short).join(' ')}`);
  lines.push(`Author: ${c.author} <${c.email}>`, `Date:   ${fmtDate(c.time)}`, '');
  for (const l of c.message.split('\n')) lines.push(`    ${l}`.trimEnd());
  if (o.patch || o.stat || o.nameOnly) {
    const before = treeOf(r, c.parents[0] ?? null);
    const body = o.patch ? renderDiff(before, c.tree) : o.nameOnly ? renderDiff(before, c.tree, { nameOnly: true }) : '';
    if (body) lines.push('', ...body.split('\n'));
  }
  return lines;
}

export function renderLog(r: Repo, ids: string[], o: LogOptions): string {
  if (!ids.length) return '';
  const deco = decorationMap(r);
  if (o.graph) {
    return renderGraph(r, ids, (id) => commitBlock(r, commitOf(r, id), o, deco)).join('\n');
  }
  if (o.oneline || o.format) return ids.map((id) => commitBlock(r, commitOf(r, id), o, deco).join('\n')).join('\n');
  return ids.map((id) => commitBlock(r, commitOf(r, id), o, deco).join('\n')).join('\n\n');
}

export function reachableLog(r: Repo, tips: string[], exclude: Set<string>, firstParent: boolean): string[] {
  return topoLog(r, tips, exclude, firstParent);
}

