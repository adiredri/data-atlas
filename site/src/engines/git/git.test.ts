import { describe, expect, it } from 'vitest';
import { createSession, execute, runSetup, scriptLines } from './shell';
import { headId, treeOf, currentBranch, type Session } from './model';

const fresh = (setup = ''): Session => {
  const s = createSession();
  runSetup(s, ['git init', 'git config user.name Adir', 'git config user.email adir@example.com', ...scriptLines(setup)]);
  return s;
};
const sh = (s: Session, script: string): string[] => scriptLines(script).map((l) => execute(s, l).out);
const last = (s: Session, script: string): string => sh(s, script).at(-1) ?? '';
const fails = (s: Session, line: string): string => {
  const r = execute(s, line);
  expect(r.ok, `expected "${line}" to fail`).toBe(false);
  return r.out;
};
const msgs = (s: Session, ref = 'HEAD'): string[] => execute(s, `git log --format=%s ${ref}`).out.split('\n').filter(Boolean);

describe('basics', () => {
  it('stages, commits and reports status', () => {
    const s = fresh();
    sh(s, 'echo "one" > a.txt');
    expect(last(s, 'git status')).toContain('Untracked files');
    sh(s, 'git add a.txt');
    expect(last(s, 'git status')).toContain('new file:   a.txt');
    expect(last(s, 'git commit -m "first"')).toMatch(/^\[main \(root-commit\) [0-9a-f]{7}\] first/);
    expect(last(s, 'git status')).toContain('nothing to commit, working tree clean');
    sh(s, 'echo "two" >> a.txt');
    expect(last(s, 'git status')).toContain('modified:   a.txt');
    expect(last(s, 'git diff')).toContain('+two');
    sh(s, 'git add a.txt');
    expect(last(s, 'git diff')).toBe('');
    expect(last(s, 'git diff --staged')).toContain('+two');
  });

  it('is deterministic: same commands, same ids', () => {
    const a = fresh('echo x > f\ngit add f\ngit commit -m one');
    const b = fresh('echo x > f\ngit add f\ngit commit -m one');
    expect(headId(a.repo)).toBe(headId(b.repo));
  });

  it('refuses an empty commit and a commit without -m', () => {
    const s = fresh('echo x > f\ngit add f\ngit commit -m one');
    expect(fails(s, 'git commit -m again')).toContain('nothing to commit, working tree clean');
    sh(s, 'echo y >> f\ngit add f');
    expect(fails(s, 'git commit')).toContain('-m');
  });

  it('amend rewrites the last commit', () => {
    const s = fresh('echo x > f\ngit add f\ngit commit -m one');
    const before = headId(s.repo);
    sh(s, 'git commit --amend -m "better"');
    expect(headId(s.repo)).not.toBe(before);
    expect(msgs(s)).toEqual(['better']);
  });

  it('restore and checkout -- discard changes', () => {
    const s = fresh('echo x > f\ngit add f\ngit commit -m one\necho y > f');
    sh(s, 'git restore f');
    expect(s.repo.worktree.f).toBe('x\n');
    sh(s, 'echo z > f\ngit add f\ngit restore --staged f');
    expect(s.repo.index.f).toBe('x\n');
    expect(s.repo.worktree.f).toBe('z\n');
    sh(s, 'git checkout -- f');
    expect(s.repo.worktree.f).toBe('x\n');
  });

  it('respects .gitignore', () => {
    const s = fresh('printf "*.log\\nbuild/\\n" > .gitignore\necho a > app.log\necho b > keep.txt\nmkdir build\necho c > build/out.bin');
    const st = last(s, 'git status');
    expect(st).toContain('keep.txt');
    expect(st).toContain('.gitignore');
    expect(st).not.toContain('app.log');
    expect(st).not.toContain('build');
    expect(fails(s, 'git add app.log')).toContain('ignored');
  });

  it('git mv shows as a rename', () => {
    const s = fresh('echo x > a\ngit add a\ngit commit -m one\ngit mv a b');
    expect(last(s, 'git status')).toContain('renamed:    a -> b');
  });
});

