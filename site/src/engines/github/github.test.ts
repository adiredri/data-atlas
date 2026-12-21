import { describe, expect, it } from 'vitest';
import { createSession, execute, runSetup, scriptLines } from '../git';
import type { Session } from '../git';
import { gradeGithub, validateWorkflow, validateDependabot } from './index';
import { parseYaml, toJs } from './yaml';
import { evalExpr, analyse, type ExprEnv } from './expr';
import { globMatch, filterMatch, ownersPatternMatches } from './glob';
import { SCENARIOS, put } from './scenarios';

const fresh = (setup: string[] = ['@repo commissions']): Session => {
  const s = createSession();
  runSetup(s, setup);
  return s;
};
const sh = (s: Session, lines: string) => {
  let last = { out: '', ok: true };
  for (const l of scriptLines(lines)) last = execute(s, l);
  return last;
};
const out = (s: Session, line: string) => execute(s, line).out;
const fails = (s: Session, line: string) => {
  const r = execute(s, line);
  expect(r.ok, `${line} should fail but printed: ${r.out}`).toBe(false);
  return r.out;
};
const hub = (s: Session) => s.remotes.origin!.hub!;
const branchWith = (s: Session, name: string, file: string, text: string, msg: string) => {
  sh(s, `git switch -c ${name}`);
  runSetup(s, [put(file, text)]);
  sh(s, `git add .\ngit commit -m "${msg}"\ngit push -u origin ${name}`);
};

describe('yaml', () => {
  it('reads maps, lists, block scalars and flow collections', () => {
    const r = parseYaml('name: CI\non: [push, pull_request]\njobs:\n  a:\n    steps:\n      - run: |\n          echo 1\n          echo 2\n      - uses: x/y@v1\n        with: { k: v }\n');
    expect(r.errors).toEqual([]);
    expect(toJs(r.root!)).toEqual({ name: 'CI', on: ['push', 'pull_request'], jobs: { a: { steps: [{ run: 'echo 1\necho 2\n' }, { uses: 'x/y@v1', with: { k: 'v' } }] } } });
  });
  it('reports the errors real parsers report', () => {
    expect(parseYaml('a: 1\na: 2\n').errors[0]?.message).toMatch(/duplicate/);
    expect(parseYaml('run: echo "a: b"\n').errors[0]?.message).toMatch(/mapping values/);
    expect(parseYaml('a:\n\t- x\n').errors[0]?.message).toMatch(/tab/);
    expect(parseYaml('a: "open\n').errors[0]?.message).toMatch(/unterminated/);
  });
  it('keeps the unquoted version 3.10 recognisable', () => {
    const r = parseYaml('v: 3.10\nw: "3.10"\n');
    expect(toJs(r.root!)).toEqual({ v: 3.1, w: '3.10' });
  });
});

describe('expressions and globs', () => {
  const env: ExprEnv = { vars: { github: { ref: 'refs/heads/main', event_name: 'push' }, needs: { build: { result: 'success' } } }, success: () => true, failure: () => false, cancelled: () => false, hashFiles: () => 'abc' };
  it('evaluates conditions', () => {
    expect(evalExpr("github.ref == 'refs/heads/main' && github.event_name != 'pull_request'", env)).toBe(true);
    expect(evalExpr("contains(github.ref, 'MAIN')", env)).toBe(true);
    expect(evalExpr("needs.build.result == 'success'", env)).toBe(true);
    expect(evalExpr("format('{0}-{1}', 'a', hashFiles('x'))", env)).toBe('a-abc');
  });
  it('analyses expressions for the linter', () => {
    expect(analyse('github.ref ==').error).toBeTruthy();
    expect(analyse('secrets.X && foo.bar').roots).toEqual(['secrets', 'foo']);
  });
  it('matches filters and CODEOWNERS patterns', () => {
    expect(globMatch('release/**', 'release/1.0/x')).toBe(true);
    expect(globMatch('feature/*', 'feature/a/b')).toBe(false);
    expect(filterMatch(['**', '!docs/**'], 'docs/a.md')).toBe(false);
    expect(ownersPatternMatches('/src/', 'src/a/b.py')).toBe(true);
    expect(ownersPatternMatches('*.sql', 'a/b/c.sql')).toBe(true);
    expect(ownersPatternMatches('/docs/*', 'docs/a/b.md')).toBe(false);
  });
});

