import { asArray, finding, glob, isObject, type Analysis, type CloudSession, type Finding, type IamRequest } from './types';
import { ipInCidr } from './cidr';

/**
 * An IAM policy evaluator in the style of AWS IAM JSON (simplified, and labelled so in the UI):
 *  1. any matching Deny wins (explicit deny);
 *  2. a permissions boundary, if there is one, must also allow the request;
 *  3. otherwise a matching Allow in the identity policy (or in the resource policy) allows;
 *  4. otherwise the request is denied by default (implicit deny).
 * Supported: Action / NotAction, Resource / NotResource, Principal (resource policies), Condition with the common operators
 * (String*, Arn*, Numeric*, Bool, IpAddress, NotIpAddress, Null, Date*, IfExists, ForAnyValue, ForAllValues) and `${key}` variables.
 * Not simulated: cross-account trust, session policies, SCPs of an organisation, service-specific quirks.
 */

export interface Statement {
  Sid?: string;
  Effect?: unknown;
  Action?: unknown;
  NotAction?: unknown;
  Resource?: unknown;
  NotResource?: unknown;
  Principal?: unknown;
  Condition?: unknown;
}

export interface LoadedPolicy {
  file: string;
  role: 'identity' | 'boundary' | 'resource';
  version?: unknown;
  statements: Statement[];
}

type Ctx = Record<string, string | number | boolean | string[]>;

const subst = (s: string, ctx: Ctx): string =>
  s.replace(/\$\{([^}]+)\}/g, (all, key: string) => {
    const k = Object.keys(ctx).find((c) => c.toLowerCase() === key.toLowerCase());
    const v = k ? ctx[k] : undefined;
    return v === undefined ? all : Array.isArray(v) ? (v[0] ?? '') : String(v);
  });

function ctxGet(ctx: Ctx, key: string): string[] | undefined {
  const k = Object.keys(ctx).find((c) => c.toLowerCase() === key.toLowerCase());
  if (!k) return undefined;
  const v = ctx[k];
  return Array.isArray(v) ? v.map(String) : [String(v)];
}

function condOp(op: string, have: string[], want: string[], ctx: Ctx): boolean {
  const values = want.map((w) => subst(w, ctx));
  const any = (f: (h: string, w: string) => boolean) => have.some((h) => values.some((w) => f(h, w)));
  const num = (f: (a: number, b: number) => boolean) => any((h, w) => Number.isFinite(Number(h)) && Number.isFinite(Number(w)) && f(Number(h), Number(w)));
  switch (op) {
    case 'StringEquals':
      return any((h, w) => h === w);
    case 'StringEqualsIgnoreCase':
      return any((h, w) => h.toLowerCase() === w.toLowerCase());
    case 'StringLike':
    case 'ArnLike':
      return any((h, w) => glob(w, h));
    case 'ArnEquals':
      return any((h, w) => h === w || glob(w, h));
    case 'NumericEquals':
      return num((a, b) => a === b);
    case 'NumericLessThan':
      return num((a, b) => a < b);
    case 'NumericLessThanEquals':
      return num((a, b) => a <= b);
    case 'NumericGreaterThan':
      return num((a, b) => a > b);
    case 'NumericGreaterThanEquals':
      return num((a, b) => a >= b);
    case 'DateLessThan':
      return any((h, w) => h < w);
    case 'DateGreaterThan':
      return any((h, w) => h > w);
    case 'Bool':
      return any((h, w) => h.toLowerCase() === w.toLowerCase());
    case 'IpAddress':
      return any((h, w) => ipInCidr(h, w));
    default:
      throw new Error(`אופרטור תנאי לא מוכר: ${op}`);
  }
}

const NEGATED: Record<string, string> = {
  StringNotEquals: 'StringEquals',
  StringNotEqualsIgnoreCase: 'StringEqualsIgnoreCase',
  StringNotLike: 'StringLike',
  ArnNotLike: 'ArnLike',
  ArnNotEquals: 'ArnEquals',
  NumericNotEquals: 'NumericEquals',
  NotIpAddress: 'IpAddress',
};

const OPERATORS = new Set([
  ...['StringEquals', 'StringEqualsIgnoreCase', 'StringLike', 'ArnLike', 'ArnEquals', 'Bool', 'IpAddress', 'Null', 'DateLessThan', 'DateGreaterThan'],
  ...['NumericEquals', 'NumericLessThan', 'NumericLessThanEquals', 'NumericGreaterThan', 'NumericGreaterThanEquals'],
  ...Object.keys(NEGATED),
]);