describe('branches', () => {
  const base = 'echo one > a\ngit add a\ngit commit -m c1\necho two >> a\ngit commit -am c2';
  it('creates, switches and deletes', () => {
    const s = fresh(base);
    sh(s, 'git switch -c feature');
    expect(currentBranch(s.repo)).toBe('feature');
    expect(last(s, 'git branch')).toBe('* feature\n  main');
    sh(s, 'git switch main');
    expect(last(s, 'git branch -d feature')).toContain('Deleted branch feature');
    expect(fails(s, 'git switch nope')).toContain('invalid reference');
  });

  it('checkout of an old commit detaches HEAD', () => {
    const s = fresh(base);
    const out = last(s, 'git checkout HEAD~1');
    expect(out).toContain("'detached HEAD' state");
    expect('detached' in s.repo.head).toBe(true);
    expect(s.repo.worktree.a).toBe('one\n');
    expect(last(s, 'git status')).toContain('HEAD detached at');
    sh(s, 'git switch -');
    expect(currentBranch(s.repo)).toBe('main');
  });

  it('refuses to switch with conflicting local changes, carries others over', () => {
    const s = fresh(`${base}\ngit switch -c feature\necho three >> a\ngit commit -am c3\ngit switch main\necho dirty >> a`);
    expect(fails(s, 'git switch feature')).toContain('would be overwritten by checkout');
    sh(s, 'git restore a\necho new > b\ngit add b');
    sh(s, 'git switch feature');
    expect(s.repo.index.b).toBe('new\n');
  });

  it('refuses -d on an unmerged branch but -D works', () => {
    const s = fresh(`${base}\ngit switch -c feature\necho x > f\ngit add f\ngit commit -m only-here\ngit switch main`);
    expect(fails(s, 'git branch -d feature')).toContain('not fully merged');
    expect(last(s, 'git branch -D feature')).toContain('Deleted branch feature');
  });

  it('git branch -m renames', () => {
    const s = fresh(base);
    sh(s, 'git branch -m trunk');
    expect(currentBranch(s.repo)).toBe('trunk');
  });
});

describe('merge', () => {
  const base = 'echo one > a\ngit add a\ngit commit -m c1';
  it('fast-forwards', () => {
    const s = fresh(`${base}\ngit switch -c f\necho two > b\ngit add b\ngit commit -m c2\ngit switch main`);
    const out = last(s, 'git merge f');
    expect(out).toContain('Fast-forward');
    expect(msgs(s)).toEqual(['c2', 'c1']);
  });

  it('--no-ff always makes a merge commit', () => {
    const s = fresh(`${base}\ngit switch -c f\necho two > b\ngit add b\ngit commit -m c2\ngit switch main`);
    sh(s, 'git merge --no-ff f');
    expect(s.repo.commits[headId(s.repo)!]!.parents).toHaveLength(2);
    expect(msgs(s)[0]).toBe("Merge branch 'f'");
  });

  it('three-way merge of different files', () => {
    const s = fresh(`${base}\ngit switch -c f\necho two > b\ngit add b\ngit commit -m on-f\ngit switch main\necho three > c\ngit add c\ngit commit -m on-main`);
    expect(last(s, 'git merge f')).toContain("Merge made by the 'ort' strategy.");
    expect(Object.keys(treeOf(s.repo, headId(s.repo))).sort()).toEqual(['a', 'b', 'c']);
  });

  it('conflict: markers, status, resolve, commit', () => {
    const s = fresh(`echo "line" > a\ngit add a\ngit commit -m base\ngit switch -c f\necho "from f" > a\ngit commit -am on-f\ngit switch main\necho "from main" > a\ngit commit -am on-main`);
    const out = last(s, 'git merge f');
    expect(out).toContain('CONFLICT (content): Merge conflict in a');
    expect(s.repo.worktree.a).toBe('<<<<<<< HEAD\nfrom main\n=======\nfrom f\n>>>>>>> f\n');
    expect(last(s, 'git status')).toContain('both modified:   a');
    expect(fails(s, 'git commit -m x')).toContain('unmerged files');
    sh(s, 'echo "resolved" > a\ngit add a');
    expect(last(s, 'git commit -m "merge f"')).toContain('merge f');
    expect(s.repo.op).toBeNull();
    expect(s.repo.commits[headId(s.repo)!]!.parents).toHaveLength(2);
    expect(s.repo.worktree.a).toBe('resolved\n');
  });

  it('--abort restores the previous state', () => {
    const s = fresh(`echo "line" > a\ngit add a\ngit commit -m base\ngit switch -c f\necho "from f" > a\ngit commit -am on-f\ngit switch main\necho "from main" > a\ngit commit -am on-main\ngit merge f`);
    sh(s, 'git merge --abort');
    expect(s.repo.op).toBeNull();
    expect(s.repo.worktree.a).toBe('from main\n');
    expect(last(s, 'git status')).toContain('nothing to commit');
  });

  it('non-overlapping edits in one file merge cleanly', () => {
    const s = fresh(`printf 'a\\nb\\nc\\nd\\ne\\n' > f\ngit add f\ngit commit -m base\ngit switch -c x\nsed -i 's/a/A/' f\ngit commit -am top\ngit switch main\nsed -i 's/e/E/' f\ngit commit -am bottom`);
    sh(s, 'git merge x');
    expect(s.repo.worktree.f).toBe('A\nb\nc\nd\nE\n');
  });

  it('--squash stages the changes without committing', () => {
    const s = fresh(`${base}\ngit switch -c f\necho two > b\ngit add b\ngit commit -m c2\necho 3 > c\ngit add c\ngit commit -m c3\ngit switch main`);
    sh(s, 'git merge --squash f');
    expect(msgs(s)).toEqual(['c1']);
    expect(Object.keys(computeStaged(s))).toEqual(['b', 'c']);
    sh(s, 'git commit -m "squashed"');
    expect(msgs(s)).toEqual(['squashed', 'c1']);
  });

  it('says up to date', () => {
    const s = fresh(`${base}\ngit branch f`);
    expect(last(s, 'git merge f')).toBe('Already up to date.');
  });
});