describe('workflow validator', () => {
  const ok = 'name: x\non: push\npermissions:\n  contents: read\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: echo hi\n';
  const rules = (t: string, files = {}) => validateWorkflow(t, { files }).map((d) => `${d.severity}:${d.rule}`);
  it('accepts a sound workflow', () => expect(validateWorkflow(ok)).toEqual([]));
  it('finds structure errors with line numbers', () => {
    const d = validateWorkflow('on: push\njobs:\n  a:\n    steps:\n      - run: x\n        uses: actions/checkout@v4\n');
    expect(d.map((x) => x.rule)).toEqual(expect.arrayContaining(['runs-on', 'step-kind']));
    expect(d.find((x) => x.rule === 'step-kind')?.line).toBe(5);
  });
  it('checks needs, cycles and unknown triggers', () => {
    expect(rules(ok.replace('runs-on: ubuntu-latest', 'runs-on: ubuntu-latest\n    needs: ghost'))).toContain('error:needs-unknown');
    const cyc = 'on: push\njobs:\n  a:\n    runs-on: x\n    needs: b\n    steps:\n      - run: x\n  b:\n    runs-on: x\n    needs: a\n    steps:\n      - run: x\n';
    expect(rules(cyc)).toContain('error:needs-cycle');
    expect(rules('on: pull-request\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: x\n')).toContain('error:trigger');
  });
  it('flags the security and typo habits', () => {
    expect(rules(ok.replace('echo hi', 'echo ${{ github.event.pull_request.title }}'))).toContain('warning:script-injection');
    expect(rules(ok.replace('echo hi', 'curl -H ${{ secrets.TOKEN }} x'))).toContain('warning:secret-in-run');
    expect(rules(ok.replace('actions/checkout@v4', 'actions/checkout@main'))).toContain('warning:unpinned-action');
    expect(rules(ok.replace('actions/checkout@v4', 'actions/upload-artifact@v3'))).toContain('error:deprecated-action');
    expect(rules(ok.replace('- run: echo hi', '- uses: actions/setup-python@v5\n        with:\n          python-version: 3.10'))).toContain('warning:version-number');
    expect(rules(ok.replace('runs-on: ubuntu-latest', 'runs-on: ubuntu-lastest'))).toContain('warning:runner-label');
    expect(rules(ok.replace('on: push', 'on:\n  schedule:\n    - cron: "61 * * * *"'))).toContain('error:cron');
  });
  it('checks expression contexts', () => {
    expect(rules(ok.replace('- run: echo hi', '- run: echo hi\n        if: secrets.X == 1'))).toContain('error:secrets-in-if');
    expect(rules(ok.replace('- run: echo hi', '- run: echo ${{ steps.nope.outputs.x }}'))).toContain('error:step-output');
    expect(rules(ok.replace('- run: echo hi', '- run: echo ${{ matrix.os }}'))).toContain('error:matrix-key');
    expect(rules(ok.replace('- run: echo hi', '- run: echo ${{ github.ref == }}'))).toContain('error:expression');
  });
  it('checks reusable workflows against the file', () => {
    const caller = 'on: push\njobs:\n  call:\n    uses: ./.github/workflows/build.yml\n';
    const callee = 'on:\n  workflow_call:\n    inputs:\n      env:\n        type: string\n        required: true\njobs:\n  b:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n';
    expect(rules(caller, { '.github/workflows/build.yml': callee })).toContain('error:reusable');
    expect(rules(caller, {})).toContain('error:reusable');
    expect(rules(`${caller}    with:\n      env: dev\n`, { '.github/workflows/build.yml': callee }).filter((r) => r.startsWith('error'))).toEqual([]);
  });
  it('validates dependabot.yml', () => {
    expect(validateDependabot('version: 2\nupdates:\n  - package-ecosystem: pip\n    directory: /\n    schedule:\n      interval: weekly\n')).toEqual([]);
    expect(validateDependabot('version: 2\nupdates:\n  - package-ecosystem: pipp\n    schedule:\n      interval: sometimes\n').length).toBeGreaterThan(1);
  });
});

