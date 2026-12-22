import { describe, expect, it } from 'vitest';
import { createSession, execute, runSetup, scriptLines } from './shell';
import { currentBranch, headId, type Session } from './model';
import { SCENARIOS } from './scenarios';

const fresh = (setup = ''): Session => {
  const s = createSession();
  runSetup(s, ['git init', 'git config user.name Adir', 'git config user.email adir@example.com', ...scriptLines(setup)]);
  return s;
};
const out = (s: Session, line: string): string => {
  const r = execute(s, line);
  expect(r.ok, `"${line}" failed: ${r.out}`).toBe(true);
  return r.out;
};
const fails = (s: Session, line: string): string => {
  const r = execute(s, line);
  expect(r.ok, `expected "${line}" to fail`).toBe(false);
  return r.out;
};

const BASE = 'echo "hello" > a.txt\nmkdir src\necho "x = 1" > src/m.py\ngit add a.txt src/m.py\ngit commit -m "first"';

describe('plumbing: objects', () => {
  it('hash-object gives the real Git blob id', () => {
    const s = fresh('echo "hello" > a.txt');
    // `echo hello | git hash-object --stdin` in real Git
    expect(out(s, 'git hash-object a.txt')).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });

  it('hash-object reads a pipe with --stdin and leaves no file behind; other pipes still explain themselves', () => {
    const s = fresh('');
    expect(out(s, 'echo "hello" | git hash-object --stdin')).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
    expect(out(s, 'ls -a')).toBe('');
    expect(fails(s, 'git log | cat')).toContain('pipes (|) are not available');
  });

  it('cat-file shows the type, the size and the content of a commit, a tree and a blob', () => {
    const s = fresh(BASE);
    expect(out(s, 'git cat-file -t HEAD')).toBe('commit');
    expect(out(s, 'git cat-file -t HEAD^{tree}')).toBe('tree');
    expect(out(s, 'git cat-file -t HEAD:a.txt')).toBe('blob');
    expect(out(s, 'git cat-file -p HEAD:a.txt')).toBe('hello');
    expect(out(s, 'git cat-file -s HEAD:a.txt')).toBe('6');
    const commit = out(s, 'git cat-file -p HEAD');
    expect(commit).toMatch(/^tree [0-9a-f]{40}\nauthor Adir <adir@example.com> \d+ \+0000\ncommitter .*\n\nfirst$/);
    const tree = out(s, 'git cat-file -p HEAD^{tree}');
    expect(tree).toContain('100644 blob ce013625030ba8dba906f756967f9e9ca394464a\ta.txt');
    expect(tree).toMatch(/040000 tree [0-9a-f]{40}\tsrc/);
    // a tree id taken from the output can be looked up again
    const treeId = /tree ([0-9a-f]{40})\tsrc/.exec(tree)?.[1] as string;
    expect(out(s, `git cat-file -p ${treeId}`)).toContain('m.py');
    expect(fails(s, 'git cat-file -t nothing')).toContain('Not a valid object name');
  });

  it('ls-tree lists one level or everything with -r', () => {
    const s = fresh(BASE);
    expect(out(s, 'git ls-tree --name-only HEAD')).toBe('a.txt\nsrc');
    expect(out(s, 'git ls-tree -r --name-only HEAD')).toBe('a.txt\nsrc/m.py');
  });

  it('builds a commit by hand with hash-object, write-tree, commit-tree and update-ref', () => {
    const s = fresh('echo "v1" > f.txt\ngit add f.txt\ngit commit -m "base"\necho "v2" > f.txt\ngit add f.txt');
    const tree = out(s, 'git write-tree');
    expect(tree).toMatch(/^[0-9a-f]{40}$/);
    const id = out(s, `git commit-tree ${tree} -p HEAD -m "by hand"`);
    // nothing moved yet: the branch still points at "base"
    expect(out(s, 'git log --format=%s')).toBe('base');
    out(s, `git update-ref refs/heads/main ${id}`);
    expect(out(s, 'git log --format=%s')).toBe('by hand\nbase');
    expect(out(s, 'git cat-file -p HEAD')).toContain('parent ');
  });

  it('update-ref creates and deletes branches and lightweight tags; symbolic-ref moves HEAD only', () => {
    const s = fresh(BASE);
    const id = headId(s.repo) as string;
    out(s, `git update-ref refs/heads/rescue ${id}`);
    out(s, `git update-ref refs/tags/v1 ${id}`);
    expect(s.repo.branches.rescue).toBe(id);
    expect(s.repo.tags.v1?.target).toBe(id);
    out(s, 'git update-ref -d refs/heads/rescue');
    expect(s.repo.branches.rescue).toBeUndefined();
    fails(s, 'git update-ref -d refs/heads/main');
    expect(out(s, 'git symbolic-ref HEAD')).toBe('refs/heads/main');
    out(s, 'git symbolic-ref HEAD refs/heads/other');
    expect(currentBranch(s.repo)).toBe('other');
  });

  it('rev-list counts commits', () => {
    const s = fresh(`${BASE}\necho 2 > b.txt\ngit add b.txt\ngit commit -m second`);
    expect(out(s, 'git rev-list --count HEAD')).toBe('2');
    expect(out(s, 'git rev-list HEAD~1..HEAD').split('\n')).toHaveLength(1);
  });
});