function computeStaged(s: Session): Record<string, string> {
  const head = treeOf(s.repo, headId(s.repo));
  return Object.fromEntries(Object.entries(s.repo.index).filter(([k, v]) => head[k] !== v));
}

describe('rebase', () => {
  const setup = `echo base > a\ngit add a\ngit commit -m base\ngit switch -c feature\necho f1 > f1\ngit add f1\ngit commit -m f1\necho f2 > f2\ngit add f2\ngit commit -m f2\ngit switch main\necho m1 > m1\ngit add m1\ngit commit -m m1`;
  it('replays commits on the new base and keeps history linear', () => {
    const s = fresh(setup);
    sh(s, 'git switch feature');
    const before = headId(s.repo);
    const out = last(s, 'git rebase main');
    expect(out).toContain('Successfully rebased and updated refs/heads/feature.');
    expect(msgs(s)).toEqual(['f2', 'f1', 'm1', 'base']);
    expect(headId(s.repo)).not.toBe(before);
    expect(currentBranch(s.repo)).toBe('feature');
    expect(Object.keys(s.repo.worktree).sort()).toEqual(['a', 'f1', 'f2', 'm1']);
  });

  it('stops on a conflict and continues after resolution', () => {
    const s = fresh(`echo base > a\ngit add a\ngit commit -m base\ngit switch -c feature\necho feature > a\ngit commit -am f1\necho more > g\ngit add g\ngit commit -m f2\ngit switch main\necho main > a\ngit commit -am m1`);
    sh(s, 'git switch feature');
    const out = last(s, 'git rebase main');
    expect(out).toContain('CONFLICT (content): Merge conflict in a');
    expect(last(s, 'git status')).toContain('rebase in progress');
    expect(fails(s, 'git rebase --continue')).toContain('needs merge');
    sh(s, 'echo resolved > a\ngit add a');
    expect(last(s, 'git rebase --continue')).toContain('Successfully rebased');
    expect(msgs(s)).toEqual(['f2', 'f1', 'm1', 'base']);
    expect(s.repo.worktree.a).toBe('resolved\n');
  });

  it('--abort goes back', () => {
    const s = fresh(`echo base > a\ngit add a\ngit commit -m base\ngit switch -c feature\necho feature > a\ngit commit -am f1\ngit switch main\necho main > a\ngit commit -am m1\ngit switch feature`);
    const orig = headId(s.repo);
    sh(s, 'git rebase main\ngit rebase --abort');
    expect(headId(s.repo)).toBe(orig);
    expect(currentBranch(s.repo)).toBe('feature');
    expect(s.repo.op).toBeNull();
    expect(s.repo.worktree.a).toBe('feature\n');
  });

  it('--onto moves a slice of history', () => {
    const s = fresh(`echo 1 > a\ngit add a\ngit commit -m c1\ngit switch -c next\necho 2 > b\ngit add b\ngit commit -m c2\ngit switch -c topic\necho 3 > c\ngit add c\ngit commit -m c3\ngit switch main\necho 9 > z\ngit add z\ngit commit -m m2`);
    sh(s, 'git switch topic\ngit rebase --onto main next');
    expect(msgs(s)).toEqual(['c3', 'm2', 'c1']);
  });

  it('fixup + autosquash folds commits', () => {
    const s = fresh(`echo 1 > a\ngit add a\ngit commit -m c1\necho 2 > b\ngit add b\ngit commit -m "feature b"\necho 3 > c\ngit add c\ngit commit -m c3\necho fix >> b\ngit add b\ngit commit --fixup HEAD~1`);
    expect(msgs(s)[0]).toBe('fixup! feature b');
    sh(s, 'git rebase -i --autosquash HEAD~3');
    expect(msgs(s)).toEqual(['c3', 'feature b', 'c1']);
    expect(s.repo.worktree.b).toBe('2\nfix\n');
  });

  it('plain -i explains the missing editor', () => {
    const s = fresh('echo 1 > a\ngit add a\ngit commit -m c1\necho 2 > a\ngit commit -am c2');
    expect(fails(s, 'git rebase -i HEAD~1')).toContain('no editor');
  });

  it('is a no-op when already up to date', () => {
    const s = fresh('echo 1 > a\ngit add a\ngit commit -m c1\ngit switch -c f\necho 2 > b\ngit add b\ngit commit -m c2');
    expect(last(s, 'git rebase main')).toContain('up to date');
  });
});

