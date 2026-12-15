import { commitOf, computeStatus, currentBranch, headId, short, subject, topoLog, treeOf, tryParseRev, isClean, type Repo, type Session } from './model';

/**
 * Grading of Git problems: the learner's result is the state of the repository, not the commands they typed.
 * A problem lists checks (course/problems/git/*.yaml `git_checks`); all must pass. Checks name branches and
 * commit *messages*, never commit ids, so a rebased or amended commit is still recognised.
 */

export type GitCheck = { type: string; hint_he?: string } & Record<string, unknown>;

export interface CheckItem {
  ok: boolean;
  /** what was checked, in Hebrew; never contains the expected values */
  label_he: string;
  /** shown only for a failing check */
  hint_he: string | null;
}

export interface GitVerdict {
  passed: boolean;
  items: CheckItem[];
}

const str = (c: GitCheck, k: string): string => String(c[k] ?? '');
const strs = (c: GitCheck, k: string): string[] => (Array.isArray(c[k]) ? (c[k] as unknown[]).map(String) : []);

function messagesOf(r: Repo, ref: string, firstParent = false): string[] | null {
  const id = tryParseRev(r, ref);
  if (!id) return null;
  return topoLog(r, [id], new Set(), firstParent).map((x) => subject(commitOf(r, x)));
}

function fileAt(r: Repo, at: string, path: string): string | undefined {
  if (at === 'worktree') return r.worktree[path];
  if (at === 'index') return r.index[path];
  const id = at === 'head' ? headId(r) : tryParseRev(r, at);
  return id ? treeOf(r, id)[path] : undefined;
}