/** Why a Condition cannot be evaluated, or null. Without this a misspelt operator would silently disable a Deny. */
function conditionError(cond: unknown): string | null {
  if (cond === undefined || cond === null) return null;
  if (!isObject(cond)) return 'Condition חייב להיות אובייקט';
  for (const [op, keys] of Object.entries(cond)) {
    if (!OPERATORS.has(op.replace(/^(ForAnyValue|ForAllValues):/, '').replace(/IfExists$/, ''))) return `אופרטור תנאי לא מוכר: ${op}`;
    if (!isObject(keys)) return `Condition.${op} חייב להיות אובייקט של מפתחות`;
  }
  return null;
}

/** Do all the conditions of a statement hold for this request? (operators are ANDed, values of one key are ORed) */
export function conditionHolds(cond: unknown, ctx: Ctx): boolean {
  if (cond === undefined || cond === null) return true;
  if (!isObject(cond)) throw new Error('Condition חייב להיות אובייקט');
  for (const [rawOp, keys] of Object.entries(cond)) {
    if (!isObject(keys)) throw new Error(`Condition.${rawOp} חייב להיות אובייקט של מפתחות`);
    let op = rawOp;
    let setOp: 'ForAnyValue' | 'ForAllValues' | null = null;
    const sm = /^(ForAnyValue|ForAllValues):(.+)$/.exec(op);
    if (sm) {
      setOp = sm[1] as 'ForAnyValue' | 'ForAllValues';
      op = sm[2] as string;
    }
    const ifExists = op.endsWith('IfExists');
    if (ifExists) op = op.slice(0, -'IfExists'.length);
    for (const [key, wantRaw] of Object.entries(keys)) {
      const have = ctxGet(ctx, key);
      const want = asArray(wantRaw as string | number | boolean | Array<string | number | boolean>).map(String);
      if (op === 'Null') {
        const missing = have === undefined;
        if (want[0]?.toLowerCase() === 'true' ? !missing : missing) return false;
        continue;
      }
      if (have === undefined) {
        if (ifExists) continue;
        // a negated operator is true when the key is absent, every other operator is false
        if (op in NEGATED) continue;
        return false;
      }
      const negated = op in NEGATED;
      const base = NEGATED[op] ?? op;
      let ok: boolean;
      if (setOp === 'ForAllValues') ok = have.every((h) => condOp(base, [h], want, ctx));
      else if (setOp === 'ForAnyValue') ok = have.some((h) => condOp(base, [h], want, ctx));
      else ok = condOp(base, have, want, ctx);
      // negated operators: true only if NO value matches
      if (negated ? (setOp === 'ForAllValues' ? have.some((h) => condOp(base, [h], want, ctx)) : ok) : !ok) return false;
    }
  }
  return true;
}

function principalMatches(p: unknown, who: string | undefined): boolean {
  if (p === '*') return true;
  if (!isObject(p)) return false;
  const ids = Object.values(p).flatMap((v) => asArray(v as string | string[]));
  if (ids.includes('*')) return true;
  if (!who) return false;
  const acct = /^arn:aws:iam::(\d+):/.exec(who)?.[1];
  return ids.some((id) => id === who || (acct && (id === `arn:aws:iam::${acct}:root` || id === acct)) || glob(String(id), who));
}

export function statementMatches(st: Statement, req: IamRequest, kind: LoadedPolicy['role']): boolean {
  const ctx: Ctx = { ...(req.context ?? {}) };
  const actions = asArray(st.Action as string | string[] | undefined);
  const notActions = asArray(st.NotAction as string | string[] | undefined);
  const actionOk = st.NotAction !== undefined ? !notActions.some((a) => glob(String(a), req.action, true)) : actions.some((a) => glob(String(a), req.action, true));
  if (!actionOk) return false;
  const resources = asArray(st.Resource as string | string[] | undefined);
  const notResources = asArray(st.NotResource as string | string[] | undefined);
  const resOk =
    st.NotResource !== undefined
      ? !notResources.some((r) => glob(subst(String(r), ctx), req.resource))
      : st.Resource === undefined
        ? kind === 'resource'
        : resources.some((r) => glob(subst(String(r), ctx), req.resource));
  if (!resOk) return false;
  if (kind === 'resource' && !principalMatches(st.Principal, req.principal)) return false;
  return conditionHolds(st.Condition, ctx);
}