describe('cherry-pick and revert', () => {
  const setup = `echo 1 > a\ngit add a\ngit commit -m c1\ngit switch -c f\necho 2 > b\ngit add b\ngit commit -m "add b"\necho 3 > c\ngit add c\ngit commit -m "add c"\ngit switch main`;
  it('cherry-pick copies one commit', () => {
    const s = fresh(setup);
    const id = execute(s, 'git rev-parse f~1').out;
    sh(s, `git cherry-pick ${id}`);
    expect(msgs(s)).toEqual(['add b', 'c1']);
    expect(Object.keys(s.repo.worktree).sort()).toEqual(['a', 'b']);
    expect(headId(s.repo)).not.toBe(id);
  });

  it('cherry-pick conflict then --continue', () => {
    const s = fresh(`echo 1 > a\ngit add a\ngit commit -m c1\ngit switch -c f\necho f > a\ngit commit -am "f edit"\ngit switch main\necho m > a\ngit commit -am "m edit"`);
    expect(last(s, 'git cherry-pick f')).toContain('could not apply');
    sh(s, 'echo both > a\ngit add a');
    sh(s, 'git cherry-pick --continue');
    expect(msgs(s)).toEqual(['f edit', 'm edit', 'c1']);
  });

  it('revert creates an inverse commit', () => {
    const s = fresh(setup);
    sh(s, 'git merge f');
    sh(s, 'git revert HEAD --no-edit');
    expect(msgs(s)[0]).toBe('Revert "add c"');
    expect(Object.keys(s.repo.worktree).sort()).toEqual(['a', 'b']);
    expect(msgs(s)).toHaveLength(4);
  });

  it('revert of a merge needs -m', () => {
    const s = fresh(`${setup}\ngit merge --no-ff f`);
    expect(fails(s, 'git revert HEAD')).toContain('is a merge but no -m option');
    sh(s, 'git revert -m 1 HEAD');
    expect(Object.keys(s.repo.worktree)).toEqual(['a']);
  });
});

