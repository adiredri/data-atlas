import { sha1 } from '../git/sha1';
import { commitOf, subject, treeOf, type Files, type Repo, type Session } from '../git/model';
import type { Hub, JobRun, Run, StepRun } from './types';
import { evalCondition, evalExpr, ExprError, interpolate, toStr, truthy, type ExprEnv, type Val } from './expr';
import { filterMatch, globToRegExp, pathsMatch } from './glob';
import { workflowFiles } from './hub';
import { parseWorkflow, validateWorkflow } from './validate';
import { entryOf, get, isMap, isScalar, isSeq, str, strList, toJs, type YNode } from './yaml';

/**
 * Simulated GitHub Actions. A workflow file is read, its triggers are matched, its jobs are ordered by `needs`,
 * expanded by `matrix`, and every step gets an outcome from fixed rules. NOTHING IS EXECUTED: a `run:` step is
 * judged by looking at the command and at the files of the commit (see `shellOutcome`). Real runners can differ.
 */

export interface TriggerEvent {
  name: string;
  /** branch name (push, dispatch), or the head branch of a pull request */
  branch: string;
  tag?: string;
  /** the base branch of a pull request */
  base?: string;
  sha: string;
  actor: string;
  changed: string[];
  type?: string;
  inputs?: Record<string, string>;
  pr?: { n: number; title: string; body: string; draft: boolean } | null;
  /** secrets are withheld (Dependabot and fork pull requests) */
  noSecrets?: boolean;
  release?: { tag: string; title: string; prerelease: boolean };
}

const DEFAULT_PR_TYPES = ['opened', 'synchronize', 'reopened'];