describe('plumbing: recovery and housekeeping', () => {
  const lost = `${BASE}\necho 2 > b.txt\ngit add b.txt\ngit commit -m lost\ngit reset --hard HEAD~1`;

  it('fsck sees a dangling commit only when reflogs are ignored; gc keeps it by default', () => {
    const s = fresh(lost);
    expect(out(s, 'git fsck')).not.toContain('dangling commit');
    expect(out(s, 'git fsck --no-reflogs')).toMatch(/dangling commit [0-9a-f]{40}/);
    out(s, 'git gc');
    expect(out(s, 'git fsck --no-reflogs')).toMatch(/dangling commit/);
  });

  it('expiring the reflog and pruning removes the commit for good', () => {
    const s = fresh(lost);
    const dangling = /dangling commit ([0-9a-f]{40})/.exec(out(s, 'git fsck --no-reflogs'))?.[1] as string;
    out(s, 'git reflog expire --expire=now --expire-unreachable=now --all');
    out(s, 'git gc --prune=now');
    expect(s.repo.commits[dangling]).toBeUndefined();
    expect(out(s, 'git fsck --no-reflogs')).not.toContain('dangling');
  });

  it('gc --prune=now alone does not remove a commit the reflog still names', () => {
    const s = fresh(lost);
    const dangling = /dangling commit ([0-9a-f]{40})/.exec(out(s, 'git fsck --no-reflogs'))?.[1] as string;
    out(s, 'git gc --prune=now');
    expect(s.repo.commits[dangling]).toBeDefined();
  });

  it('log -S finds the commit that added a string', () => {
    const s = fresh('echo "rate = 1" > c.py\ngit add c.py\ngit commit -m one\necho "rate = 2" > c.py\ngit commit -am two\necho "other = 1" >> c.py\ngit commit -am three');
    expect(out(s, 'git log -S"other" --format=%s')).toBe('three');
    expect(out(s, 'git log -S"rate = 2" --format=%s')).toBe('two');
  });
});

describe('push of tags', () => {
  const remote = (): Session => {
    const s = createSession();
    runSetup(s, SCENARIOS['git-sandbox-remote']!.setup);
    return s;
  };

  it('pushes a tag by name as a tag, not as a branch, and refuses to move it without --force', () => {
    const s = remote();
    out(s, 'git tag -a v1.0.0 -m "Release"');
    expect(out(s, 'git push origin v1.0.0')).toContain('* [new tag]         v1.0.0 -> v1.0.0');
    expect(out(s, 'git branch -a')).not.toContain('v1.0.0');
    expect(out(s, 'git push origin v1.0.0')).toBe('Everything up-to-date');
    out(s, 'git tag -f -a v1.0.0 -m "Moved"');
    expect(fails(s, 'git push origin v1.0.0')).toContain('(already exists)');
    expect(out(s, 'git push --force origin v1.0.0')).toContain('(forced update)');
  });

  it('deletes a remote tag', () => {
    const s = remote();
    out(s, 'git tag v2');
    out(s, 'git push origin v2');
    expect(out(s, 'git push origin --delete v2')).toContain('- [deleted]         v2');
    expect(out(s, 'git push origin v2')).toContain('[new tag]');
  });
});