describe('reset', () => {
  const setup = 'echo 1 > a\ngit add a\ngit commit -m c1\necho 2 > a\ngit commit -am c2\necho 3 > a\ngit commit -am c3';
  it('--soft keeps the changes staged', () => {
    const s = fresh(setup);
    sh(s, 'git reset --soft HEAD~2');
    expect(msgs(s)).toEqual(['c1']);
    expect(s.repo.index.a).toBe('3\n');
    expect(last(s, 'git status')).toContain('Changes to be committed');
  });
  it('--mixed unstages but keeps the files', () => {
    const s = fresh(setup);
    sh(s, 'git reset HEAD~1');
    expect(s.repo.index.a).toBe('2\n');
    expect(s.repo.worktree.a).toBe('3\n');
  });
  it('--hard throws the changes away; reflog brings the commit back', () => {
    const s = fresh(setup);
    const c3 = headId(s.repo)!;
    expect(last(s, 'git reset --hard HEAD~2')).toContain('HEAD is now at');
    expect(s.repo.worktree.a).toBe('1\n');
    expect(last(s, 'git reflog')).toContain('HEAD@{1}: commit: c3');
    sh(s, 'git reset --hard HEAD@{1}');
    expect(headId(s.repo)).toBe(c3);
    expect(s.repo.worktree.a).toBe('3\n');
  });
  it('a deleted branch can be recovered from the reflog', () => {
    const s = fresh(`${setup}\ngit switch -c feature\necho 4 > a\ngit commit -am c4\ngit switch main`);
    const id = s.repo.branches.feature!;
    sh(s, 'git branch -D feature');
    expect(s.repo.branches.feature).toBeUndefined();
    sh(s, `git branch feature ${id}`);
    expect(s.repo.branches.feature).toBe(id);
  });
  it('git reset <path> unstages a file', () => {
    const s = fresh(`${setup}\necho 9 > a\ngit add a`);
    sh(s, 'git reset a');
    expect(s.repo.index.a).toBe('3\n');
  });
});

describe('stash', () => {
  const setup = 'echo 1 > a\ngit add a\ngit commit -m c1';
  it('saves, lists and restores', () => {
    const s = fresh(`${setup}\necho 2 > a\necho new > b\ngit add b`);
    expect(last(s, 'git stash')).toContain('Saved working directory and index state WIP on main');
    expect(s.repo.worktree.a).toBe('1\n');
    expect(s.repo.worktree.b).toBeUndefined();
    expect(last(s, 'git stash list')).toMatch(/^stash@\{0\}: WIP on main: [0-9a-f]{7} c1$/);
    sh(s, 'git stash pop');
    expect(s.repo.worktree.a).toBe('2\n');
    expect(s.repo.index.b).toBe('new\n');
    expect(s.repo.stash).toHaveLength(0);
  });
  it('-u also takes untracked files; nothing to save says so', () => {
    const s = fresh(`${setup}\necho u > untracked.txt`);
    expect(last(s, 'git stash')).toBe('No local changes to save');
    sh(s, 'git stash -u');
    expect(s.repo.worktree['untracked.txt']).toBeUndefined();
    sh(s, 'git stash pop');
    expect(s.repo.worktree['untracked.txt']).toBe('u\n');
  });
  it('lets you switch branches with a clean tree and come back', () => {
    const s = fresh(`${setup}\ngit switch -c other\necho x > a\ngit commit -am other\ngit switch main\necho wip > a`);
    expect(fails(s, 'git switch other')).toContain('overwritten');
    sh(s, 'git stash -m "work in progress"\ngit switch other\ngit switch main\ngit stash pop');
    expect(s.repo.worktree.a).toBe('wip\n');
  });
});

describe('tags', () => {
  it('lightweight and annotated tags show in the log', () => {
    const s = fresh('echo 1 > a\ngit add a\ngit commit -m c1\ngit tag v1.0\necho 2 > a\ngit commit -am c2\ngit tag -a v2.0 -m "second release"');
    expect(last(s, 'git tag')).toBe('v1.0\nv2.0');
    expect(last(s, 'git log --oneline')).toContain('(HEAD -> main, tag: v2.0)');
    expect(last(s, 'git show v2.0')).toContain('second release');
    sh(s, 'git checkout v1.0');
    expect(s.repo.worktree.a).toBe('1\n');
    sh(s, 'git switch main\ngit tag -d v1.0');
    expect(last(s, 'git tag')).toBe('v2.0');
  });
});