describe('pull requests', () => {
  it('opens, checks and squash-merges a pull request', () => {
    const s = fresh();
    branchWith(s, 'feature/fee', 'src/fee.py', 'FEE = 1', 'Add fee');
    expect(out(s, 'gh pr create --title "Add fee" --body "Closes #7" --label nope')).toContain('could not add label');
    const url = out(s, 'gh pr create --title "Add fee" --body "why"');
    expect(url).toBe('https://github.com/acme/project/pull/1');
    expect(out(s, 'gh pr checks 1')).toMatch(/test\tpass/);
    expect(fails(s, 'gh pr create --title "again"')).toContain('already exists');
    expect(out(s, 'gh pr merge 1 --squash --delete-branch')).toContain('Squashed and merged pull request #1');
    const o = s.remotes.origin!;
    expect(o.prs[0]!.state).toBe('merged');
    expect(o.branches['feature/fee']).toBeUndefined();
    expect(gradeGithub(s, [{ type: 'pr_merge_method', title: 'Add fee', method: 'squash' }, { type: 'remote_log', branch: 'main', messages: ['Add fee (#1)', 'Initial commit'] }]).passed).toBe(true);
  });
  it('merge and rebase methods shape the history differently', () => {
    const s = fresh();
    branchWith(s, 'a', 'a.txt', 'a', 'Add a');
    sh(s, 'echo a2 >> a.txt\ngit commit -am "Extend a"\ngit push');
    sh(s, 'gh pr create --title "A" --body x');
    expect(fails(s, 'gh pr merge 1')).toContain('--merge, --rebase, or --squash required');
    sh(s, 'gh pr merge 1 --rebase');
    const o = s.remotes.origin!;
    const log = (ref: string) => gradeGithub(s, [{ type: 'remote_log', branch: ref, messages: ['Extend a', 'Add a', 'Initial commit'] }]).passed;
    expect(log('main')).toBe(true);
    expect(o.prs[0]!.method).toBe('rebase');
    sh(s, 'git switch main\ngit pull');
    branchWith(s, 'b', 'b.txt', 'b', 'Add b');
    sh(s, 'gh pr create --title "B" --body x\ngh pr merge 2 --merge');
    expect(gradeGithub(s, [{ type: 'pr_merge_method', title: 'B', method: 'merge' }, { type: 'parents', ref: 'origin/main', count: 2 }]).passed).toBe(false); // remote tracking ref is stale until fetch
    sh(s, 'git fetch');
    expect(gradeGithub(s, [{ type: 'parents', ref: 'origin/main', count: 2 }]).passed).toBe(true);
  });
  it('refuses to merge a pull request with conflicts', () => {
    const s = fresh();
    branchWith(s, 'a', 'src/commissions.py', 'RATE = 0.2', 'Change rate in a');
    sh(s, 'git switch main');
    runSetup(s, ['@origin git switch main', put('src/commissions.py', 'RATE = 0.3', '@origin '), '@origin git commit -am "Change rate on main"']);
    sh(s, 'gh pr create --head a --title "Rate" --body x');
    expect(fails(s, 'gh pr merge 1 --merge')).toMatch(/conflicts/);
  });
  it('closes issues named in the description when it merges into the default branch', () => {
    const s = fresh();
    sh(s, 'gh label create bug --color f00');
    expect(out(s, 'gh issue create --title "Rate wrong" --label bug')).toContain('/issues/1');
    branchWith(s, 'fix', 'src/commissions.py', 'RATE = 0.11', 'Fix rate');
    sh(s, 'gh pr create --title "Fix rate" --body "Fixes #1"');
    expect(hub(s).issues[0]!.state).toBe('open');
    sh(s, 'gh pr merge 2 --squash');
    expect(gradeGithub(s, [{ type: 'issue_state', title: 'Rate wrong', state: 'closed' }, { type: 'issue_closed_by', number: 1, pr_title: 'Fix rate' }]).passed).toBe(true);
  });
  it('drafts cannot merge until ready; reviewers must not be the author', () => {
    const s = fresh();
    branchWith(s, 'a', 'a.txt', 'a', 'Add a');
    sh(s, 'gh pr create --title "A" --body x --draft');
    expect(fails(s, 'gh pr merge 1 --squash')).toContain('draft');
    sh(s, 'gh pr ready 1');
    expect(fails(s, 'gh pr review 1 --approve')).toContain('your own pull request');
    expect(fails(s, 'gh pr review 1 --request-changes')).toContain('body cannot be blank');
  });
});

