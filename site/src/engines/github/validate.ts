import type { Files } from '../git/model';
import type { Diagnostic } from './types';
import { analyse, expressionsIn } from './expr';
import { entryOf, get, isMap, isScalar, isSeq, parseYaml, str, strList, toJs, type YNode } from './yaml';

/**
 * A linter for workflow files in the spirit of `actionlint`: syntax, structure, expressions, security habits.
 * It never runs anything. Messages are English like the tools they imitate.
 */

export const EVENTS = [
  'branch_protection_rule', 'check_run', 'check_suite', 'create', 'delete', 'deployment', 'deployment_status', 'discussion',
  'discussion_comment', 'fork', 'gollum', 'issue_comment', 'issues', 'label', 'merge_group', 'milestone', 'page_build', 'public',
  'pull_request', 'pull_request_review', 'pull_request_review_comment', 'pull_request_target', 'push', 'registry_package',
  'release', 'repository_dispatch', 'schedule', 'status', 'watch', 'workflow_call', 'workflow_dispatch', 'workflow_run',
];
const PR_TYPES = ['assigned', 'unassigned', 'labeled', 'unlabeled', 'opened', 'edited', 'closed', 'reopened', 'synchronize', 'converted_to_draft', 'locked', 'unlocked', 'enqueued', 'dequeued', 'milestoned', 'demilestoned', 'ready_for_review', 'review_requested', 'review_request_removed', 'auto_merge_enabled', 'auto_merge_disabled'];
const PERMISSION_KEYS = ['actions', 'attestations', 'checks', 'contents', 'deployments', 'discussions', 'id-token', 'issues', 'models', 'packages', 'pages', 'pull-requests', 'repository-projects', 'security-events', 'statuses'];
const CONTEXTS = ['github', 'env', 'vars', 'secrets', 'inputs', 'matrix', 'needs', 'steps', 'job', 'runner', 'strategy', 'jobs'];
const TOP_KEYS = ['name', 'run-name', 'on', 'permissions', 'env', 'defaults', 'concurrency', 'jobs'];
const JOB_KEYS = ['name', 'permissions', 'needs', 'if', 'runs-on', 'snapshot', 'environment', 'concurrency', 'outputs', 'env', 'defaults', 'steps', 'timeout-minutes', 'strategy', 'continue-on-error', 'container', 'services', 'uses', 'with', 'secrets'];
const STEP_KEYS = ['id', 'if', 'name', 'uses', 'run', 'working-directory', 'shell', 'with', 'env', 'continue-on-error', 'timeout-minutes'];
const INJECTABLE = /github\.(event\.(issue|pull_request|comment|review|review_comment|discussion|pages|commits|head_commit|workflow_run)[\w.*[\]-]*\.(title|body|name|label|ref|email|message|default_branch|head_ref)|head_ref)\b/;

export interface WorkflowDoc {
  root: YNode | null;
  errors: Diagnostic[];
}

export function parseWorkflow(text: string): WorkflowDoc {
  const r = parseYaml(text);
  return { root: r.root, errors: r.errors.map((e) => ({ severity: 'error' as const, line: e.line, rule: 'syntax', message: e.message })) };
}

function cronProblem(expr: string): string | null {
  const f = expr.trim().split(/\s+/);
  if (f.length !== 5) return `a cron schedule needs 5 fields (minute hour day month weekday), found ${f.length}`;
  const ranges: Array<[number, number]> = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 6]];
  for (let i = 0; i < 5; i++) {
    for (const part of (f[i] as string).split(',')) {
      const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part);
      if (!m) return `field ${i + 1} ("${part}") is not valid cron`;
      const [lo, hi] = ranges[i] as [number, number];
      for (const n of (m[1] as string).split('-').filter((x) => x !== '*')) if (Number(n) < lo || Number(n) > hi) return `field ${i + 1}: ${n} is outside ${lo}-${hi}`;
    }
  }
  return null;
}