describe('remotes', () => {
  const remoteSetup = `@origin git config user.name Dana
@origin git config user.email dana@example.com
@origin echo "v1" > app.py
@origin git add app.py
@origin git commit -m "initial"
@clone origin`;
  it('clone-like setup starts tracking origin/main', () => {
    const s = fresh();
    runSetup(s, scriptLines(remoteSetup));
    expect(currentBranch(s.repo)).toBe('main');
    expect(last(s, 'git status')).toContain("Your branch is up to date with 'origin/main'.");
    expect(last(s, 'git remote -v')).toContain('origin\thttps://github.com/acme/project.git (fetch)');
    expect(s.repo.worktree['app.py']).toBe('v1\n');
  });

  it('push, then a rejected push after a teammate pushed first, then pull and push', () => {
    const s = fresh();
    runSetup(s, scriptLines(remoteSetup));
    sh(s, 'echo mine > mine.txt\ngit add mine.txt\ngit commit -m "my work"');
    expect(last(s, 'git status')).toContain("ahead of 'origin/main' by 1 commit");
    runSetup(s, scriptLines('@origin echo theirs > theirs.txt\n@origin git add theirs.txt\n@origin git commit -m "their work"'));
    const rej = fails(s, 'git push');
    expect(rej).toContain('[rejected]');
    expect(rej).toContain('fetch first');
    const div = fails(s, 'git pull');
    expect(div).toContain('Need to specify how to reconcile divergent branches');
    sh(s, 'git config pull.rebase false');
    expect(last(s, 'git pull')).toContain("Merge made by the 'ort' strategy.");
    expect(last(s, 'git push')).toMatch(/main -> main/);
    expect(s.remotes.origin!.branches.main).toBe(headId(s.repo));
  });

  it('pull --rebase keeps history linear', () => {
    const s = fresh();
    runSetup(s, scriptLines(remoteSetup));
    sh(s, 'echo mine > mine.txt\ngit add mine.txt\ngit commit -m "my work"');
    runSetup(s, scriptLines('@origin echo theirs > theirs.txt\n@origin git add theirs.txt\n@origin git commit -m "their work"'));
    sh(s, 'git pull --rebase');
    expect(msgs(s)).toEqual(['my work', 'their work', 'initial']);
    expect(last(s, 'git status')).toContain("ahead of 'origin/main' by 1 commit");
  });

  it('fast-forward pull', () => {
    const s = fresh();
    runSetup(s, scriptLines(remoteSetup));
    runSetup(s, scriptLines('@origin echo theirs > theirs.txt\n@origin git add theirs.txt\n@origin git commit -m "their work"'));
    expect(last(s, 'git fetch')).toContain('origin/main');
    expect(last(s, 'git status')).toContain("behind 'origin/main' by 1 commit");
    expect(last(s, 'git pull')).toContain('Fast-forward');
    expect(s.repo.worktree['theirs.txt']).toBe('theirs\n');
  });

  it('first push needs -u; branch without upstream explains', () => {
    const s = fresh('echo 1 > a\ngit add a\ngit commit -m c1\ngit remote add origin https://github.com/acme/x.git');
    expect(fails(s, 'git push')).toContain('has no upstream branch');
    expect(last(s, 'git push -u origin main')).toContain("branch 'main' set up to track 'origin/main'.");
    expect(last(s, 'git status')).toContain("up to date with 'origin/main'");
    expect(last(s, 'git push')).toBe('Everything up-to-date');
  });

  it('force-with-lease protects against overwriting new remote work', () => {
    const s = fresh();
    runSetup(s, scriptLines(remoteSetup));
    sh(s, 'git commit --amend -m "initial (reworded)"');
    expect(fails(s, 'git push')).toContain('rejected');
    runSetup(s, scriptLines('@origin echo more > more.txt\n@origin git add more.txt\n@origin git commit -m "teammate"'));
    expect(fails(s, 'git push --force-with-lease')).toContain('stale info');
    sh(s, 'git fetch');
    expect(last(s, 'git push --force')).toContain('forced update');
  });

  it('a protected branch rejects direct pushes', () => {
    const s = fresh();
    runSetup(s, scriptLines(remoteSetup));
    s.remotes.origin!.protectedBranches = ['main'];
    sh(s, 'echo x > x\ngit add x\ngit commit -m x');
    expect(fails(s, 'git push')).toContain('protected branch');
    sh(s, 'git switch -c feature');
    expect(last(s, 'git push -u origin feature')).toContain('new branch');
  });

  it('switch creates a tracking branch from origin/<name>', () => {
    const s = fresh();
    runSetup(s, scriptLines(`${remoteSetup}\n@origin git switch -c feature\n@origin echo f > f\n@origin git add f\n@origin git commit -m "on feature"`));
    sh(s, 'git fetch');
    expect(last(s, 'git switch feature')).toContain("set up to track 'origin/feature'");
    expect(s.repo.worktree.f).toBe('f\n');
  });

  it('gh pr create and merge on the remote', () => {
    const s = fresh();
    runSetup(s, scriptLines(remoteSetup));
    sh(s, 'git switch -c feature\necho f > f\ngit add f\ngit commit -m "add f"\ngit push -u origin feature');
    expect(last(s, 'gh pr create --title "Add f" --base main --head feature')).toContain('/pull/1');
    sh(s, 'gh pr merge 1 --merge');
    expect(s.remotes.origin!.prs[0]!.state).toBe('merged');
    sh(s, 'git switch main\ngit pull');
    expect(s.repo.worktree.f).toBe('f\n');
  });
});