function same(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function evaluate(s: Session, c: GitCheck): { ok: boolean; label: string } {
  const r = s.repo;
  switch (c.type) {
    case 'head_branch':
      return { ok: currentBranch(r) === str(c, 'name'), label: `הענף הנוכחי (HEAD)` };
    case 'head_detached':
      return { ok: currentBranch(r) === null, label: 'HEAD במצב detached' };
    case 'branch_exists':
      return { ok: r.branches[str(c, 'name')] !== undefined, label: `הענף ${str(c, 'name')} קיים` };
    case 'branch_missing':
      return { ok: r.branches[str(c, 'name')] === undefined, label: `הענף ${str(c, 'name')} נמחק` };
    case 'log': {
      const got = messagesOf(r, str(c, 'ref'), c.first_parent === true);
      return { ok: got !== null && same(got, strs(c, 'messages')), label: `היסטוריית ${str(c, 'ref')}` };
    }
    case 'log_set': {
      // same commits, any order (for merges where the order of parallel commits is not the point)
      const got = messagesOf(r, str(c, 'ref'));
      const want = strs(c, 'messages');
      return { ok: got !== null && same([...got].sort(), [...want].sort()), label: `הקומיטים ב-${str(c, 'ref')}` };
    }
    case 'contains_commit': {
      const got = messagesOf(r, str(c, 'ref'));
      return { ok: Boolean(got?.includes(str(c, 'message'))), label: `קומיט ב-${str(c, 'ref')}` };
    }
    case 'not_contains_commit': {
      const got = messagesOf(r, str(c, 'ref'));
      return { ok: got !== null && !got.includes(str(c, 'message')), label: `קומיט שלא אמור להיות ב-${str(c, 'ref')}` };
    }
    case 'parents': {
      const id = tryParseRev(r, str(c, 'ref'));
      return { ok: id !== null && commitOf(r, id).parents.length === Number(c.count), label: `מבנה הקומיט ${str(c, 'ref')}` };
    }
    case 'file': {
      const at = str(c, 'at') || 'worktree';
      const v = fileAt(r, at, str(c, 'path'));
      if (c.exists === false) return { ok: v === undefined, label: `הקובץ ${str(c, 'path')} (${atHe(at)})` };
      if (v === undefined) return { ok: false, label: `הקובץ ${str(c, 'path')} (${atHe(at)})` };
      let ok = true;
      if (typeof c.content === 'string') ok = v === c.content || v.trimEnd() === String(c.content).trimEnd();
      for (const t of strs(c, 'contains')) ok &&= v.includes(t);
      for (const t of strs(c, 'not_contains')) ok &&= !v.includes(t);
      return { ok, label: `תוכן ${str(c, 'path')} (${atHe(at)})` };
    }
    case 'clean':
      return { ok: isClean(r) && !r.op, label: 'עץ העבודה נקי' };
    case 'tracked_clean': {
      const st = computeStatus(r);
      return { ok: !Object.keys(st.staged).length && !Object.keys(st.unstaged).length && !Object.keys(st.conflicts).length && !r.op, label: 'אין שינויים מנוהלים' };
    }
    case 'no_operation':
      return { ok: r.op === null && Object.keys(r.conflicts).length === 0, label: 'אין פעולה שנתקעה באמצע' };
    case 'no_conflict_markers': {
      const bad = Object.values(r.worktree).some((v) => /^(<<<<<<<|=======|>>>>>>>)/m.test(v));
      return { ok: !bad, label: 'אין סימוני קונפליקט בקבצים' };
    }
    case 'staged': {
      const st = computeStatus(r);
      return { ok: same(Object.keys(st.staged).sort(), strs(c, 'paths').sort()), label: 'מה שמוכן ל-commit (staged)' };
    }
    case 'untracked': {
      const st = computeStatus(r);
      return { ok: same(st.untracked, strs(c, 'paths').sort()), label: 'קבצים לא מנוהלים' };
    }
    case 'tag': {
      const t = r.tags[str(c, 'name')];
      if (c.exists === false) return { ok: !t, label: `התג ${str(c, 'name')} לא קיים` };
      let ok = Boolean(t);
      if (t && c.annotated !== undefined) ok &&= (t.annotated !== null) === Boolean(c.annotated);
      if (t && typeof c.points_to === 'string') ok &&= subject(commitOf(r, t.target)) === c.points_to;
      return { ok, label: `התג ${str(c, 'name')}` };
    }
    case 'stash_count':
      return { ok: r.stash.length === Number(c.n), label: 'מספר הרשומות ב-stash' };
    case 'same_commit': {
      const a = tryParseRev(r, str(c, 'a'));
      const b = tryParseRev(r, str(c, 'b'));
      return { ok: a !== null && a === b, label: `${str(c, 'a')} ו-${str(c, 'b')} באותו מקום` };
    }
    case 'different_commit': {
      const a = tryParseRev(r, str(c, 'a'));
      const b = tryParseRev(r, str(c, 'b'));
      return { ok: a !== null && b !== null && a !== b, label: `${str(c, 'a')} ו-${str(c, 'b')} במקומות שונים` };
    }
    case 'remote_log': {
      const rr = s.remotes[str(c, 'remote') || 'origin'];
      const id = rr?.branches[str(c, 'branch')];
      const got = rr && id ? topoLog(rr, [id], new Set(), c.first_parent === true).map((x) => subject(commitOf(rr, x))) : null;
      return { ok: got !== null && same(got, strs(c, 'messages')), label: `${str(c, 'remote') || 'origin'}/${str(c, 'branch')} בשרת` };
    }
    case 'remote_branch_missing': {
      const rr = s.remotes[str(c, 'remote') || 'origin'];
      return { ok: Boolean(rr) && rr?.branches[str(c, 'branch')] === undefined, label: `הענף ${str(c, 'branch')} נמחק בשרת` };
    }
    case 'upstream':
      return { ok: r.upstream[str(c, 'branch')] === str(c, 'to'), label: `מעקב אחרי השרת של ${str(c, 'branch')}` };
    case 'config':
      return { ok: r.config[str(c, 'key')] === str(c, 'value'), label: `הגדרה ${str(c, 'key')}` };
    case 'used':
      return { ok: s.log.some((l) => l.includes(str(c, 'command'))), label: `שימוש בפקודה ${str(c, 'command')}` };
    case 'not_used':
      return { ok: !s.log.some((l) => l.includes(str(c, 'command'))), label: `בלי הפקודה ${str(c, 'command')}` };
    case 'in_progress': {
      const kind = str(c, 'kind');
      return { ok: r.op?.kind === kind, label: `פעולת ${kind} באמצע` };
    }
    case 'conflicts': {
      return { ok: Object.keys(r.conflicts).sort().join(',') === strs(c, 'paths').sort().join(','), label: 'הקבצים בקונפליקט' };
    }
    default:
      return { ok: false, label: `בדיקה לא מוכרת: ${c.type}` };
  }
}

const atHe = (at: string) => (at === 'worktree' ? 'בתיקייה' : at === 'index' ? 'ב-staging' : at === 'head' ? 'ב-HEAD' : `ב-${at}`);

export function grade(s: Session, checks: GitCheck[]): GitVerdict {
  const items = checks.map((c) => {
    let res: { ok: boolean; label: string };
    try {
      res = evaluate(s, c);
    } catch {
      res = { ok: false, label: String(c.type) };
    }
    return { ok: res.ok, label_he: res.label, hint_he: res.ok ? null : typeof c.hint_he === 'string' ? c.hint_he : null };
  });
  return { passed: items.every((i) => i.ok), items };
}

export { short };