describe('branch protection and the merge gate', () => {
  const protectedRepo = () => {
    const s = fresh();
    runSetup(s, ['@actor You gh sim protect main --approvals 1 --checks test,lint --dismiss-stale', '@actor You gh sim role You write']);
    return s;
  };
  it('rejects direct pushes, deletions and force pushes', () => {
    const s = protectedRepo();
    sh(s, 'echo x >> README.md\ngit commit -am "direct"');
    expect(fails(s, 'git push')).toContain('GH006');
    expect(fails(s, 'git push origin :main')).toContain('Cannot delete');
    expect(fails(s, 'git push --force')).toContain('GH006');
  });
  it('needs approval from someone else and green checks, then merges', () => {
    const s = protectedRepo();
    branchWith(s, 'a', 'a.txt', 'a', 'Add a');
    sh(s, 'gh pr create --title "A" --body x');
    const blocked = fails(s, 'gh pr merge 1 --squash');
    expect(blocked).toContain('approving review');
    runSetup(s, ['@actor Dana gh pr review 1 --approve']);
    expect(out(s, 'gh pr merge 1 --squash')).toContain('Squashed and merged');
  });
  it('a failing required check blocks the merge; fixing it pushes a new run', () => {
    const s = protectedRepo();
    branchWith(s, 'a', 'tests/test_x.py', 'def test_x():\n    assert False', 'Add failing test');
    sh(s, 'gh pr create --title "A" --body x');
    runSetup(s, ['@actor Dana gh pr review 1 --approve']);
    expect(fails(s, 'gh pr merge 1 --squash')).toContain('Required status check "test" is failing');
    expect(fails(s, 'gh pr checks 1')).toContain('fail');
    runSetup(s, [put('tests/test_x.py', 'def test_x():\n    assert True')]);
    sh(s, 'git commit -am "Fix test"\ngit push');
    // the new commit makes the old approval stale
    expect(fails(s, 'gh pr merge 1 --squash')).toContain('approving review');
    runSetup(s, ['@actor Dana gh pr review 1 --approve']);
    expect(out(s, 'gh pr merge 1 --squash')).toContain('merged pull request #1');
  });
  it('auto-merge waits for the gate and merges by itself', () => {
    const s = protectedRepo();
    branchWith(s, 'a', 'a.txt', 'a', 'Add a');
    sh(s, 'gh pr create --title "A" --body x');
    expect(out(s, 'gh pr merge 1 --squash --auto')).toContain('automatically merged');
    expect(s.remotes.origin!.prs[0]!.state).toBe('open');
    runSetup(s, ['@actor Dana gh pr review 1 --approve']);
    expect(s.remotes.origin!.prs[0]!.state).toBe('merged');
  });
  it('code owners must approve when the rule asks; teams count', () => {
    const s = fresh();
    runSetup(s, [put('.github/CODEOWNERS', '/src/ @acme/data-team', '@origin '), '@origin git add .', '@origin git commit -m "Owners"', 'git pull', '@actor You gh sim team data-team Noa', '@actor You gh sim protect main --codeowners']);
    branchWith(s, 'a', 'src/a.py', 'x = 1', 'Touch src');
    sh(s, 'gh pr create --title "A" --body x');
    expect(out(s, 'gh pr view 1')).toContain('reviewers: acme/data-team');
    expect(fails(s, 'gh pr merge 1 --merge')).toContain('code owners');
    runSetup(s, ['@actor Dana gh pr review 1 --approve']);
    expect(fails(s, 'gh pr merge 1 --merge')).toContain('code owners');
    runSetup(s, ['@actor Noa gh pr review 1 --approve']);
    expect(out(s, 'gh pr merge 1 --merge')).toContain('Merged pull request');
  });
  it('--admin bypasses unless admins are enforced; linear history refuses merge commits', () => {
    const s = fresh();
    runSetup(s, ['@actor You gh sim protect main --approvals 1 --linear']);
    branchWith(s, 'a', 'a.txt', 'a', 'Add a');
    sh(s, 'gh pr create --title "A" --body x');
    expect(out(s, 'gh pr merge 1 --squash --admin')).toContain('bypassing');
    const s3 = fresh();
    runSetup(s3, ['@actor You gh sim protect main --linear', '@actor You gh sim role You write']);
    branchWith(s3, 'a', 'a.txt', 'a', 'Add a');
    sh(s3, 'gh pr create --title "A" --body x');
    expect(fails(s3, 'gh pr merge 1 --merge')).toContain('linear history');
    expect(out(s3, 'gh pr merge 1 --rebase')).toContain('Rebased and merged');
    const s2 = fresh();
    runSetup(s2, ['@actor You gh sim protect main --approvals 1 --enforce-admins']);
    branchWith(s2, 'a', 'a.txt', 'a', 'Add a');
    sh(s2, 'gh pr create --title "A" --body x');
    expect(fails(s2, 'gh pr merge 1 --squash --admin')).toContain('applies to administrators too');
  });
  it('strict mode asks for an up-to-date branch', () => {
    const s = fresh();
    runSetup(s, ['@actor You gh sim protect main --strict']);
    branchWith(s, 'a', 'a.txt', 'a', 'Add a');
    sh(s, 'gh pr create --title "A" --body x');
    runSetup(s, ['@origin git switch main', put('other.txt', 'o', '@origin '), '@origin git add .', '@origin git commit -m "Move main"']);
    expect(fails(s, 'gh pr merge 1 --squash')).toContain('out-of-date');
    sh(s, 'git fetch\ngit merge origin/main\ngit push');
    expect(out(s, 'gh pr merge 1 --squash')).toContain('Squashed');
  });
});