/** Does this workflow's `on:` start for the event? */
export function triggerMatches(on: YNode | undefined, ev: TriggerEvent): boolean {
  if (!on) return false;
  if (isScalar(on)) {
    if (on.raw !== ev.name) return false;
    return ev.name === 'pull_request' ? DEFAULT_PR_TYPES.includes(ev.type ?? 'opened') : true;
  }
  if (isSeq(on)) {
    if (!strList(on).includes(ev.name)) return false;
    return ev.name === 'pull_request' ? DEFAULT_PR_TYPES.includes(ev.type ?? 'opened') : true;
  }
  const e = entryOf(on, ev.name);
  if (!e) return false;
  const node = e.value;
  if (!isMap(node)) return ev.name === 'pull_request' ? DEFAULT_PR_TYPES.includes(ev.type ?? 'opened') : true;
  if (ev.name === 'push') {
    if (ev.tag !== undefined) {
      const tags = [...strList(get(node, 'tags')), ...strList(get(node, 'tags-ignore')).map((t) => `!${t}`)];
      const hasBranches = get(node, 'branches') || get(node, 'branches-ignore');
      if (!tags.length) return !hasBranches ? true : false;
      return filterMatch(tags.length && strList(get(node, 'tags-ignore')).length && !strList(get(node, 'tags')).length ? ['**', ...tags] : tags, ev.tag);
    }
    const hasTags = get(node, 'tags') || get(node, 'tags-ignore');
    const br = [...strList(get(node, 'branches')), ...strList(get(node, 'branches-ignore')).map((t) => `!${t}`)];
    if (!br.length && hasTags) return false;
    const brList = !strList(get(node, 'branches')).length && br.length ? ['**', ...br] : br;
    if (!filterMatch(brList, ev.branch)) return false;
    const paths = [...strList(get(node, 'paths')), ...strList(get(node, 'paths-ignore')).map((t) => `!${t}`)];
    const pathList = !strList(get(node, 'paths')).length && paths.length ? ['**', ...paths] : paths;
    return pathsMatch(pathList, ev.changed);
  }
  if (ev.name === 'pull_request' || ev.name === 'pull_request_target') {
    const types = strList(get(node, 'types'));
    if (!(types.length ? types : DEFAULT_PR_TYPES).includes(ev.type ?? 'opened')) return false;
    const br = [...strList(get(node, 'branches')), ...strList(get(node, 'branches-ignore')).map((t) => `!${t}`)];
    const brList = !strList(get(node, 'branches')).length && br.length ? ['**', ...br] : br;
    if (!filterMatch(brList, ev.base ?? '')) return false;
    const paths = [...strList(get(node, 'paths')), ...strList(get(node, 'paths-ignore')).map((t) => `!${t}`)];
    const pathList = !strList(get(node, 'paths')).length && paths.length ? ['**', ...paths] : paths;
    return pathsMatch(pathList, ev.changed);
  }
  if (ev.name === 'release') {
    const types = strList(get(node, 'types'));
    return !types.length || types.includes(ev.type ?? 'published');
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// shell outcomes (no execution)

const TEST_CMD = /^(?:python3? -m )?(?:pytest|tox|unittest)\b|^(?:npm|yarn|pnpm) (?:run )?test\b|^go test\b|^mvn (?:\S+ )*test\b|^dotnet test\b|^make test\b|^(?:sbt|gradle|\.\/gradlew) test\b/;
const LINT_CMD = /^(?:python3? -m )?(?:ruff|flake8|pylint|black|isort|mypy|sqlfluff)\b|^(?:npm|yarn|pnpm) (?:run )?lint\b|^eslint\b|^make lint\b/;
const FAIL_MARK = /^\s*(assert False\b|FAIL\b|raise AssertionError\b)/m;

function isTestFile(path: string): boolean {
  return /(^|\/)(tests?|__tests__)(\/|$)|(^|\/)test_[^/]*$|_test\.[a-z]+$|\.test\.[a-z]+$/.test(path);
}

interface ShellResult {
  ok: boolean;
  log: string[];
  outputs: Record<string, string>;
}

/** `a && b && c` as separate commands (not inside quotes). A line that changes folder stays whole: the simulator only knows the root. */
function commandsOf(line: string): string[] {
  if (!line.includes('&&') || /\bcd\s/.test(line)) return [line];
  const out = [''];
  for (const part of line.match(/&&|"[^"]*"|'[^']*'|[^]/g) ?? []) {
    if (part === '&&') out.push('');
    else out[out.length - 1] += part;
  }
  return out.map((x) => x.trim()).filter(Boolean);
}

/** Decide how a shell script would go, by reading its lines. Pure: no file is touched. */
export function shellOutcome(script: string, tree: Files, o: { checkedOut: boolean; secretsMissing: string[] }): ShellResult {
  const log: string[] = [];
  const outputs: Record<string, string> = {};
  const lines = script.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).flatMap((l) => commandsOf(l.replace(/\s+#.*$/, '')));
  for (const line of lines) {
    log.push(`$ ${line}`);
    const out = /^echo\s+["']?([\w-]+)=(.*?)["']?\s*>>\s*["']?\$\{?GITHUB_OUTPUT\}?["']?$/.exec(line);
    if (out) {
      outputs[out[1] as string] = (out[2] as string).replace(/["']$/, '');
      continue;
    }
    if (/^echo\b/.test(line) || line === 'true' || line === ':') {
      log.push(line.replace(/^echo\s+/, '').replace(/^["']|["']$/g, ''));
      continue;
    }
    if (line === 'false' || /^exit\s+[1-9]\d*$/.test(line)) {
      log.push(`Error: Process completed with exit code ${line.startsWith('exit') ? line.split(/\s+/)[1] : 1}.`);
      return { ok: false, log, outputs };
    }
    if (o.secretsMissing.length) {
      log.push(`Error: ${o.secretsMissing.join(', ')} is empty. The secret does not exist here (repository secrets, or environment secrets of another environment), or it is withheld from this event.`);
      return { ok: false, log, outputs };
    }
    const pipReq = /^(?:python3? -m )?pip3? install\b.*?\s-r\s+(\S+)/.exec(line);
    if (pipReq && (!o.checkedOut || tree[pipReq[1] as string] === undefined)) {
      log.push(`ERROR: Could not open requirements file: [Errno 2] No such file or directory: '${pipReq[1]}'${o.checkedOut ? '' : ' (the repository was not checked out: add actions/checkout)'}`);
      return { ok: false, log, outputs };
    }
    if (/^npm ci\b/.test(line) && (!o.checkedOut || tree['package-lock.json'] === undefined)) {
      log.push('npm error The `npm ci` command can only install with an existing package-lock.json');
      return { ok: false, log, outputs };
    }
    const needsRepo = TEST_CMD.test(line) || LINT_CMD.test(line) || /^(make|mvn|go build|docker build|databricks bundle|terraform)\b/.test(line);
    if (needsRepo && !o.checkedOut) {
      log.push('Error: no repository files here. The job did not check the code out: add "- uses: actions/checkout@v4" first.');
      return { ok: false, log, outputs };
    }
    if (TEST_CMD.test(line)) {
      const bad = Object.entries(tree).filter(([p, v]) => isTestFile(p) && FAIL_MARK.test(v));
      const total = Object.keys(tree).filter(isTestFile).length;
      if (!total) {
        log.push('collected 0 items', 'no tests ran');
        if (/pytest/.test(line)) return { ok: false, log: [...log, 'Error: Process completed with exit code 5.'], outputs };
        continue;
      }
      if (bad.length) {
        log.push(`FAILED ${bad[0]?.[0]}`, `${bad.length} failed, ${Math.max(total - bad.length, 0)} passed`, 'Error: Process completed with exit code 1.');
        return { ok: false, log, outputs };
      }
      log.push(`${total} passed`);
      continue;
    }
    if (LINT_CMD.test(line)) {
      for (const [p, v] of Object.entries(tree)) {
        if (!/\.(py|js|ts|sql|sh|ya?ml)$/.test(p) || isWorkflowFile(p)) continue;
        const lines2 = v.split('\n');
        const idx = lines2.findIndex((l) => /[ \t]+$/.test(l));
        if (idx !== -1) {
          log.push(`${p}:${idx + 1}: W291 trailing whitespace`, 'Found 1 error.', 'Error: Process completed with exit code 1.');
          return { ok: false, log, outputs };
        }
      }
      log.push('All checks passed!');
      continue;
    }
    log.push('(simulated) ok');
  }
  return { ok: true, log, outputs };
}

const isWorkflowFile = (p: string) => p.startsWith('.github/workflows/');

// ---------------------------------------------------------------------------------------------------------------
// the run

interface MatrixCombo {
  values: Record<string, Val>;
}

function expandMatrix(strategy: YNode | undefined, env: ExprEnv): MatrixCombo[] {
  const m = get(strategy, 'matrix');
  let node = m;
  if (isScalar(m) && m.raw.includes('${{')) {
    try {
      const v = evalExpr(m.raw.replace(/^\s*\$\{\{|\}\}\s*$/g, ''), env);
      return v && typeof v === 'object' && !Array.isArray(v) ? [{ values: v as Record<string, Val> }] : [{ values: {} }];
    } catch {
      return [{ values: {} }];
    }
  }
  if (!isMap(node)) return [{ values: {} }];
  node = m;
  const axes = (node as Extract<YNode, { t: 'map' }>).entries.filter((e) => e.key !== 'include' && e.key !== 'exclude' && isSeq(e.value));
  let combos: Array<Record<string, Val>> = [{}];
  for (const a of axes) {
    const vals = (toJs(a.value) as Val[]) ?? [];
    combos = combos.flatMap((c) => vals.map((v) => ({ ...c, [a.key]: v })));
  }
  if (!axes.length) combos = [];
  const exclude = toJs(get(node, 'exclude')) as Array<Record<string, Val>> | undefined;
  for (const ex of exclude ?? []) combos = combos.filter((c) => !Object.entries(ex).every(([k, v]) => c[k] === v));
  const include = toJs(get(node, 'include')) as Array<Record<string, Val>> | undefined;
  const axisKeys = new Set(axes.map((a) => a.key));
  // an include entry extends every original combination whose axis values it does not change, otherwise it is a new combination
  const originals = [...combos];
  for (const inc of include ?? []) {
    const own = Object.keys(inc).filter((k) => axisKeys.has(k));
    const hits = originals.filter((c) => own.every((k) => c[k] === inc[k]));
    if (hits.length) hits.forEach((h) => Object.assign(h, inc));
    else combos.push({ ...inc });
  }
  return combos.length ? combos.map((values) => ({ values })) : [{ values: {} }];
}

interface RunState {
  s: Session;
  rr: Repo;
  hub: Hub;
  ev: TriggerEvent;
  run: Run;
  tree: Files;
  approved: string[];
  wfName: string;
}

function ghContext(st: RunState, inputs: Record<string, Val>): Record<string, Val> {
  const { ev, hub, run } = st;
  const ref = ev.tag !== undefined ? `refs/tags/${ev.tag}` : `refs/heads/${ev.name === 'pull_request' ? `${ev.pr?.n ?? 0}/merge` : ev.branch}`;
  const event: Record<string, Val> = { action: ev.type ?? null };
  if (ev.pr) event.pull_request = { number: ev.pr.n, title: ev.pr.title, body: ev.pr.body, draft: ev.pr.draft, head: { ref: ev.branch, sha: ev.sha }, base: { ref: ev.base ?? null } };
  if (ev.pr) event.number = ev.pr.n;
  if (ev.name === 'push') event.head_commit = { message: subject(commitOf(st.rr, ev.sha)) };
  if (ev.release) event.release = { tag_name: ev.release.tag, name: ev.release.title, prerelease: ev.release.prerelease };
  event.inputs = inputs;
  return {
    event_name: ev.name,
    event,
    ref,
    ref_name: ev.tag ?? (ev.name === 'pull_request' ? `${ev.pr?.n ?? 0}/merge` : ev.branch),
    ref_type: ev.tag !== undefined ? 'tag' : 'branch',
    sha: ev.sha,
    actor: ev.actor,
    repository: `${hub.owner}/${hub.name}`,
    repository_owner: hub.owner,
    base_ref: ev.base ?? '',
    head_ref: ev.name === 'pull_request' ? ev.branch : '',
    run_id: String(run.id),
    run_number: String(run.id),
    workflow: st.wfName,
    server_url: 'https://github.com',
    token: '***',
  };
}

function hashFilesOf(tree: Files, patterns: string[]): string {
  const res = patterns.filter(Boolean).map((p) => globToRegExp(p.replace(/^\.\//, '')));
  const hits = Object.keys(tree).filter((p) => res.some((r) => r.test(p))).sort();
  if (!hits.length) return '';
  return sha1(hits.map((p) => `${p}\0${tree[p]}`).join('\n'));
}

interface JobOutcome {
  conclusion: JobRun['conclusion'];
  outputs: Record<string, string>;
  result: string;
}

/** CLIs that read their credentials from environment variables without the script naming them. */
const CLOUD_CLI = /^(databricks|az|aws|gcloud|terraform|kubectl|helm|docker (login|push)|twine|npm publish|gh|snowsql)\b/;
const AUTH_ACTIONS = /^(azure\/login|aws-actions\/configure-aws-credentials|docker\/login-action|google-github-actions\/auth|databricks\/setup-cli)\b/;

function runJobs(st: RunState, doc: YNode, o: { prefix: string; inputs: Record<string, Val>; secrets: Record<string, Val> | 'inherit'; callerSecrets: string[] }): Record<string, JobOutcome> {
  const jobsNode = get(doc, 'jobs');
  const outcomes: Record<string, JobOutcome> = {};
  if (!isMap(jobsNode)) return outcomes;
  const entries = jobsNode.entries;
  const done = new Set<string>();
  const wfEnv = (toJs(get(doc, 'env')) as Record<string, Val> | undefined) ?? {};
  const baseSecrets = (): Record<string, Val> => {
    if (st.ev.noSecrets) return { GITHUB_TOKEN: '***' };
    const all: Record<string, Val> = { GITHUB_TOKEN: '***' };
    for (const n of o.callerSecrets) all[n] = '***';
    return all;
  };
  while (done.size < entries.length) {
    const next = entries.find((e) => !done.has(e.key) && strList(get(e.value, 'needs')).every((n) => done.has(n) || !entries.some((x) => x.key === n)));
    if (!next) break;
    done.add(next.key);
    const job = next.value;
    const id = next.key;
    const needs = strList(get(job, 'needs'));
    const needsCtx: Record<string, Val> = {};
    for (const n of needs) {
      const oc = outcomes[n];
      if (oc) needsCtx[n] = { result: oc.result, outputs: oc.outputs };
    }
    const anyFailed = needs.some((n) => ['failure', 'cancelled'].includes(outcomes[n]?.result ?? ''));
    const anySkipped = needs.some((n) => outcomes[n]?.result === 'skipped');
    const baseEnv = (extra: Record<string, Val>): ExprEnv => ({
      vars: {
        github: ghContext(st, o.inputs),
        env: { ...wfEnv, ...extra },
        vars: st.hub.vars,
        secrets: baseSecrets(),
        inputs: o.inputs,
        needs: needsCtx,
      },
      success: () => !anyFailed && !anySkipped,
      failure: () => anyFailed,
      cancelled: () => false,
      hashFiles: (p) => hashFilesOf(st.tree, p),
    });
    const guardEnv = baseEnv({});
    const jobIf = str(get(job, 'if'));
    let runIt: boolean;
    try {
      runIt = jobIf ? evalCondition(jobIf, guardEnv) : guardEnv.success();
    } catch {
      runIt = false;
    }
    const baseName = str(get(job, 'name')) ?? id;
    const skip = (): JobOutcome => {
      st.run.jobs.push({ id, name: `${o.prefix}${baseName}`, needs, status: 'completed', conclusion: 'skipped', steps: [], environment: null, outputs: {}});
      return { conclusion: 'skipped', outputs: {}, result: 'skipped' };
    };
    // a needed job still waits for a reviewer: this one has not started either
    if (needs.some((n) => outcomes[n]?.result === 'waiting')) {
      st.run.jobs.push({ id, name: `${o.prefix}${baseName}`, needs, status: 'waiting', conclusion: 'waiting', steps: [], environment: null, outputs: {} });
      outcomes[id] = { conclusion: 'waiting', outputs: {}, result: 'waiting' };
      continue;
    }
    if (!runIt) {
      outcomes[id] = skip();
      continue;
    }
    // reusable workflow call
    const usesWf = str(get(job, 'uses'));
    if (usesWf) {
      outcomes[id] = callReusable(st, job, id, usesWf, guardEnv, o, needs);
      continue;
    }
    const combos = expandMatrix(get(job, 'strategy'), guardEnv);
    const failFast = toJs(get(get(job, 'strategy'), 'fail-fast')) !== false;
    let failed = false;
    let waiting = false;
    let lastOutputs: Record<string, string> = {};
    const jobRuns: JobRun[] = [];
    for (const combo of combos) {
      const hasMatrix = Object.keys(combo.values).length > 0;
      const sfx = hasMatrix ? ` (${Object.values(combo.values).map(toStr).join(', ')})` : '';
      const mEnv: ExprEnv = { ...guardEnv, vars: { ...guardEnv.vars, matrix: combo.values, strategy: { 'fail-fast': failFast, 'job-index': 0 } } };
      const nameNode = get(job, 'name');
      let name = `${o.prefix}${id}${sfx}`;
      if (nameNode && isScalar(nameNode)) name = `${o.prefix}${interpolate(nameNode.raw, mEnv)}${nameNode.raw.includes('matrix.') ? '' : sfx}`;
      if (failed && failFast) {
        jobRuns.push({ id, name, needs, status: 'completed', conclusion: 'cancelled', steps: [], environment: null, outputs: {} });
        continue;
      }
      const jr = runOneJob(st, job, id, name, needs, mEnv, o);
      jobRuns.push(jr);
      if (jr.conclusion === 'failure') failed = true;
      if (jr.conclusion === 'waiting') waiting = true;
      lastOutputs = jr.outputs;
    }
    st.run.jobs.push(...jobRuns);
    const result = failed ? 'failure' : waiting ? 'waiting' : jobRuns.every((j) => j.conclusion === 'cancelled') ? 'cancelled' : 'success';
    outcomes[id] = { conclusion: result as JobRun['conclusion'], outputs: lastOutputs, result };
  }
  return outcomes;
}

function callReusable(st: RunState, job: YNode, id: string, uses: string, env: ExprEnv, o: { prefix: string; inputs: Record<string, Val>; secrets: Record<string, Val> | 'inherit'; callerSecrets: string[] }, needs: string[]): JobOutcome {
  const label = `${o.prefix}${str(get(job, 'name')) ?? id}`;
  if (!uses.startsWith('./')) {
    st.run.jobs.push({ id, name: label, needs, status: 'completed', conclusion: 'success', steps: [{ name: `Call ${uses}`, conclusion: 'success', log: ['(simulated) workflow in another repository: not expanded'] }], environment: null, outputs: {} });
    return { conclusion: 'success', outputs: {}, result: 'success' };
  }
  const text = st.tree[uses.slice(2)];
  const doc = text ? parseWorkflow(text).root : null;
  if (!doc) {
    st.run.jobs.push({ id, name: label, needs, status: 'completed', conclusion: 'failure', steps: [{ name: `Call ${uses}`, conclusion: 'failure', log: [`workflow file not found: ${uses}`] }], environment: null, outputs: {} });
    return { conclusion: 'failure', outputs: {}, result: 'failure' };
  }
  const callDef = get(get(doc, 'on'), 'workflow_call');
  const withVals = (toJs(get(job, 'with')) as Record<string, unknown> | undefined) ?? {};
  const inputs: Record<string, Val> = {};
  const inDefs = get(callDef, 'inputs');
  if (isMap(inDefs)) {
    for (const d of inDefs.entries) {
      const given = withVals[d.key];
      const def = toJs(get(d.value, 'default'));
      const v = given !== undefined ? (typeof given === 'string' ? interpolate(given, env) : (given as Val)) : ((def as Val | undefined) ?? null);
      inputs[d.key] = v;
    }
  }
  const secretsNode = get(job, 'secrets');
  const callerHas = st.ev.noSecrets ? [] : o.callerSecrets;
  let passed: string[] = [];
  if (isScalar(secretsNode) && secretsNode.raw === 'inherit') passed = callerHas;
  else if (isMap(secretsNode)) passed = secretsNode.entries.filter((e) => isScalar(e.value) && expressionsAvailable(e.value.raw, callerHas)).map((e) => e.key);
  const before = st.run.jobs.length;
  const out = runJobs(st, doc, { prefix: `${label} / `, inputs, secrets: 'inherit', callerSecrets: passed });
  const mine = st.run.jobs.slice(before);
  const bad = mine.some((j) => j.conclusion === 'failure');
  const wait = mine.some((j) => j.conclusion === 'waiting');
  const result = bad ? 'failure' : wait ? 'waiting' : mine.length && mine.every((j) => j.conclusion === 'skipped') ? 'skipped' : 'success';
  const outputs: Record<string, string> = {};
  const outDefs = get(callDef, 'outputs');
  if (isMap(outDefs)) {
    for (const d of outDefs.entries) {
      const expr = str(get(d.value, 'value')) ?? '';
      const jobsCtx: Record<string, Val> = {};
      for (const [k, v] of Object.entries(out)) jobsCtx[k] = { result: v.result, outputs: v.outputs };
      outputs[d.key] = interpolate(expr, { ...env, vars: { ...env.vars, jobs: jobsCtx } });
    }
  }
  return { conclusion: result as JobRun['conclusion'], outputs, result };
}

/** `${{ secrets.X }}` forwarded to a reusable workflow: X must exist in the caller. */
function expressionsAvailable(raw: string, have: string[]): boolean {
  const m = /secrets\.([\w-]+)/.exec(raw);
  return m ? have.includes(m[1] as string) : true;
}

function runOneJob(st: RunState, job: YNode, id: string, name: string, needs: string[], mEnv: ExprEnv, o: { prefix: string; inputs: Record<string, Val>; secrets: Record<string, Val> | 'inherit'; callerSecrets: string[] }): JobRun {
  const envNode = get(job, 'environment');
  const envName = isScalar(envNode) ? interpolate(envNode.raw, mEnv) : str(get(envNode, 'name')) ?? null;
  const jr: JobRun = { id, name, needs, status: 'completed', conclusion: 'success', steps: [], environment: envName, outputs: {} };
  const settings = envName ? st.hub.envs[envName] : undefined;
  if (envName && settings) {
    if (settings.branches.length && !filterMatch(settings.branches, st.ev.tag ?? st.ev.branch)) {
      jr.conclusion = 'failure';
      jr.steps.push({ name: 'Set up job', conclusion: 'failure', log: [`Branch "${st.ev.tag ?? st.ev.branch}" is not allowed to deploy to ${envName} due to environment protection rules.`] });
      return jr;
    }
    if (settings.reviewers.length && !st.approved.includes(envName)) {
      jr.status = 'waiting';
      jr.conclusion = 'waiting';
      jr.steps.push({ name: 'Waiting for review', conclusion: 'skipped', log: [`Waiting for approval from: ${settings.reviewers.join(', ')} (environment ${envName})`] });
      return jr;
    }
  }
  const secretNames = new Set<string>(['GITHUB_TOKEN']);
  if (!st.ev.noSecrets) {
    const inheritAll = o.secrets === 'inherit';
    for (const n of inheritAll ? o.callerSecrets : []) secretNames.add(n);
    if (!o.prefix) for (const n of st.hub.secrets) secretNames.add(n);
    for (const n of settings?.secrets ?? []) secretNames.add(n);
  }
  const secretsCtx: Record<string, Val> = {};
  for (const n of secretNames) secretsCtx[n] = '***';
  const jobEnvRaw = (toJs(get(job, 'env')) as Record<string, unknown> | undefined) ?? {};
  const steps = get(job, 'steps');
  const stepsCtx: Record<string, Val> = {};
  const jobStatus = { failed: false };
  const baseVars = { ...mEnv.vars, secrets: secretsCtx, steps: stepsCtx, job: { status: 'success' }, runner: { os: 'Linux', arch: 'X64' } };
  let checkedOut = false;
  const cacheSaves: Array<{ key: string; label: string }> = [];
  const mkEnv = (extra: Record<string, Val>): ExprEnv => ({
    ...mEnv,
    vars: { ...baseVars, env: { ...(mEnv.vars.env as Record<string, Val>), ...extra } },
    success: () => !jobStatus.failed,
    failure: () => jobStatus.failed,
    cancelled: () => false,
  });
  // env with the job's own env resolved
  const jobEnv: Record<string, Val> = {};
  const jobEnvSecrets: Record<string, string[]> = {};
  const secretRefs = (raw: unknown): string[] => (typeof raw === 'string' ? [...raw.matchAll(/secrets\.([\w-]+)/g)].map((m) => m[1] as string) : []);
  for (const [k, v] of Object.entries(jobEnvRaw)) {
    jobEnv[k] = typeof v === 'string' ? safeInterp(v, mkEnv({})) : (v as Val);
    jobEnvSecrets[k] = secretRefs(v).filter((n) => !secretNames.has(n));
  }
  if (!isSeq(steps)) return jr;
  for (const stepNode of steps.items) {
    const uses = str(get(stepNode, 'uses'));
    const run = str(get(stepNode, 'run'));
    const sid = str(get(stepNode, 'id'));
    const stepEnvRaw = (toJs(get(stepNode, 'env')) as Record<string, unknown> | undefined) ?? {};
    const stepEnvVals: Record<string, Val> = { ...jobEnv };
    const missingByVar: Record<string, string[]> = { ...jobEnvSecrets };
    const pre = mkEnv(stepEnvVals);
    for (const [k, v] of Object.entries(stepEnvRaw)) {
      stepEnvVals[k] = typeof v === 'string' ? safeInterp(v, pre) : (v as Val);
      missingByVar[k] = secretRefs(v).filter((n) => !secretNames.has(n));
    }
    const env = mkEnv(stepEnvVals);
    const display = str(get(stepNode, 'name')) ? safeInterp(str(get(stepNode, 'name')) as string, env) : (uses ? `Run ${uses}` : (run ?? '').split('\n')[0]?.slice(0, 60) ?? 'step');
    const rec: StepRun = { name: display, conclusion: 'success', log: [] };
    const cond = str(get(stepNode, 'if'));
    let go: boolean;
    try {
      go = cond ? evalCondition(cond, env) : !jobStatus.failed;
    } catch (e) {
      go = false;
      rec.log.push(`if: ${e instanceof ExprError ? e.message : String(e)}`);
    }
    if (!go) {
      rec.conclusion = 'skipped';
      jr.steps.push(rec);
      if (sid) stepsCtx[sid] = { outcome: 'skipped', conclusion: 'skipped', outputs: {} };
      continue;
    }
    let ok = true;
    let outputs: Record<string, string> = {};
    if (uses) {
      const w = (toJs(get(stepNode, 'with')) as Record<string, unknown> | undefined) ?? {};
      const withVals: Record<string, string> = {};
      for (const [k, v] of Object.entries(w)) withVals[k] = typeof v === 'string' ? safeInterp(v, env) : String(v);
      const r = simulateUses(st, uses, withVals, env, { checkedOut, secretNames, cacheSaves, secretRefsOf: Object.values(w).flatMap(secretRefs) });
      ok = r.ok;
      outputs = r.outputs;
      rec.log.push(...r.log);
      if (uses.startsWith('actions/checkout@')) checkedOut = true;
    } else if (run) {
      const text = safeInterp(run, env);
      const missing: string[] = [];
      for (const n of secretRefs(run)) if (!secretNames.has(n)) missing.push(n);
      const firstCmd = text.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#')) ?? '';
      const usesCloudCli = text.split('\n').some((l) => CLOUD_CLI.test(l.trim()));
      for (const [k, names] of Object.entries(missingByVar)) {
        if (names.length && (new RegExp(`\\$\\{?${k}\\b`).test(text) || usesCloudCli) && !/^echo\b/.test(firstCmd)) missing.push(...names);
      }
      const r = shellOutcome(text, st.tree, { checkedOut, secretsMissing: [...new Set(missing)] });
      ok = r.ok;
      outputs = r.outputs;
      rec.log.push(...r.log);
    }
    const coe = toJs(get(stepNode, 'continue-on-error'));
    rec.conclusion = ok ? 'success' : 'failure';
    if (!ok && coe === true) rec.log.push('(continue-on-error: the job goes on)');
    if (!ok && coe !== true) {
      jobStatus.failed = true;
      jr.conclusion = 'failure';
    }
    if (sid) stepsCtx[sid] = { outcome: ok ? 'success' : 'failure', conclusion: ok || coe === true ? 'success' : 'failure', outputs };
    jr.steps.push(rec);
  }
  // job outputs
  const outs = get(job, 'outputs');
  if (isMap(outs)) {
    const fin = mkEnv({});
    for (const e of outs.entries) jr.outputs[e.key] = isScalar(e.value) ? safeInterp(e.value.raw, fin) : '';
  }
  // post steps: save caches only when the job succeeded
  if (jr.conclusion !== 'failure') {
    for (const c of cacheSaves) {
      st.hub.cache[c.key] = true;
      jr.steps.push({ name: `Post ${c.label}`, conclusion: 'success', log: [`Cache saved with key: ${c.key}`] });
    }
  }
  if (jr.conclusion === 'success') {
    const uploads = jr.steps.flatMap((s) => s.log.filter((l) => l.startsWith('Artifact uploaded: ')).map((l) => l.slice('Artifact uploaded: '.length)));
    st.run.artifacts.push(...uploads);
  }
  return jr;
}

function safeInterp(text: string, env: ExprEnv): string {
  try {
    return interpolate(text, env);
  } catch {
    return text;
  }
}

function simulateUses(
  st: RunState,
  uses: string,
  w: Record<string, string>,
  env: ExprEnv,
  c: { checkedOut: boolean; secretNames: Set<string>; cacheSaves: Array<{ key: string; label: string }>; secretRefsOf: string[] },
): { ok: boolean; log: string[]; outputs: Record<string, string> } {
  const name = uses.replace(/@.*$/, '');
  const res = (ok: boolean, ...log: string[]) => ({ ok, log, outputs: {} as Record<string, string> });
  const missing = c.secretRefsOf.filter((n) => !c.secretNames.has(n));
  if (AUTH_ACTIONS.test(uses) && missing.length) return res(false, `Error: Input required and not supplied: ${missing.join(', ')} (the secret is empty here)`);
  if (name === 'actions/checkout') return res(true, `Checked out ${w.ref ?? st.ev.branch} at ${st.ev.sha.slice(0, 7)}`);
  if (name === 'actions/cache' || /^actions\/setup-(python|node|java|go|dotnet)$/.test(name)) {
    let key: string;
    let restore: string[] = [];
    let label = uses;
    if (name === 'actions/cache') {
      key = w.key ?? '';
      restore = (w['restore-keys'] ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
      if (!key) return res(false, 'Error: Input required and not supplied: key');
    } else {
      const kind = w.cache;
      const tool = name.replace('actions/setup-', '');
      if (!kind) return res(true, `Set up ${tool} ${w[`${tool}-version`] ?? ''}`.trim());
      const lock = kind === 'pip' ? ['**/requirements*.txt', '**/pyproject.toml'] : kind === 'npm' ? ['**/package-lock.json'] : kind === 'pnpm' ? ['**/pnpm-lock.yaml'] : kind === 'yarn' ? ['**/yarn.lock'] : ['**/*.lock'];
      const h = hashFilesOf(st.tree, lock);
      if (!h) return res(false, `Error: Dependencies file is not found in the repository. Supported file pattern: ${lock.join(', ')}`);
      key = `setup-${tool}-Linux-${kind}-${h}`;
      label = `${uses} (cache: ${kind})`;
      restore = [`setup-${tool}-Linux-${kind}-`];
    }
    const log: string[] = [];
    const exact = st.hub.cache[key] === true;
    const partial = !exact ? Object.keys(st.hub.cache).find((k) => restore.some((p) => k.startsWith(p))) : undefined;
    const outputs: Record<string, string> = { 'cache-hit': exact ? 'true' : 'false' };
    if (exact) log.push(`Cache hit for: ${key}`, 'Cache restored successfully');
    else if (partial) {
      log.push(`Cache hit for restore-key: ${partial}`, 'Cache restored (partial match): only changed dependencies are downloaded');
    } else log.push(`Cache not found for input keys: ${[key, ...restore].join(', ')}`);
    if (!exact) c.cacheSaves.push({ key, label });
    return { ok: true, log, outputs };
  }
  if (name === 'actions/upload-artifact') {
    const art = w.name ?? 'artifact';
    if (!w.path) return res(false, 'Error: Input required and not supplied: path');
    return res(true, `Artifact uploaded: ${art}`);
  }
  if (name === 'actions/download-artifact') {
    const art = w.name;
    if (art && !st.run.artifacts.includes(art)) return res(false, `Error: Unable to find any artifacts for the associated workflow (artifact "${art}" was not uploaded earlier in this run, or its job is not in "needs")`);
    return res(true, `Downloaded artifact ${art ?? '(all)'}`);
  }
  if (/^actions\/setup-/.test(name)) return res(true, `Set up ${name.replace('actions/setup-', '')}`);
  void env;
  return res(true, `(simulated) ${name}: assumed to succeed`);
}

// ---------------------------------------------------------------------------------------------------------------
// public: start workflows for an event

function newRun(hub: Hub, wfName: string, path: string, ev: TriggerEvent, rr?: Repo): Run {
  const run: Run = {
    id: hub.nextRun++,
    workflow: wfName,
    path,
    event: ev.name,
    branch: ev.tag ?? ev.branch,
    sha: ev.sha,
    actor: ev.actor,
    title: ev.pr ? ev.pr.title : ev.release ? ev.release.title : rr && ev.name === 'push' && rr.commits[ev.sha] ? subject(commitOf(rr, ev.sha)) : '',
    status: 'completed',
    conclusion: 'success',
    jobs: [],
    artifacts: [],
    approved: [],
    concurrencyGroup: null,
    inputs: ev.inputs ?? {},
    pr: ev.pr?.n ?? null,
    note: '',
    trigger: ev,
  };
  return run;
}

function finish(run: Run) {
  const bad = run.jobs.some((j) => j.conclusion === 'failure');
  const wait = run.jobs.some((j) => j.conclusion === 'waiting');
  run.conclusion = bad ? 'failure' : wait ? 'waiting' : run.jobs.length && run.jobs.every((j) => j.conclusion === 'cancelled') ? 'cancelled' : 'success';
  run.status = wait && !bad ? 'waiting' : 'completed';
}

/** Execute one workflow file for one event. `approved` lists environments whose reviewers already approved. */
export function simulateRun(s: Session, rr: Repo, hub: Hub, path: string, text: string, ev: TriggerEvent, approved: string[] = [], reuse?: Run): Run {
  const parsed = parseWorkflow(text);
  const wfName = (parsed.root && str(get(parsed.root, 'name'))) || path.replace('.github/workflows/', '');
  const tree = treeOf(rr, ev.sha);
  const run = reuse ?? newRun(hub, wfName, path, ev, rr);
  if (reuse) {
    run.jobs = [];
    run.artifacts = [];
  }
  run.approved = [...approved];
  const errors = validateWorkflow(text, { files: tree, path }).filter((d) => d.severity === 'error');
  if (errors.length || !parsed.root) {
    run.note = `Invalid workflow file: ${path} (line ${errors[0]?.line ?? 1}): ${errors[0]?.message ?? 'cannot be read'}`;
    run.conclusion = 'failure';
    run.status = 'completed';
    return run;
  }
  const st: RunState = { s, rr, hub, ev, run, tree, approved, wfName };
  const inputs: Record<string, Val> = {};
  const wd = get(get(parsed.root, 'on'), 'workflow_dispatch');
  const defs = get(wd, 'inputs');
  if (isMap(defs)) for (const d of defs.entries) inputs[d.key] = ev.inputs?.[d.key] ?? (str(get(d.value, 'default')) ?? '');
  if (!reuse) applyConcurrency(st, parsed.root, inputs);
  runJobs(st, parsed.root, { prefix: '', inputs, secrets: 'inherit', callerSecrets: hub.secrets });
  finish(run);
  return run;
}

/** Concurrency: a new run cancels the waiting runs of the same group when cancel-in-progress is on. */
function applyConcurrency(st: RunState, doc: YNode, inputs: Record<string, Val>) {
  const { hub, run } = st;
  const conc = get(doc, 'concurrency');
  if (!conc) return;
  const env: ExprEnv = { vars: { github: ghContext(st, inputs), inputs, vars: hub.vars }, success: () => true, failure: () => false, cancelled: () => false, hashFiles: () => '' };
  const group = isScalar(conc) ? conc.raw : str(get(conc, 'group'));
  if (!group) return;
  run.concurrencyGroup = safeInterp(group, env);
  if (safeInterp(str(get(conc, 'cancel-in-progress')) ?? '', env) !== 'true') return;
  for (const old of hub.runs) {
    if (old === run || old.concurrencyGroup !== run.concurrencyGroup || old.status !== 'waiting') continue;
    old.status = 'completed';
    old.conclusion = 'cancelled';
    for (const j of old.jobs) if (j.conclusion === 'waiting') {
      j.conclusion = 'cancelled';
      j.status = 'completed';
    }
  }
}

export function startWorkflows(s: Session, rr: Repo, hub: Hub, ev: TriggerEvent, only?: string): Run[] {
  const tree = ev.name === 'pull_request_target' && ev.base && rr.branches[ev.base] ? treeOf(rr, rr.branches[ev.base] as string) : treeOf(rr, ev.sha);
  const started: Run[] = [];
  for (const [path, text] of workflowFiles(tree)) {
    if (only && path !== only) continue;
    const doc = parseWorkflow(text);
    if (!doc.root) {
      // a broken file: only push-like events report it
      if (ev.name === 'push') {
        const run = newRun(hub, path.replace('.github/workflows/', ''), path, ev, rr);
        run.note = `Invalid workflow file: ${path} (line ${doc.errors[0]?.line ?? 1}): ${doc.errors[0]?.message ?? ''}`;
        run.conclusion = 'failure';
        hub.runs.push(run);
        started.push(run);
      }
      continue;
    }
    if (!triggerMatches(get(doc.root, 'on'), ev)) continue;
    const run = simulateRun(s, rr, hub, path, text, ev);
    hub.runs.push(run);
    started.push(run);
  }
  return started;
}

/** Approve a waiting deployment and continue the run. */
export function approveRun(s: Session, rr: Repo, hub: Hub, run: Run, env: string): void {
  const text = treeOf(rr, run.sha)[run.path];
  if (text === undefined) throw new Error('workflow file is gone');
  simulateRun(s, rr, hub, run.path, text, run.trigger, [...run.approved, env], run);
}

export function rerunRun(s: Session, rr: Repo, hub: Hub, run: Run, failedOnly: boolean): Run {
  void failedOnly;
  const text = treeOf(rr, run.sha)[run.path];
  if (text === undefined) throw new Error('workflow file is gone');
  simulateRun(s, rr, hub, run.path, text, run.trigger, run.approved, run);
  return run;
}

export { truthy };