export function loadPolicies(session: CloudSession, findings: Finding[]): LoadedPolicy[] {
  const out: LoadedPolicy[] = [];
  for (const f of session.setup.files) {
    if (!f.name.endsWith('.json')) continue;
    const text = session.files[f.name] ?? f.content;
    let doc: unknown;
    try {
      doc = JSON.parse(text);
    } catch (e) {
      findings.push(finding('iam-invalid-json', 'error', `הקובץ ${f.name} אינו JSON תקין: ${(e as Error).message}`, { file: f.name }));
      continue;
    }
    if (!isObject(doc) || doc.Statement === undefined) {
      findings.push(finding('iam-invalid-policy', 'error', `ב-${f.name} חסר השדה Statement`, { file: f.name }));
      continue;
    }
    const sts = asArray(doc.Statement as Statement | Statement[]);
    const ok: Statement[] = [];
    sts.forEach((st, i) => {
      const where = isObject(st) && st.Sid ? `"${st.Sid}"` : `#${i + 1}`;
      if (!isObject(st)) {
        findings.push(finding('iam-invalid-statement', 'error', `הצהרה ${where} ב-${f.name} אינה אובייקט`, { file: f.name }));
        return;
      }
      if (st.Effect !== 'Allow' && st.Effect !== 'Deny') {
        findings.push(finding('iam-invalid-statement', 'error', `בהצהרה ${where} חסר Effect, והוא חייב להיות "Allow" או "Deny"`, { file: f.name, subject: String(st.Sid ?? i) }));
        return;
      }
      if (st.Action === undefined && st.NotAction === undefined) {
        findings.push(finding('iam-invalid-statement', 'error', `בהצהרה ${where} חסר Action או NotAction`, { file: f.name, subject: String(st.Sid ?? i) }));
        return;
      }
      if (st.Resource === undefined && st.NotResource === undefined && (f.role ?? 'identity') !== 'resource') {
        findings.push(finding('iam-invalid-statement', 'error', `בהצהרה ${where} חסר Resource`, { file: f.name, subject: String(st.Sid ?? i) }));
        return;
      }
      const badCondition = conditionError(st.Condition);
      if (badCondition) {
        findings.push(finding('iam-invalid-condition', 'error', `בהצהרה ${where} ב-${f.name}: ${badCondition}`, { file: f.name, subject: String(st.Sid ?? i) }));
        return;
      }
      ok.push(st);
    });
    out.push({ file: f.name, role: f.role ?? 'identity', version: doc.Version, statements: ok });
  }
  return out;
}

export interface Evaluation {
  decision: 'allow' | 'explicit-deny' | 'implicit-deny';
  why_he: string;
  matched: Array<{ file: string; sid: string; effect: string }>;
}

export function evaluate(req: IamRequest, policies: LoadedPolicy[]): Evaluation {
  const hit: Evaluation['matched'] = [];
  const name = (p: LoadedPolicy, s: Statement, i: number) => ({ file: p.file, sid: s.Sid ?? `#${i + 1}`, effect: String(s.Effect) });
  // 1. explicit deny, in any policy
  for (const p of policies)
    p.statements.forEach((s, i) => {
      try {
        if (s.Effect === 'Deny' && statementMatches(s, req, p.role)) hit.push(name(p, s, i));
      } catch {
        /* an unreadable condition is reported by the analysis, it does not match here */
      }
    });
  if (hit.length) return { decision: 'explicit-deny', matched: hit, why_he: `נדחה במפורש על ידי ההצהרה ${hit[0]?.sid} (Deny תמיד מנצח)` };
  const allow = (role: LoadedPolicy['role']) => {
    const found: Evaluation['matched'] = [];
    for (const p of policies.filter((x) => x.role === role))
      p.statements.forEach((s, i) => {
        try {
          if (s.Effect === 'Allow' && statementMatches(s, req, p.role)) found.push(name(p, s, i));
        } catch {
          /* see above */
        }
      });
    return found;
  };
  const hasBoundary = policies.some((p) => p.role === 'boundary');
  const identity = allow('identity');
  const resource = allow('resource');
  if (hasBoundary && allow('boundary').length === 0) return { decision: 'implicit-deny', matched: [], why_he: 'גבול ההרשאות (permissions boundary) לא מתיר את הבקשה, ולכן היא נדחית גם אם המדיניות מתירה' };
  const granted = [...identity, ...resource];
  if (granted.length) return { decision: 'allow', matched: granted, why_he: `מותר על ידי ההצהרה ${granted[0]?.sid}` };
  return { decision: 'implicit-deny', matched: [], why_he: 'אין הצהרת Allow שמתאימה, ולכן ברירת המחדל היא לדחות' };
}