describe('bisect', () => {
  it('finds the first bad commit', () => {
    const s = fresh('echo ok > f\ngit add f\ngit commit -m c1\necho ok2 > f\ngit commit -am c2\necho ok3 > f\ngit commit -am c3\necho BUG > f\ngit commit -am c4\necho BUG2 > f\ngit commit -am c5');
    sh(s, 'git bisect start\ngit bisect bad HEAD\ngit bisect good HEAD~4');
    let guard = 0;
    let out = '';
    while (guard++ < 8) {
      const bad = s.repo.worktree.f!.includes('BUG');
      out = last(s, bad ? 'git bisect bad' : 'git bisect good');
      if (out.includes('is the first bad commit')) break;
    }
    expect(out).toContain('is the first bad commit');
    expect(out).toContain('c4');
    sh(s, 'git bisect reset');
    expect(currentBranch(s.repo)).toBe('main');
    expect(s.repo.worktree.f).toBe('BUG2\n');
  });
});

describe('graph', () => {
  it('draws a merge and a branch', () => {
    const s = fresh('echo 1 > a\ngit add a\ngit commit -m base\ngit switch -c f\necho 2 > b\ngit add b\ngit commit -m on-f\ngit switch main\necho 3 > c\ngit add c\ngit commit -m on-main\ngit merge f');
    const out = last(s, 'git log --oneline --graph').split('\n').map((l) => l.replace(/[0-9a-f]{7}/, 'ID'));
    expect(out).toEqual(['*   ID (HEAD -> main) Merge branch \'f\'', '|\\', '* | ID on-main', '| * ID (f) on-f', '|/', '* ID base']);
  });

  it('a linear history is a column of stars', () => {
    const s = fresh('echo 1 > a\ngit add a\ngit commit -m one\necho 2 > a\ngit commit -am two');
    const out = last(s, 'git log --oneline --graph').split('\n').map((l) => l.replace(/[0-9a-f]{7}/, 'ID'));
    expect(out).toEqual(['* ID (HEAD -> main) two', '* ID one']);
  });
});

describe('errors', () => {
  it('commands outside a repository', () => {
    const s = createSession();
    expect(fails(s, 'git status')).toContain('not a git repository');
    expect(fails(s, 'git frobnicate')).toContain("is not a git command");
    expect(fails(s, 'git blame x')).toContain('does not implement');
    expect(fails(s, 'banana')).toContain('command not found');
  });
  it('&& stops at the first failure, ; does not', () => {
    const s = fresh('echo 1 > a\ngit add a\ngit commit -m c1');
    sh(s, 'git switch nope && echo hi > should-not-exist');
    expect(s.repo.worktree['should-not-exist']).toBeUndefined();
    sh(s, 'git switch nope ; echo hi > exists');
    expect(s.repo.worktree.exists).toBe('hi\n');
  });
});