interface Ctx {
  d: Diagnostic[];
  add: (severity: 'error' | 'warning', line: number, rule: string, message: string) => void;
  files: Files;
}

function checkExpressions(c: Ctx, node: YNode | undefined, allowed: Set<string>, where: string, o: { inIf?: boolean } = {}) {
  if (!node) return;
  if (isScalar(node)) {
    const text = node.raw;
    const bodies = o.inIf && !text.includes('${{') ? [text] : expressionsIn(text);
    for (const e of bodies) {
      const a = analyse(e);
      if (a.error) {
        c.add('error', node.line, 'expression', `${where}: invalid expression "${e.trim()}": ${a.error}`);
        continue;
      }
      for (const root of new Set(a.roots)) {
        if (!CONTEXTS.includes(root)) c.add('error', node.line, 'expression', `${where}: unknown context "${root}" in "${e.trim()}"`);
        else if (!allowed.has(root)) c.add('error', node.line, 'context-unavailable', `${where}: the "${root}" context is not available here`);
        else if (root === 'secrets' && o.inIf) c.add('error', node.line, 'secrets-in-if', `${where}: the "secrets" context cannot be used in an "if:" condition. Copy the secret to an env variable and test that instead`);
      }
    }
  } else if (isSeq(node)) node.items.forEach((n) => checkExpressions(c, n, allowed, where, o));
  else if (isMap(node)) node.entries.forEach((en) => checkExpressions(c, en.value, allowed, where, o));
}