describe('actions', () => {
  it('runs push and pull_request workflows and reports checks', () => {
    const s = fresh();
    expect(out(s, 'gh run list')).toContain('push');
    branchWith(s, 'a', 'a.txt', 'a', 'Add a');
    expect(gradeGithub(s, [{ type: 'run', workflow: 'ci.yml', branch: 'a', event: 'push', count: 0 }]).passed).toBe(true); // push filter is main only
    sh(s, 'gh pr create --title "A" --body x');
    expect(gradeGithub(s, [{ type: 'run_job', workflow: 'ci.yml', event: 'pull_request', job: 'test', conclusion: 'success' }]).passed).toBe(true);
  });
  it('fails test and lint jobs by the documented rules', () => {
    const s = fresh();
    branchWith(s, 'a', 'src/x.py', 'x = 1   ', 'Trailing spaces');
    sh(s, 'gh pr create --title "A" --body x');
    const v = out(s, 'gh run view 2');
    expect(v).toMatch(/X lint/);
    expect(v).toContain('W291 trailing whitespace');
    expect(gradeGithub(s, [{ type: 'pr_checks', title: 'A', check: 'lint', status: 'failure' }, { type: 'pr_checks', title: 'A', check: 'test', status: 'success' }]).passed).toBe(true);
  });
  it('caches dependencies: miss first, hit after', () => {
    const s = fresh();
    sh(s, 'git switch -c a\necho 1 > a.txt\ngit add .\ngit commit -m "a"\ngit push -u origin a\ngh pr create --title "A" --body x');
    runSetup(s, ['@actor You gh workflow list']);
    sh(s, 'echo 2 >> a.txt\ngit commit -am "again"\ngit push');
    expect(gradeGithub(s, [{ type: 'run_log', workflow: 'ci.yml', event: 'pull_request', text: 'Cache hit for', present: true }]).passed).toBe(true);
    expect(gradeGithub(s, [{ type: 'actions_cache', prefix: 'setup-python-Linux-pip-' }]).passed).toBe(true);
  });
  it('a changed requirements file misses the exact cache but restores partially', () => {
    const s = fresh();
    sh(s, 'git switch -c a\necho "numpy==1.26.0" >> requirements.txt\ngit commit -am "dep"\ngit push -u origin a\ngh pr create --title "A" --body x');
    expect(gradeGithub(s, [{ type: 'run_log', workflow: 'ci.yml', event: 'pull_request', text: 'Cache hit for restore-key', present: true }]).passed).toBe(true);
  });
  it('a broken workflow file is a failed run, not silence', () => {
    const s = fresh();
    sh(s, 'git switch -c a');
    runSetup(s, [put('.github/workflows/bad.yml', 'on: push\njobs:\n  a:\n    steps:\n      - run: x')]);
    sh(s, 'git add .\ngit commit -m "bad"\ngit push -u origin a');
    fails(s, 'actionlint');
    expect(out(s, 'gh run list')).toContain('X\tfailure\tbad'); // the broken file shows up as a failed run
    expect(out(s, 'gh run view 2')).toContain('Invalid workflow file');
  });
  it('needs, matrix, if and outputs behave', () => {
    const wf = `name: Flow
on: push
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      v: \${{ steps.ver.outputs.v }}
    steps:
      - id: ver
        run: echo "v=1.2" >> $GITHUB_OUTPUT
  test:
    needs: build
    runs-on: ubuntu-latest
    strategy:
      matrix:
        py: ['3.10', '3.11']
        os: [ubuntu-latest]
        include:
          - py: '3.12'
            os: ubuntu-latest
    steps:
      - run: echo \${{ needs.build.outputs.v }} \${{ matrix.py }}
  never:
    needs: test
    if: github.ref == 'refs/heads/nope'
    runs-on: ubuntu-latest
    steps:
      - run: echo
  always-report:
    needs: [test, never]
    if: always()
    runs-on: ubuntu-latest
    steps:
      - run: echo done`;
    const s = fresh(['@repo commissions', put('.github/workflows/flow.yml', wf), 'git add .', 'git commit -m "flow"', 'git push']);
    const names = hub(s).runs.find((r) => r.workflow === 'Flow')!.jobs.map((j) => `${j.name}=${j.conclusion}`);
    expect(names).toEqual(['build=success', 'test (3.10, ubuntu-latest)=success', 'test (3.11, ubuntu-latest)=success', 'test (3.12, ubuntu-latest)=success', 'never=skipped', 'always-report=success']);
  });
  it('fail-fast cancels the rest of the matrix', () => {
    const wf = 'on: push\npermissions:\n  contents: read\njobs:\n  t:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        n: [1, 2, 3]\n    steps:\n      - run: exit 1\n';
    const s = fresh(['@repo commissions', put('.github/workflows/m.yml', wf), 'git add .', 'git commit -m "m"', 'git push']);
    expect(hub(s).runs.at(-1)!.jobs.map((j) => j.conclusion)).toEqual(['failure', 'cancelled', 'cancelled']);
  });
  it('secrets: missing secret fails the deploy; environment reviewers gate it', () => {
    const s = fresh(SCENARIOS['github-actions']!.setup);
    expect(out(s, 'gh workflow run deploy.yml -f target=prod')).toContain('run 3');
    expect(out(s, 'gh run view 3')).toContain('Waiting for review');
    expect(out(s, 'gh sim approve 3')).toContain('approved the deployment');
    expect(out(s, 'gh run view 3')).toContain('DATABRICKS_TOKEN is empty');
    sh(s, 'gh secret set DATABRICKS_TOKEN --body abc\ngh workflow run deploy.yml -f target=prod');
    sh(s, 'gh sim approve 4');
    expect(gradeGithub(s, [{ type: 'run', workflow: 'deploy.yml', conclusion: 'success' }]).passed).toBe(true);
    expect(fails(s, 'gh workflow run ci.yml')).toContain('workflow_dispatch');
  });
  it('a deployment branch rule fails the job outright', () => {
    const s = fresh(SCENARIOS['github-actions']!.setup);
    sh(s, 'gh sim env production --reviewer You --branch release/*\ngh secret set DATABRICKS_TOKEN --body x\ngh workflow run deploy.yml -f target=prod');
    expect(out(s, 'gh run view 3')).toContain('not allowed to deploy to production');
  });
  it('reusable workflows run inline and need their secrets', () => {
    const callee = 'name: Build\non:\n  workflow_call:\n    inputs:\n      env:\n        type: string\n        required: true\n    secrets:\n      TOKEN:\n        required: true\npermissions:\n  contents: read\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo \\"$TOKEN\\"\n        env:\n          TOKEN: ${{ secrets.TOKEN }}\n';
    const caller = (sec: string) => `name: Release\non: push\npermissions:\n  contents: read\njobs:\n  call:\n    uses: ./.github/workflows/build.yml\n    with:\n      env: prod\n${sec}`;
    const s = fresh(['@repo commissions', put('.github/workflows/build.yml', callee.replace(/\\"/g, '')), put('.github/workflows/release.yml', caller('    secrets: inherit\n')), 'git add .', 'git commit -m "r"', 'git push']);
    expect(hub(s).runs.find((r) => r.workflow === 'Release')!.jobs.map((j) => j.name)).toEqual(['call / build']);
    expect(validateWorkflow(caller(''), { files: { '.github/workflows/build.yml': callee } }).map((d) => d.rule)).toContain('reusable');
  });
  it('a release triggers on: release and push tags', () => {
    const wf = 'name: Publish\non:\n  release:\n    types: [published]\npermissions:\n  contents: read\njobs:\n  p:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo publish ${{ github.event.release.tag_name }}\n';
    const s = fresh(['@repo commissions', put('.github/workflows/publish.yml', wf), 'git add .', 'git commit -m "p"', 'git push']);
    expect(out(s, 'gh release create v1.0.0 --title "First" --generate-notes')).toContain('/releases/tag/v1.0.0');
    expect(gradeGithub(s, [{ type: 'release', tag: 'v1.0.0', title: 'First', points_to: 'p' }, { type: 'run', workflow: 'publish.yml', event: 'release', conclusion: 'success' }, { type: 'tag', name: 'v1.0.0' }]).items.map((i) => i.ok)).toEqual([true, true, false]); // `tag` is a local-repo check
    sh(s, 'git fetch --tags');
    expect(fails(s, 'gh release create v1.0.0')).toContain('already exists');
  });
  it('a dependabot-style bump opens a labelled pull request without secrets', () => {
    const s = fresh();
    sh(s, 'gh sim dependabot requests 2.31.0 2.32.0');
    expect(out(s, 'gh pr view 1')).toContain('dependabot[bot] wants to merge');
    expect(gradeGithub(s, [{ type: 'pr_label', title: 'Bump requests from 2.31.0 to 2.32.0', label: 'dependencies' }, { type: 'remote_file', branch: 'dependabot/pip/requests-2.32.0', path: 'requirements.txt', contains: ['requests==2.32.0'] }]).passed).toBe(true);
  });
});

describe('github grading', () => {
  it('falls back to git checks and never matches by commit id', () => {
    const s = fresh();
    const v = gradeGithub(s, [{ type: 'protection', branch: 'main', approvals: 1 }, { type: 'remote_log', branch: 'main', messages: ['Initial commit'] }]);
    expect(v.items.map((i) => i.ok)).toEqual([false, true]);
    runSetup(s, ['@actor You gh sim protect main --approvals 2 --checks test']);
    expect(gradeGithub(s, [{ type: 'protection', branch: 'main', approvals: 2, requirePr: true, checks: ['test'] }]).passed).toBe(true);
  });
});

describe('review E2e: behaviour of the real GitHub', () => {
  const wfRun = (wf: string, setup: string[] = []) => fresh(['@repo commissions', put('.github/workflows/w.yml', wf), ...setup, 'git add .', 'git commit -m "w"', 'git push']);
  const head = 'on: push\npermissions:\n  contents: read\njobs:\n';
  it('a job that needs a deployment waiting for approval does not run before the approval', () => {
    const wf = `name: Gate\n${head}  deploy:\n    runs-on: ubuntu-latest\n    environment: production\n    steps:\n      - run: echo deploy\n  smoke:\n    needs: deploy\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo smoke\n`;
    const s = fresh(['@repo commissions', '@actor You gh sim env production --reviewer You', put('.github/workflows/w.yml', wf), 'git add .', 'git commit -m "w"', 'git push']);
    const run = hub(s).runs.find((r) => r.workflow === 'Gate')!;
    expect(run.jobs.map((j) => `${j.id}=${j.conclusion}`)).toEqual(['deploy=waiting', 'smoke=waiting']);
    sh(s, `gh sim approve ${run.id}`);
    expect(run.jobs.map((j) => `${j.id}=${j.conclusion}`)).toEqual(['deploy=success', 'smoke=success']);
  });
  it('secrets: inherit hands the repository secrets to a reusable workflow', () => {
    const callee = 'name: Callee\non:\n  workflow_call:\npermissions:\n  contents: read\njobs:\n  d:\n    runs-on: ubuntu-latest\n    steps:\n      - run: databricks bundle deploy\n        env:\n          TOKEN: ${{ secrets.TOKEN }}\n      - uses: actions/checkout@v4\n'.replace('      - run: databricks bundle deploy\n        env:\n          TOKEN: ${{ secrets.TOKEN }}\n      - uses: actions/checkout@v4\n', '      - uses: actions/checkout@v4\n      - run: databricks bundle deploy\n        env:\n          TOKEN: ${{ secrets.TOKEN }}\n');
    const call = (sec: string) => `name: Caller\n${head}  call:\n    uses: ./.github/workflows/callee.yml\n${sec}`;
    const go = (sec: string) => hub(wfRun(call(sec), ['gh secret set TOKEN --body x', put('.github/workflows/callee.yml', callee)])).runs.find((r) => r.workflow === 'Caller')!.conclusion;
    expect(go('    secrets: inherit\n')).toBe('success');
    expect(go('    secrets:\n      TOKEN: ${{ secrets.TOKEN }}\n')).toBe('success');
    expect(go('')).toBe('failure');
  });
  it('an include entry without a matrix key extends every combination', () => {
    const wf = `name: M\n${head}  t:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        n: [1, 2]\n        include:\n          - color: green\n    steps:\n      - run: echo hi\n`;
    expect(hub(wfRun(wf)).runs.find((r) => r.workflow === 'M')!.jobs.map((j) => j.name)).toEqual(['t (1, green)', 't (2, green)']);
  });
  it('a failing test after && fails the step', () => {
    const wf = `name: T\n${head}  t:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: pip install pytest && pytest\n`;
    const s = wfRun(wf, [put('tests/test_bad.py', 'def test_x():\n    assert False')]);
    expect(hub(s).runs.find((r) => r.workflow === 'T')!.conclusion).toBe('failure');
  });
  it('concurrency groups are per branch when the group uses github.ref', () => {
    const wf = 'name: C\non: push\npermissions:\n  contents: read\nconcurrency:\n  group: c-${{ github.ref }}\n  cancel-in-progress: true\njobs:\n  d:\n    runs-on: ubuntu-latest\n    environment: production\n    steps:\n      - run: echo hi\n';
    const s = fresh(['@repo commissions', '@actor You gh sim env production --reviewer You', put('.github/workflows/w.yml', wf), 'git add .', 'git commit -m "w"', 'git push', 'git switch -c other', 'git push -u origin other']);
    expect(hub(s).runs.filter((r) => r.workflow === 'C').map((r) => `${r.branch}=${r.conclusion}`)).toEqual(['main=waiting', 'other=waiting']);
    sh(s, 'git commit --allow-empty -m "again"\ngit push');
    expect(hub(s).runs.filter((r) => r.workflow === 'C').map((r) => `${r.branch}=${r.conclusion}`)).toEqual(['main=waiting', 'other=cancelled', 'other=waiting']);
  });
  it('a rerun of a Dependabot run still has no secrets', () => {
    const wf = 'name: P\non: pull_request\npermissions:\n  contents: read\njobs:\n  p:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: databricks bundle validate\n        env:\n          TOKEN: ${{ secrets.TOKEN }}\n';
    const s = wfRun(wf, ['gh secret set TOKEN --body x']);
    sh(s, 'gh sim dependabot requests 2.31.0 2.32.0');
    const run = hub(s).runs.find((r) => r.workflow === 'P')!;
    expect(run.conclusion).toBe('failure');
    sh(s, `gh run rerun ${run.id}`);
    expect(run.conclusion).toBe('failure');
  });
  it('short flags of gh pr review and gh pr merge do not swallow the next word', () => {
    const s = fresh(SCENARIOS['github-pr']!.setup);
    expect(execute(s, 'gh pr review -a 1 -b "ok"').out).toContain('Approved pull request #1');
    expect(execute(s, 'gh pr merge -s 1 -d').out).toContain('Squashed and merged');
    expect(s.remotes.origin!.branches['feature/fx-rates']).toBeUndefined();
  });
  it('gh workflow run accepts -F as well as -f', () => {
    const s = fresh(SCENARIOS['github-actions']!.setup);
    sh(s, 'gh workflow run deploy.yml -F target=prod');
    expect(hub(s).runs.at(-1)!.inputs).toEqual({ target: 'prod' });
  });
  it('**/ stops at a folder boundary', () => {
    expect(globMatch('**/test.py', 'mytest.py')).toBe(false);
    expect(globMatch('**/test.py', 'test.py')).toBe(true);
    expect(globMatch('src/**/test.py', 'src/a/b/test.py')).toBe(true);
    expect(ownersPatternMatches('src/**/test.py', 'src/mytest.py')).toBe(false);
  });
});
