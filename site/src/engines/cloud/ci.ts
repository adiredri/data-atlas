import { asArray, finding, isObject, type Analysis, type CloudSession, type Finding } from './types';
import { parseYaml, YamlError } from './yaml';

/**
 * CI pipeline checker for GitHub Actions workflow files (simulated, ADR 0033). Azure Pipelines and GitLab CI have different
 * keys but the same ideas, and the lessons map them. It reads the YAML, builds the job graph and flags the mistakes that cause
 * real incidents: script injection, secrets in the file, unpinned third-party actions, over-wide token permissions,
 * `pull_request_target` that runs untrusted code, broken `needs`, and deploys without protection.
 */

type Obj = Record<string, unknown>;

const SHA = /^[0-9a-f]{40}$/;
const UNTRUSTED = /\$\{\{\s*(github\.event\.(issue\.(title|body)|pull_request\.(title|body|head\.(ref|label|repo\.default_branch))|comment\.body|review\.body|review_comment\.body|pages\.[^}]*\.page_name|commits\.[^}]*\.(message|author\.(email|name))|head_commit\.(message|author\.(email|name))|workflow_run\.(head_branch|head_commit\.message))|github\.head_ref)\s*(\|\|[^}]*)?\}\}/;
const SECRET_NAME = /(password|passwd|secret|token|api[_-]?key|private[_-]?key|credential)/i;
const LITERAL_TOKEN = /(ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[bap]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function eachEnv(env: unknown, cb: (k: string, v: string) => void): void {
  if (isObject(env)) for (const [k, v] of Object.entries(env)) cb(k, typeof v === 'string' ? v : String(v));
}

export function analyzeCi(session: CloudSession): Analysis {
  const findings: Finding[] = [];
  const file = session.setup.files.find((f) => !f.readonly) ?? session.setup.files[0];
  const name = file?.name ?? 'workflow.yml';
  const view: Extract<Analysis['view'], { kind: 'ci' }> = { kind: 'ci', jobs: [], order: [] };
  const empty = (): Analysis => ({ kind: 'ci', parsed: false, findings, facts: {}, view });
  let doc: unknown;
  try {
    doc = parseYaml(session.files[name] ?? file?.content ?? '');
  } catch (e) {
    findings.push(finding('ci-yaml-error', 'error', `ה-YAML ב-${name} אינו תקין. ${(e as YamlError).message}`, { file: name, ...(e instanceof YamlError ? { line: e.line } : {}) }));
    return empty();
  }
  if (!isObject(doc)) {
    findings.push(finding('ci-yaml-error', 'error', 'קובץ ה-workflow חייב להיות אובייקט עם jobs', { file: name }));
    return empty();
  }
  const f = (rule: string, sev: Finding['severity'], msg: string, subject?: string) => findings.push(finding(rule, sev, msg, { file: name, ...(subject ? { subject } : {}) }));
  const on = doc.on ?? doc['true'];
  if (on === undefined || on === null) f('ci-no-trigger', 'error', 'חסר on:, ה-workflow לא יופעל לעולם');
  const events: string[] = typeof on === 'string' ? [on] : Array.isArray(on) ? on.map(String) : isObject(on) ? Object.keys(on) : [];
  if (!isObject(doc.jobs) || Object.keys(doc.jobs).length === 0) {
    f('ci-no-jobs', 'error', 'חסר jobs: עם לפחות job אחד');
    return { ...empty(), parsed: false };
  }
  const jobs = doc.jobs as Obj;
  const top = doc.permissions;
  if (top === 'write-all') f('ci-write-all', 'high', 'permissions: write-all נותן לטוקן הרשאות כתיבה לכל דבר. מגדירים רק מה שצריך');
  const jobIds = Object.keys(jobs);
  const needs = new Map<string, string[]>();
  let steps = 0;
  const usesList: string[] = [];
  let pinned = 0;
  const secretRefs = new Set<string>();
  for (const id of jobIds) {
    const j = jobs[id];
    if (!isObject(j)) {
      f('ci-bad-job', 'error', `ה-job ${id} חייב להיות אובייקט`, id);
      continue;
    }
    const n = [...new Set(asArray(j.needs as string | string[] | undefined).map(String))];
    needs.set(id, n);
    for (const dep of n) if (!jobIds.includes(dep)) f('ci-needs-unknown', 'error', `ה-job ${id} תלוי ב-${dep} שלא קיים`, id);
    const reusable = typeof j.uses === 'string';
    if (!reusable && !j['runs-on']) f('ci-no-runs-on', 'error', `ל-job ${id} חסר runs-on`, id);
    const perms = j.permissions ?? top;
    if (perms === undefined) f('ci-no-permissions', 'medium', `ל-job ${id} אין permissions (גם לא ברמת ה-workflow), והטוקן מקבל את ברירת המחדל של הארגון שעלולה לכלול כתיבה`, id);
    else if (perms === 'write-all') f('ci-write-all', 'high', `ל-job ${id} יש permissions: write-all`, id);
    if (j['continue-on-error'] === true) f('ci-continue-on-error', 'medium', `ב-job ${id} יש continue-on-error: true, ולכן כישלון לא יעצור את הצינור`, id);
    if (j['timeout-minutes'] === undefined && !reusable) f('ci-no-timeout', 'info', `ל-job ${id} אין timeout-minutes, ו-job תקוע ירוץ שש שעות`, id);
    const isDeploy = /deploy|release|publish/i.test(id) || /deploy|release|publish/i.test(str(j.name));
    if (isDeploy && j.environment === undefined) f('ci-deploy-no-environment', 'medium', `ה-job ${id} נראה כמו פריסה בלי environment. בלי environment אין אישור ידני וסודות מוגבלים`, id);
    if (isDeploy && j.concurrency === undefined && doc.concurrency === undefined) f('ci-deploy-no-concurrency', 'low', `ה-job ${id} פורס בלי concurrency, ושתי פריסות יכולות לרוץ במקביל`, id);
    eachEnv(j.env, (k, v) => {
      if (LITERAL_TOKEN.test(v) || (SECRET_NAME.test(k) && v !== '' && !/^\$\{\{/.test(v))) f('ci-hardcoded-secret', 'critical', `המשתנה ${k} ב-job ${id} מכיל סוד כתוב בקובץ. משתמשים ב-\${{ secrets.${k} }}`, id);
    });
    const stepList = asArray(j.steps as Obj[] | undefined);
    if (!reusable && stepList.length === 0) f('ci-no-steps', 'error', `ל-job ${id} אין steps`, id);
    stepList.forEach((s, i) => {
      if (!isObject(s)) return;
      steps++;
      const at = `${id}[${i + 1}]`;
      const uses = str(s.uses);
      if (uses && !uses.startsWith('./') && !uses.startsWith('docker://')) {
        usesList.push(uses);
        const [action, ref] = uses.split('@') as [string, string | undefined];
        if (!ref) f('ci-action-no-ref', 'high', `ב-${at}: ל-${action} אין גרסה אחרי @`, at);
        else if (/^(main|master|develop|dev|HEAD)$/.test(ref)) f('ci-action-branch-ref', 'high', `ב-${at}: ${action}@${ref} מצביע על ענף שמשתנה, ושינוי זדוני שם ירוץ אצלכם`, at);
        else if (SHA.test(ref)) pinned++;
        else {
          const first = action.startsWith('actions/') || action.startsWith('github/');
          if (session.setup.require_sha_pinning || !first) f('ci-action-not-sha', first ? 'low' : 'medium', `ב-${at}: ${action}@${ref} מוצמד לתג, ותגים אפשר להזיז. ${first ? 'נועלים ל-SHA מלא' : 'פעולה של צד שלישי: חובה לנעול ל-SHA מלא'}`, at);
        }
        if (/^actions\/checkout$/.test(action) && events.includes('pull_request_target') && isObject(s.with) && /head/.test(str((s.with as Obj).ref)))
          f('ci-prt-checkout', 'critical', `ב-${at}: pull_request_target עם checkout של קוד ה-PR מריץ קוד לא מהימן עם סודות ועם טוקן כתיבה`, at);
      }
      const run = str(s.run);
      if (run) {
        if (UNTRUSTED.test(run)) f('ci-script-injection', 'critical', `ב-${at}: נתון שהתוקף שולט בו (כותרת, ענף, תגובה) מוזרק ישר ל-run. מעבירים אותו דרך env ומפנים למשתנה`, at);
        if (LITERAL_TOKEN.test(run)) f('ci-hardcoded-secret', 'critical', `ב-${at}: סוד כתוב בתוך הפקודה`, at);
        if (/curl[^\n|]*\|\s*(sudo\s+)?(ba)?sh/.test(run)) f('ci-curl-pipe-shell', 'high', `ב-${at}: curl | sh מריץ קוד מהאינטרנט בלי בדיקה`, at);
      }
      eachEnv(s.env, (k, v) => {
        if (LITERAL_TOKEN.test(v) || (SECRET_NAME.test(k) && v !== '' && !/^\$\{\{/.test(v))) f('ci-hardcoded-secret', 'critical', `המשתנה ${k} ב-${at} מכיל סוד כתוב בקובץ`, at);
      });
      const text = JSON.stringify(s);
      for (const m of text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)) secretRefs.add(m[1] as string);
    });
  }
  // cycles and order (Kahn)
  const indeg = new Map<string, number>(jobIds.map((id) => [id, (needs.get(id) ?? []).filter((d) => jobIds.includes(d)).length]));
  const order: string[] = [];
  const queue = jobIds.filter((id) => indeg.get(id) === 0);
  while (queue.length) {
    const id = queue.shift() as string;
    order.push(id);
    for (const other of jobIds) if ((needs.get(other) ?? []).includes(id)) {
      indeg.set(other, (indeg.get(other) ?? 0) - 1);
      if (indeg.get(other) === 0) queue.push(other);
    }
  }
  const cyclic = order.length < jobIds.length;
  if (cyclic) f('ci-needs-cycle', 'error', `יש מעגל בתלויות needs בין ה-jobs: ${jobIds.filter((id) => !order.includes(id)).join(', ')}`);
  view.order = order;
  for (const id of jobIds) {
    const j = jobs[id];
    if (isObject(j)) view.jobs.push({ id, needs: needs.get(id) ?? [], steps: asArray(j.steps as unknown[] | undefined).length, runsOn: str(j['runs-on']) || '-' });
  }
  return {
    kind: 'ci',
    parsed: true,
    findings,
    facts: { jobs: jobIds.length, steps, events, order, usesCount: usesList.length, pinnedActions: pinned, secretsUsed: [...secretRefs].sort(), acyclic: !cyclic },
    view,
  };
}