function checkUses(c: Ctx, step: YNode, uses: string, line: number) {
  if (uses.startsWith('./')) {
    const p = uses.replace(/^\.\//, '');
    if (!Object.keys(c.files).some((f) => f === p || f.startsWith(`${p}/`))) c.add('error', line, 'uses-local', `local action "${uses}" does not exist in the repository`);
    return;
  }
  if (uses.startsWith('docker://')) return;
  const m = /^([\w.-]+)\/([\w.-]+)(\/[\w./-]+)?@(.+)$/.exec(uses);
  if (!m) {
    c.add('error', line, 'uses-format', `"${uses}" is not a valid action reference: use owner/repo@version (for example actions/checkout@v4)`);
    return;
  }
  const ref = m[4] as string;
  const name = `${m[1]}/${m[2]}`;
  if (/^(main|master|latest|develop|dev|HEAD)$/i.test(ref)) c.add('warning', line, 'unpinned-action', `"${uses}" follows a moving branch: pin a version tag, or a commit SHA for third-party actions`);
  else if (!/^[0-9a-f]{40}$/.test(ref) && !/^actions$/i.test(m[1] as string) && !/^(github|docker|azure|aws-actions|google-github-actions|databricks|hashicorp)$/i.test(m[1] as string)) c.add('warning', line, 'unpinned-action', `"${uses}": third-party action pinned to a tag, which its owner can move. Pin the full commit SHA`);
  const major = /^v(\d+)/.exec(ref)?.[1];
  if (name === 'actions/checkout' && major && Number(major) < 4) c.add('warning', line, 'deprecated-action', `${uses} runs on an end-of-life Node runtime: use actions/checkout@v4 or newer`);
  if ((name === 'actions/upload-artifact' || name === 'actions/download-artifact') && major && Number(major) < 4) c.add('error', line, 'deprecated-action', `${uses} was retired by GitHub (v3 and older stopped working in 2025): use @v4 or newer`);
  void step;
}

function checkSteps(c: Ctx, steps: YNode, jobId: string, allowed: Set<string>, jobHasNeeds: boolean, matrixKeys: Set<string> | null) {
  if (!isSeq(steps)) {
    c.add('error', steps.line, 'steps', `job "${jobId}": steps must be a list (each step starts with "- ")`);
    return;
  }
  if (!steps.items.length) c.add('error', steps.line, 'steps', `job "${jobId}": steps is empty`);
  const ids = new Set<string>();
  const earlier = new Set<string>();
  for (const s of steps.items) {
    if (!isMap(s)) {
      c.add('error', s.line, 'steps', `job "${jobId}": a step must be a mapping (name:, uses: or run:)`);
      continue;
    }
    for (const e of s.entries) if (!STEP_KEYS.includes(e.key)) c.add('error', e.keyLine, 'step-key', `unexpected key "${e.key}" in a step (allowed: ${STEP_KEYS.join(', ')})`);
    const uses = get(s, 'uses');
    const run = get(s, 'run');
    if (uses && run) c.add('error', s.line, 'step-kind', 'a step cannot have both "uses" and "run"');
    else if (!uses && !run) c.add('error', s.line, 'step-kind', 'a step needs "uses" (an action) or "run" (a shell command)');
    if (uses && isScalar(uses)) checkUses(c, s, uses.raw, uses.line);
    const id = str(get(s, 'id'));
    if (id) {
      if (ids.has(id)) c.add('error', get(s, 'id')?.line ?? s.line, 'step-id', `duplicate step id "${id}" in job "${jobId}"`);
      ids.add(id);
    }
    // contexts: steps.X must refer to an earlier step; matrix keys must exist
    const stepAllowed = new Set(allowed);
    checkExpressions(c, get(s, 'if'), stepAllowed, `job "${jobId}" step if`, { inIf: true });
    for (const k of ['with', 'env', 'name', 'working-directory']) checkExpressions(c, get(s, k), stepAllowed, `job "${jobId}" step ${k}`);
    if (run && isScalar(run)) {
      checkExpressions(c, run, stepAllowed, `job "${jobId}" run`);
      for (const e of expressionsIn(run.raw)) {
        if (/^\s*secrets\./.test(e)) c.add('warning', run.line, 'secret-in-run', 'a secret is written straight into a shell script: pass it through env: (env: TOKEN: ${{ secrets.TOKEN }}) so it cannot leak into logs or be injected');
        else if (INJECTABLE.test(e)) c.add('warning', run.line, 'script-injection', `"${e.trim()}" is text written by someone else and is pasted into a shell script: pass it through env: and quote "$VAR" (script injection)`);
      }
      if (/::set-output\b|::save-state\b/.test(run.raw)) c.add('warning', run.line, 'deprecated-command', 'the set-output / save-state workflow commands are deprecated: append to $GITHUB_OUTPUT / $GITHUB_STATE instead');
    }
    // references to steps and matrix in all expressions of this step
    const texts: Array<{ text: string; line: number }> = [];
    const collect = (n: YNode | undefined) => {
      if (!n) return;
      if (isScalar(n)) texts.push({ text: n.raw, line: n.line });
      else if (isSeq(n)) n.items.forEach(collect);
      else if (isMap(n)) n.entries.forEach((en) => collect(en.value));
    };
    collect(s);
    for (const t of texts) {
      for (const e of expressionsIn(t.text)) {
        for (const m of e.matchAll(/\bsteps\.([\w-]+)/g)) if (!earlier.has(m[1] as string)) c.add('error', t.line, 'step-output', `"steps.${m[1]}" refers to a step id that does not exist before this step (give the earlier step an id:)`);
        for (const m of e.matchAll(/\bmatrix\.([\w-]+)/g)) {
          if (!matrixKeys) c.add('error', t.line, 'matrix-key', `"matrix.${m[1]}" is used but job "${jobId}" has no strategy.matrix`);
          else if (!matrixKeys.has(m[1] as string)) c.add('error', t.line, 'matrix-key', `"matrix.${m[1]}" is not defined in strategy.matrix`);
        }
      }
    }
    // the python-version trap: 3.10 is read as the number 3.1
    const w = get(s, 'with');
    if (isMap(w)) {
      for (const k of ['python-version', 'node-version', 'java-version', 'go-version']) {
        const v = get(w, k);
        if (isScalar(v) && !v.quoted && /^\d+\.\d*0$/.test(v.raw)) c.add('warning', v.line, 'version-number', `${k}: ${v.raw} is read by YAML as the number ${Number(v.raw)}: write '${v.raw}' in quotes`);
      }
    }
    if (id) earlier.add(id);
  }
  void jobHasNeeds;
}

function checkPermissions(c: Ctx, n: YNode | undefined) {
  if (!n) return;
  if (isScalar(n)) {
    if (!['read-all', 'write-all'].includes(n.raw) && n.raw !== '') c.add('error', n.line, 'permissions', `permissions must be "read-all", "write-all" or a mapping, found "${n.raw}"`);
    else if (n.raw === 'write-all') c.add('warning', n.line, 'permissions-broad', 'write-all gives the token every permission: list only the scopes the job needs (least privilege)');
    return;
  }
  if (!isMap(n)) return c.add('error', n.line, 'permissions', 'permissions must be a mapping');
  for (const e of n.entries) {
    if (!PERMISSION_KEYS.includes(e.key)) c.add('error', e.keyLine, 'permissions', `unknown permission scope "${e.key}"`);
    else if (!(isScalar(e.value) && ['read', 'write', 'none'].includes(e.value.raw))) c.add('error', e.value.line, 'permissions', `permission "${e.key}" must be read, write or none`);
  }
}

export interface ValidateOptions {
  /** the files of the repository (for local actions and reusable workflows) */
  files?: Files;
  path?: string;
}

export function validateWorkflow(text: string, o: ValidateOptions = {}): Diagnostic[] {
  const out: Diagnostic[] = [];
  const doc = parseWorkflow(text);
  const c: Ctx = {
    d: out,
    files: o.files ?? {},
    add: (severity, line, rule, message) => out.push({ severity, line, rule, message }),
  };
  if (doc.errors.length || !doc.root) {
    out.push(...doc.errors);
    if (!doc.root && !doc.errors.length) c.add('error', 1, 'empty', 'the workflow file is empty');
    return out;
  }
  const root = doc.root;
  if (!isMap(root)) {
    c.add('error', root.line, 'top-level', 'a workflow file must be a mapping with on: and jobs:');
    return out;
  }
  for (const e of root.entries) if (!TOP_KEYS.includes(e.key)) c.add('error', e.keyLine, 'top-level', `unexpected key "${e.key}" at the top level (allowed: ${TOP_KEYS.join(', ')})`);

  // ---- triggers
  const on = entryOf(root, 'on');
  const events: Array<{ name: string; node: YNode | undefined; line: number }> = [];
  if (!on) c.add('error', 1, 'on-missing', 'the workflow has no "on:" (what should start it?)');
  else if (isScalar(on.value)) events.push({ name: on.value.raw, node: undefined, line: on.value.line });
  else if (isSeq(on.value)) for (const i of on.value.items) events.push({ name: isScalar(i) ? i.raw : '', node: undefined, line: i.line });
  else if (isMap(on.value)) for (const e of on.value.entries) events.push({ name: e.key, node: e.value, line: e.keyLine });
  for (const ev of events) {
    if (!EVENTS.includes(ev.name)) {
      c.add('error', ev.line, 'trigger', `unknown event "${ev.name}"${ev.name === 'pull-request' || ev.name === 'pullrequest' ? ' (it is pull_request)' : ''}`);
      continue;
    }
    if (ev.name === 'pull_request_target') c.add('warning', ev.line, 'pull-request-target', 'pull_request_target runs with secrets and write access on code from forks: never check out and run the pull request code in it');
    if (isMap(ev.node)) {
      const keys = ev.node.entries.map((e) => e.key);
      if (['push', 'pull_request', 'pull_request_target'].includes(ev.name)) {
        for (const k of keys) if (!['branches', 'branches-ignore', 'tags', 'tags-ignore', 'paths', 'paths-ignore', 'types'].includes(k)) c.add('error', entryOf(ev.node, k)?.keyLine ?? ev.line, 'trigger-config', `"${k}" is not a filter of ${ev.name}`);
        if (keys.includes('branches') && keys.includes('branches-ignore')) c.add('error', ev.line, 'trigger-config', 'branches and branches-ignore cannot be used together for the same event: use branches with ! patterns');
        if (keys.includes('paths') && keys.includes('paths-ignore')) c.add('error', ev.line, 'trigger-config', 'paths and paths-ignore cannot be used together for the same event');
        if (keys.includes('types') && ev.name === 'push') c.add('error', ev.line, 'trigger-config', 'push has no "types"');
        for (const t of strList(get(ev.node, 'types'))) if (!PR_TYPES.includes(t)) c.add('error', get(ev.node, 'types')?.line ?? ev.line, 'trigger-config', `unknown activity type "${t}" for ${ev.name}`);
      }
      if (ev.name === 'schedule') c.add('error', ev.line, 'trigger-config', 'schedule must be a list: schedule: [- cron: "0 6 * * *"]');
    }
    if (ev.name === 'schedule' && isSeq(ev.node)) {
      for (const it of ev.node.items) {
        const cron = str(get(it, 'cron'));
        if (cron === undefined) c.add('error', it.line, 'cron', 'a schedule entry needs "cron:"');
        else {
          const p = cronProblem(cron);
          if (p) c.add('error', get(it, 'cron')?.line ?? it.line, 'cron', p);
          else if (/^\*(\/[1-4])?\s/.test(cron.trim())) c.add('warning', get(it, 'cron')?.line ?? it.line, 'cron', 'GitHub runs scheduled workflows at most every 5 minutes');
        }
      }
    }
  }

  checkPermissions(c, get(root, 'permissions'));
  if (!get(root, 'permissions') && isMap(get(root, 'jobs')) && !(get(root, 'jobs') as Extract<YNode, { t: 'map' }>).entries.every((j) => get(j.value, 'permissions'))) {
    c.add('warning', 1, 'permissions-missing', 'no permissions: block: the GITHUB_TOKEN gets the repository default, which may be write-all. Declare the minimum (for example permissions: contents: read)');
  }
  checkExpressions(c, get(root, 'env'), new Set(['github', 'secrets', 'inputs', 'vars']), 'workflow env');
  checkExpressions(c, get(root, 'run-name'), new Set(['github', 'inputs', 'vars']), 'run-name');

  // ---- jobs
  const jobs = get(root, 'jobs');
  if (!jobs) {
    c.add('error', 1, 'jobs-missing', 'the workflow has no "jobs:"');
    return sort(out);
  }
  if (!isMap(jobs) || !jobs.entries.length) {
    c.add('error', jobs.line, 'jobs-missing', 'jobs: must hold at least one job');
    return sort(out);
  }
  const jobIds = jobs.entries.map((e) => e.key);
  const needsOf = new Map<string, string[]>();
  for (const je of jobs.entries) {
    const job = je.value;
    if (!/^[A-Za-z_][\w-]*$/.test(je.key)) c.add('error', je.keyLine, 'job-id', `job id "${je.key}" is invalid: start with a letter or _ and use only letters, digits, - and _`);
    if (!isMap(job)) {
      c.add('error', je.keyLine, 'job', `job "${je.key}" must be a mapping`);
      continue;
    }
    for (const e of job.entries) if (!JOB_KEYS.includes(e.key)) c.add('error', e.keyLine, 'job-key', `unexpected key "${e.key}" in job "${je.key}"${e.key === 'step' ? ' (it is steps)' : e.key === 'runs_on' || e.key === 'runson' ? ' (it is runs-on)' : ''}`);
    const usesWf = get(job, 'uses');
    if (usesWf) {
      for (const bad of ['steps', 'runs-on', 'strategy_x']) if (get(job, bad)) c.add('error', entryOf(job, bad)?.keyLine ?? job.line, 'reusable', `a job that calls a reusable workflow ("uses") cannot have "${bad}"`);
      if (isScalar(usesWf)) checkReusable(c, usesWf.raw, usesWf.line, job);
    } else {
      if (!get(job, 'runs-on')) c.add('error', job.line, 'runs-on', `job "${je.key}" has no "runs-on:" (which machine?)`);
      else {
        const ro = get(job, 'runs-on');
        for (const label of strList(ro)) {
          if (label.includes('${{') || label === 'self-hosted' || /^(ubuntu|windows|macos)-(latest|\d[\w.-]*)$/.test(label)) continue;
          c.add('warning', ro?.line ?? job.line, 'runner-label', `unknown runner label "${label}": hosted runners are ubuntu-latest, windows-latest, macos-latest (or a pinned version)`);
        }
      }
      if (!get(job, 'steps')) c.add('error', job.line, 'steps', `job "${je.key}" has no "steps:"`);
    }
    // needs
    const needs = strList(get(job, 'needs'));
    needsOf.set(je.key, needs);
    for (const n of needs) {
      if (n === je.key) c.add('error', get(job, 'needs')?.line ?? job.line, 'needs-self', `job "${je.key}" cannot need itself`);
      else if (!jobIds.includes(n)) c.add('error', get(job, 'needs')?.line ?? job.line, 'needs-unknown', `job "${je.key}" needs "${n}", but there is no such job`);
    }
    // strategy
    let matrixKeys: Set<string> | null = null;
    const strat = get(job, 'strategy');
    if (strat) {
      const m = get(strat, 'matrix');
      if (isMap(m)) {
        matrixKeys = new Set(m.entries.map((e) => e.key).filter((k) => k !== 'include' && k !== 'exclude'));
        for (const e of m.entries) {
          if (e.key === 'include' || e.key === 'exclude') {
            if (!isSeq(e.value)) c.add('error', e.keyLine, 'matrix', `matrix.${e.key} must be a list of mappings`);
            else for (const it of e.value.items) if (isMap(it) && e.key === 'include') it.entries.forEach((x) => (matrixKeys as Set<string>).add(x.key));
          } else if (!isSeq(e.value) && !(isScalar(e.value) && e.value.raw.includes('${{'))) c.add('error', e.keyLine, 'matrix', `matrix.${e.key} must be a list of values (or an expression)`);
          else if (isSeq(e.value) && !e.value.items.length) c.add('error', e.keyLine, 'matrix', `matrix.${e.key} is an empty list: the job would never run`);
        }
      } else if (!m && !get(strat, 'fail-fast') && !get(strat, 'max-parallel')) c.add('error', strat.line, 'matrix', 'strategy needs a matrix (or fail-fast / max-parallel)');
      else if (m && !(isScalar(m) && m.raw.includes('${{'))) c.add('error', m.line, 'matrix', 'strategy.matrix must be a mapping');
    }
    // contexts allowed in the job
    const allowed = new Set(['github', 'env', 'vars', 'secrets', 'inputs', 'steps', 'job', 'runner', 'matrix', 'strategy']);
    if (needs.length) allowed.add('needs');
    const ifNode = get(job, 'if');
    checkExpressions(c, ifNode, new Set(['github', 'needs', 'vars', 'inputs']), `job "${je.key}" if`, { inIf: true });
    checkExpressions(c, get(job, 'runs-on'), new Set(['github', 'needs', 'strategy', 'matrix', 'vars', 'inputs']), `job "${je.key}" runs-on`);
    checkExpressions(c, get(job, 'environment'), new Set(['github', 'needs', 'strategy', 'matrix', 'vars', 'inputs']), `job "${je.key}" environment`);
    checkExpressions(c, get(job, 'env'), allowed, `job "${je.key}" env`);
    for (const m of expressionsIn(isScalar(ifNode) ? ifNode.raw : '')) for (const x of m.matchAll(/\bneeds\.([\w-]+)/g)) if (!needs.includes(x[1] as string)) c.add('error', ifNode?.line ?? job.line, 'needs-context', `"needs.${x[1]}" is used but "${x[1]}" is not in this job's needs`);
    checkPermissions(c, get(job, 'permissions'));
    const to = get(job, 'timeout-minutes');
    if (to && !(isScalar(to) && (typeof to.value === 'number' || to.raw.includes('${{')))) c.add('error', to.line, 'timeout', 'timeout-minutes must be a number');
    const steps = get(job, 'steps');
    if (steps) {
      checkSteps(c, steps, je.key, allowed, needs.length > 0, matrixKeys);
      // needs.X used in steps must be in needs
      const stepTexts: Array<{ text: string; line: number }> = [];
      const collect = (n: YNode | undefined) => {
        if (!n) return;
        if (isScalar(n)) stepTexts.push({ text: n.raw, line: n.line });
        else if (isSeq(n)) n.items.forEach(collect);
        else if (isMap(n)) n.entries.forEach((en) => collect(en.value));
      };
      collect(steps);
      for (const t of stepTexts) for (const e of expressionsIn(t.text)) for (const x of e.matchAll(/\bneeds\.([\w-]+)/g)) if (!needs.includes(x[1] as string)) c.add('error', t.line, 'needs-context', `"needs.${x[1]}" is used in job "${je.key}", but "${x[1]}" is not listed in its needs`);
    }
    const env = get(job, 'environment');
    if (env && !(isScalar(env) || (isMap(env) && get(env, 'name')))) c.add('error', env.line, 'environment', 'environment must be a name or a mapping with "name:"');
    const conc = get(job, 'concurrency');
    if (conc && isMap(conc) && !get(conc, 'group')) c.add('error', conc.line, 'concurrency', 'concurrency needs "group:"');
  }
  // cycles
  const state = new Map<string, number>();
  const stack: string[] = [];
  const dfs = (id: string): string[] | null => {
    state.set(id, 1);
    stack.push(id);
    for (const n of needsOf.get(id) ?? []) {
      if (!jobIds.includes(n)) continue;
      if (state.get(n) === 1) return [...stack.slice(stack.indexOf(n)), n];
      if (!state.get(n)) {
        const cyc = dfs(n);
        if (cyc) return cyc;
      }
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const id of jobIds) {
    if (!state.get(id)) {
      const cyc = dfs(id);
      if (cyc) {
        c.add('error', entryOf(jobs, id)?.keyLine ?? 1, 'needs-cycle', `the jobs depend on each other in a circle: ${cyc.join(' -> ')}`);
        break;
      }
    }
  }
  // workflow_call definition
  const wc = events.find((e) => e.name === 'workflow_call');
  if (wc && isMap(wc.node)) {
    const inputs = get(wc.node, 'inputs');
    if (isMap(inputs)) for (const i of inputs.entries) if (!isMap(i.value) || !['string', 'number', 'boolean'].includes(str(get(i.value, 'type')) ?? '')) c.add('error', i.keyLine, 'workflow-call', `workflow_call input "${i.key}" needs type: string, number or boolean`);
  }
  return sort(out);
}

function checkReusable(c: Ctx, uses: string, line: number, job: YNode) {
  if (!uses.startsWith('./')) {
    if (!/^[\w.-]+\/[\w.-]+\/\.github\/workflows\/[\w.-]+\.ya?ml@.+$/.test(uses)) c.add('error', line, 'reusable', `"${uses}" is not a valid reusable workflow reference (owner/repo/.github/workflows/file.yml@ref, or ./.github/workflows/file.yml)`);
    return;
  }
  const text = c.files[uses.slice(2)];
  if (text === undefined) return c.add('error', line, 'reusable', `the reusable workflow "${uses}" does not exist in this repository`);
  const doc = parseWorkflow(text);
  if (!doc.root) return;
  const call = get(get(doc.root, 'on'), 'workflow_call');
  const onNode = get(doc.root, 'on');
  const hasCall = (isScalar(onNode) && onNode.raw === 'workflow_call') || (isSeq(onNode) && strList(onNode).includes('workflow_call')) || Boolean(call) || (isMap(onNode) && onNode.entries.some((e) => e.key === 'workflow_call'));
  if (!hasCall) return c.add('error', line, 'reusable', `"${uses}" is not reusable: it has no "workflow_call" trigger`);
  const inputs = get(call, 'inputs');
  const withNode = get(job, 'with');
  if (isMap(inputs)) {
    for (const i of inputs.entries) {
      const required = isMap(i.value) && toJs(get(i.value, 'required')) === true && get(i.value, 'default') === undefined;
      if (required && !(isMap(withNode) && get(withNode, i.key))) c.add('error', line, 'reusable', `the reusable workflow needs the input "${i.key}": pass it under with:`);
    }
  }
  if (isMap(withNode) && isMap(inputs)) for (const w of withNode.entries) if (!inputs.entries.some((i) => i.key === w.key)) c.add('error', w.keyLine, 'reusable', `the reusable workflow has no input "${w.key}"`);
  const secrets = get(call, 'secrets');
  const given = get(job, 'secrets');
  if (isMap(secrets)) {
    const inherit = isScalar(given) && given.raw === 'inherit';
    for (const s of secrets.entries) {
      const required = isMap(s.value) && toJs(get(s.value, 'required')) === true;
      if (required && !inherit && !(isMap(given) && get(given, s.key))) c.add('error', line, 'reusable', `the reusable workflow needs the secret "${s.key}": pass it under secrets: (or use secrets: inherit)`);
    }
  }
}

function sort(d: Diagnostic[]): Diagnostic[] {
  return d.sort((a, b) => a.line - b.line || (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
}

export function formatDiagnostics(path: string, d: Diagnostic[]): string {
  if (!d.length) return '';
  return d.map((x) => `${path}:${x.line}: ${x.message} [${x.rule}]${x.severity === 'warning' ? ' (warning)' : ''}`).join('\n');
}

/** `.github/dependabot.yml` */
export function validateDependabot(text: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const add = (severity: 'error' | 'warning', line: number, rule: string, message: string) => out.push({ severity, line, rule, message });
  const doc = parseWorkflow(text);
  if (!doc.root) return doc.errors.length ? doc.errors : [{ severity: 'error', line: 1, rule: 'empty', message: 'the file is empty' }];
  const root = doc.root;
  if (str(get(root, 'version')) !== '2') add('error', get(root, 'version')?.line ?? 1, 'version', 'dependabot.yml needs "version: 2"');
  const updates = get(root, 'updates');
  if (!isSeq(updates) || !updates.items.length) {
    add('error', updates?.line ?? 1, 'updates', 'updates: must be a non-empty list');
    return out;
  }
  const ECOS = ['pip', 'npm', 'github-actions', 'docker', 'gomod', 'maven', 'gradle', 'nuget', 'cargo', 'composer', 'terraform', 'bundler', 'uv', 'pre-commit'];
  for (const u of updates.items) {
    const eco = str(get(u, 'package-ecosystem'));
    if (!eco) add('error', u.line, 'ecosystem', 'each update needs "package-ecosystem:"');
    else if (!ECOS.includes(eco)) add('error', get(u, 'package-ecosystem')?.line ?? u.line, 'ecosystem', `unknown package-ecosystem "${eco}" (for example pip, npm, github-actions)`);
    if (!str(get(u, 'directory')) && !get(u, 'directories')) add('error', u.line, 'directory', 'each update needs "directory:" (where the manifest lives, "/" for the root)');
    const interval = str(get(get(u, 'schedule'), 'interval'));
    if (!interval) add('error', u.line, 'schedule', 'each update needs schedule: interval: daily, weekly or monthly');
    else if (!['daily', 'weekly', 'monthly', 'quarterly', 'semiannually', 'yearly', 'cron'].includes(interval)) add('error', get(get(u, 'schedule'), 'interval')?.line ?? u.line, 'schedule', `unknown interval "${interval}"`);
    const limit = get(u, 'open-pull-requests-limit');
    if (limit && !(isScalar(limit) && typeof limit.value === 'number')) add('error', limit.line, 'limit', 'open-pull-requests-limit must be a number');
  }
  return sort(out);
}