/** Least-privilege review of the identity and resource policies (heuristics, so they say "looks like"). */
function lint(policies: LoadedPolicy[], findings: Finding[]): void {
  for (const p of policies) {
    if (p.version !== '2012-10-17' && p.role !== 'boundary')
      findings.push(finding('iam-missing-version', 'low', `ב-${p.file} חסר "Version": "2012-10-17". בלי זה משתני מדיניות כמו \${aws:username} לא עובדים`, { file: p.file }));
    p.statements.forEach((s, i) => {
      if (s.Effect !== 'Allow') return;
      const sid = s.Sid ?? `#${i + 1}`;
      const at = { file: p.file, subject: String(sid) };
      const actions = asArray(s.Action as string | string[] | undefined).map(String);
      const resources = asArray(s.Resource as string | string[] | undefined).map(String);
      const star = actions.includes('*');
      const allRes = resources.includes('*');
      if (star && allRes && !s.Condition) findings.push(finding('iam-full-admin', 'critical', `ההצהרה ${sid} נותנת הרשאת מנהל מלאה (Action * על Resource *)`, at));
      else if (star) findings.push(finding('iam-wildcard-action', 'high', `ההצהרה ${sid} מתירה את כל הפעולות (Action "*")`, at));
      const svc = actions.filter((a) => /^[a-z0-9-]+:\*$/i.test(a));
      if (svc.length) findings.push(finding('iam-service-wildcard', 'medium', `ההצהרה ${sid} מתירה את כל הפעולות של שירות שלם (${svc.join(', ')})`, at));
      if (allRes && !star) findings.push(finding('iam-wildcard-resource', 'medium', `ההצהרה ${sid} חלה על כל המשאבים (Resource "*")`, at));
      if (s.NotAction !== undefined) findings.push(finding('iam-allow-notaction', 'high', `ההצהרה ${sid} משתמשת ב-Allow עם NotAction, כלומר מתירה כמעט הכול`, at));
      if (s.NotResource !== undefined) findings.push(finding('iam-allow-notresource', 'high', `ההצהרה ${sid} משתמשת ב-Allow עם NotResource, כלומר חלה על כמעט כל משאב`, at));
      if (actions.some((a) => /^iam:(passrole|\*)$/i.test(a)) && allRes) findings.push(finding('iam-passrole-wildcard', 'high', `ההצהרה ${sid} מאפשרת iam:PassRole על כל תפקיד, וזו דרך להסלמת הרשאות`, at));
      if (p.role === 'resource' && s.Principal !== undefined && principalMatches(s.Principal, undefined) && !s.Condition)
        findings.push(finding('iam-public-principal', 'critical', `ההצהרה ${sid} מתירה לכל העולם (Principal "*") בלי תנאי`, at));
    });
  }
}

export function analyzeIam(session: CloudSession): Analysis {
  const findings: Finding[] = [];
  const policies = loadPolicies(session, findings);
  const rows: Extract<Analysis['view'], { kind: 'iam' }>['rows'] = [];
  const decisions: Record<string, string> = {};
  const parsed = policies.length > 0 && !findings.some((f) => f.severity === 'error');
  for (const req of session.setup.requests ?? []) {
    const ev = evaluate(req, policies);
    decisions[req.id] = ev.decision;
    rows.push({ id: req.id, label_he: req.label_he, action: req.action, resource: req.resource, decision: ev.decision, why_he: ev.why_he });
  }
  lint(policies, findings);
  const allowed = new Set<string>();
  for (const p of policies.filter((x) => x.role === 'identity'))
    for (const s of p.statements) if (s.Effect === 'Allow') for (const a of asArray(s.Action as string | string[] | undefined)) allowed.add(String(a));
  return {
    kind: 'iam',
    parsed,
    findings,
    facts: { decisions, allowedActions: [...allowed].sort(), statementCount: policies.reduce((n, p) => n + p.statements.length, 0) },
    view: { kind: 'iam', rows },
  };
}
