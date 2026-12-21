import { asArray, finding, isObject, type Analysis, type CloudSession, type Finding } from './types';
import { parseYamlDocs, YamlError } from './yaml';

/**
 * Kubernetes manifest validator (simulated, ADR 0032). It does not talk to a cluster and does not know every API: it checks the
 * things reviewers check by eye: names and labels, selectors that match, images that are pinned, resource requests and limits,
 * probes, security context, secrets in env vars, Services that find their pods, Ingress and HPA targets, and RBAC that is too wide.
 */

type Obj = Record<string, unknown>;

const WORKLOADS = new Set(['Deployment', 'StatefulSet', 'DaemonSet', 'Job', 'CronJob', 'ReplicaSet', 'Pod']);
const DEPRECATED_API: Record<string, string> = {
  'extensions/v1beta1': 'apps/v1 (או networking.k8s.io/v1 ל-Ingress)',
  'apps/v1beta1': 'apps/v1',
  'apps/v1beta2': 'apps/v1',
  'networking.k8s.io/v1beta1': 'networking.k8s.io/v1',
  'rbac.authorization.k8s.io/v1beta1': 'rbac.authorization.k8s.io/v1',
  'batch/v1beta1': 'batch/v1',
  'policy/v1beta1': 'policy/v1',
};
const DNS_LABEL = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;
const SECRET_NAME = /(password|passwd|secret|token|api[_-]?key|private[_-]?key|credential)/i;

/** "500m" -> 0.5, "2" -> 2 (cpu cores); "256Mi", "1Gi", "128M" -> bytes. null when the quantity is invalid. */
export function parseQuantity(q: unknown): number | null {
  if (typeof q === 'number') return q;
  if (typeof q !== 'string') return null;
  const m = /^(\d+(?:\.\d+)?)(m|k|Ki|M|Mi|G|Gi|T|Ti|P|Pi|E|Ei)?$/.exec(q);
  if (!m) return null;
  const n = Number(m[1]);
  const mult: Record<string, number> = { m: 1e-3, k: 1e3, Ki: 1024, M: 1e6, Mi: 1024 ** 2, G: 1e9, Gi: 1024 ** 3, T: 1e12, Ti: 1024 ** 4, P: 1e15, Pi: 1024 ** 5, E: 1e18, Ei: 1024 ** 6 };
  return n * (m[2] ? (mult[m[2]] as number) : 1);
}

interface Doc {
  obj: Obj;
  kind: string;
  name: string;
  ns: string;
  ref: string;
  line: number;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const labelsOf = (o: unknown): Record<string, string> => (isObject(o) && isObject(o.labels) ? Object.fromEntries(Object.entries(o.labels).map(([k, v]) => [k, String(v)])) : {});
const subset = (sel: Record<string, string>, labels: Record<string, string>) => Object.keys(sel).length > 0 && Object.entries(sel).every(([k, v]) => labels[k] === v);

function podSpec(d: Doc): { spec: Obj; labels: Record<string, string>; meta: Obj } | null {
  const o = d.obj;
  if (d.kind === 'Pod') return isObject(o.spec) ? { spec: o.spec, labels: labelsOf(o.metadata), meta: isObject(o.metadata) ? o.metadata : {} } : null;
  const s = isObject(o.spec) ? o.spec : {};
  const tpl = d.kind === 'CronJob' ? (isObject(s.jobTemplate) && isObject(s.jobTemplate.spec) && isObject(s.jobTemplate.spec.template) ? s.jobTemplate.spec.template : null) : isObject(s.template) ? s.template : null;
  if (!tpl || !isObject(tpl.spec)) return null;
  return { spec: tpl.spec, labels: labelsOf(tpl.metadata), meta: isObject(tpl.metadata) ? tpl.metadata : {} };
}

export function analyzeK8s(session: CloudSession): Analysis {
  const findings: Finding[] = [];
  const file = session.setup.files.find((f) => !f.readonly) ?? session.setup.files[0];
  const name = file?.name ?? 'manifest.yaml';
  const view: Extract<Analysis['view'], { kind: 'k8s' }> = { kind: 'k8s', objects: [] };
  const empty = (): Analysis => ({ kind: 'k8s', parsed: false, findings, facts: {}, view });
  let raw: ReturnType<typeof parseYamlDocs>;
  try {
    raw = parseYamlDocs(session.files[name] ?? file?.content ?? '');
  } catch (e) {
    findings.push(finding('k8s-yaml-error', 'error', `ה-YAML ב-${name} אינו תקין. ${(e as YamlError).message}`, { file: name, ...(e instanceof YamlError ? { line: e.line } : {}) }));
    return empty();
  }
  const docs: Doc[] = [];
  for (const d of raw) {
    if (!isObject(d.value)) {
      findings.push(finding('k8s-not-an-object', 'error', `מסמך YAML שמתחיל בשורה ${d.line} אינו אובייקט`, { file: name, line: d.line }));
      continue;
    }
    const o = d.value as Obj;
    const meta = isObject(o.metadata) ? o.metadata : {};
    const kind = str(o.kind);
    const nm = str(meta.name);
    if (!str(o.apiVersion)) findings.push(finding('k8s-missing-apiversion', 'error', `במסמך שמתחיל בשורה ${d.line} חסר apiVersion`, { file: name, line: d.line }));
    if (!kind) findings.push(finding('k8s-missing-kind', 'error', `במסמך שמתחיל בשורה ${d.line} חסר kind`, { file: name, line: d.line }));
    if (kind && !nm && kind !== 'List') findings.push(finding('k8s-missing-name', 'error', `באובייקט ${kind} (שורה ${d.line}) חסר metadata.name`, { file: name, line: d.line }));
    if (nm && !DNS_LABEL.test(nm) && !/^[a-z0-9][-a-z0-9.:]*$/.test(nm)) findings.push(finding('k8s-bad-name', 'error', `השם "${nm}" לא חוקי: רק אותיות קטנות באנגלית, ספרות ומקפים`, { file: name, line: d.line, subject: nm }));
    const ns = str(meta.namespace) || 'default';
    docs.push({ obj: o, kind, name: nm, ns, ref: `${kind}/${nm}`, line: d.line });
    const av = str(o.apiVersion);
    if (av in DEPRECATED_API) findings.push(finding('k8s-deprecated-api', 'high', `${kind} ${nm}: ה-API ${av} הוסר. משתמשים ב-${DEPRECATED_API[av]}`, { file: name, line: d.line, subject: nm }));
  }
  const notes = new Map<string, string[]>();
  const add = (d: Doc, rule: string, sev: Finding['severity'], msg: string) => {
    findings.push(finding(rule, sev, msg, { file: name, line: d.line, subject: d.ref }));
    notes.set(d.ref, [...(notes.get(d.ref) ?? []), rule]);
  };
  const images: string[] = [];
  let containers = 0;
  const podLabels: Array<{ doc: Doc; labels: Record<string, string> }> = [];

  for (const d of docs.filter((x) => WORKLOADS.has(x.kind))) {
    const pod = podSpec(d);
    if (!pod) {
      add(d, 'k8s-no-pod-template', 'error', `${d.ref}: לא נמצאה תבנית פוד (spec.template.spec)`);
      continue;
    }
    podLabels.push({ doc: d, labels: pod.labels });
    const s = isObject(d.obj.spec) ? d.obj.spec : {};
    if (d.kind === 'Deployment' || d.kind === 'StatefulSet' || d.kind === 'DaemonSet' || d.kind === 'ReplicaSet') {
      const sel = isObject(s.selector) && isObject(s.selector.matchLabels) ? Object.fromEntries(Object.entries(s.selector.matchLabels).map(([k, v]) => [k, String(v)])) : null;
      if (!sel) add(d, 'k8s-no-selector', 'error', `${d.ref}: חסר spec.selector.matchLabels`);
      else if (!subset(sel, pod.labels)) add(d, 'k8s-selector-mismatch', 'error', `${d.ref}: ה-selector (${Object.entries(sel).map(([k, v]) => `${k}=${v}`).join(', ')}) לא תואם את התוויות של תבנית הפוד, והמערכת תדחה את האובייקט`);
      if ((d.kind === 'Deployment') && typeof s.replicas === 'number' && s.replicas < 2) add(d, 'k8s-single-replica', 'low', `${d.ref}: replicas: ${s.replicas}. עם עותק אחד כל הפעלה מחדש היא השבתה`);
    }
    if (pod.spec.hostNetwork === true || pod.spec.hostPID === true || pod.spec.hostIPC === true) add(d, 'k8s-host-namespace', 'high', `${d.ref}: הפוד משתמש ברשת או בתהליכים של המארח (hostNetwork / hostPID / hostIPC)`);
    const volumes = new Set(asArray(pod.spec.volumes as Obj[] | undefined).filter(isObject).map((v) => str(v.name)));
    const podSc = isObject(pod.spec.securityContext) ? pod.spec.securityContext : {};
    for (const group of ['initContainers', 'containers'] as const) {
      for (const c of asArray(pod.spec[group] as Obj[] | undefined)) {
        if (!isObject(c)) continue;
        containers++;
        const cn = str(c.name) || '?';
        const where = `${d.ref} (קונטיינר ${cn})`;
        if (!str(c.name)) add(d, 'k8s-container-no-name', 'error', `${d.ref}: לקונטיינר חסר name`);
        const image = str(c.image);
        if (!image) add(d, 'k8s-container-no-image', 'error', `${where}: חסר image`);
        else {
          images.push(image);
          const last = image.split('/').pop() as string;
          if (!image.includes('@sha256:')) {
            if (!last.includes(':')) add(d, 'k8s-image-no-tag', 'high', `${where}: לתמונה ${image} אין תג, וזה כמו latest. נועלים גרסה`);
            else if (last.endsWith(':latest')) add(d, 'k8s-image-latest', 'high', `${where}: התג latest לא קבוע ולא ניתן לשחזור. נועלים גרסה או digest`);
          }
        }
        if (group === 'containers') {
          const res = isObject(c.resources) ? c.resources : {};
          const req = isObject(res.requests) ? res.requests : {};
          const lim = isObject(res.limits) ? res.limits : {};
          if (!req.cpu || !req.memory) add(d, 'k8s-no-requests', 'medium', `${where}: חסרות בקשות משאבים (requests: cpu ו-memory), והמתזמן לא יודע איפה לשבץ`);
          if (!lim.memory) add(d, 'k8s-no-limits', 'medium', `${where}: אין מגבלת זיכרון (limits.memory), וקונטיינר אחד יכול להפיל את הצומת`);
          for (const [kind, q] of [['cpu', 'cpu'], ['memory', 'memory']] as const) {
            const rq = parseQuantity(req[q]);
            const lq = parseQuantity(lim[q]);
            if (req[q] !== undefined && rq === null) add(d, 'k8s-bad-quantity', 'error', `${where}: requests.${kind} = ${String(req[q])} אינו כמות חוקית (למשל 500m, 256Mi)`);
            if (lim[q] !== undefined && lq === null) add(d, 'k8s-bad-quantity', 'error', `${where}: limits.${kind} = ${String(lim[q])} אינו כמות חוקית (למשל 1, 512Mi)`);
            if (rq !== null && lq !== null && rq > lq) add(d, 'k8s-request-gt-limit', 'error', `${where}: הבקשה ל-${kind} גדולה מהמגבלה, והאובייקט יידחה`);
          }
          if (d.kind !== 'Job' && d.kind !== 'CronJob') {
            if (!isObject(c.readinessProbe)) add(d, 'k8s-no-readiness', 'medium', `${where}: אין readinessProbe, ותנועה תגיע לפוד לפני שהוא מוכן`);
            if (!isObject(c.livenessProbe)) add(d, 'k8s-no-liveness', 'low', `${where}: אין livenessProbe, ותהליך תקוע לא יופעל מחדש`);
          }
        }
        const sc = isObject(c.securityContext) ? c.securityContext : {};
        if (sc.privileged === true) add(d, 'k8s-privileged', 'critical', `${where}: privileged: true נותן לקונטיינר גישה כמעט מלאה למארח`);
        if (sc.allowPrivilegeEscalation !== false) add(d, 'k8s-privilege-escalation', 'medium', `${where}: חסר allowPrivilegeEscalation: false`);
        const nonRoot = sc.runAsNonRoot ?? podSc.runAsNonRoot;
        const uid = sc.runAsUser ?? podSc.runAsUser;
        if (nonRoot !== true && !(typeof uid === 'number' && uid > 0)) add(d, 'k8s-run-as-root', 'medium', `${where}: הקונטיינר עלול לרוץ כ-root. מגדירים runAsNonRoot: true`);
        if (sc.readOnlyRootFilesystem !== true && group === 'containers') add(d, 'k8s-writable-rootfs', 'low', `${where}: מערכת הקבצים ניתנת לכתיבה (readOnlyRootFilesystem)`);
        for (const e of asArray(c.env as Obj[] | undefined)) {
          if (isObject(e) && SECRET_NAME.test(str(e.name)) && typeof e.value === 'string' && e.value !== '') add(d, 'k8s-secret-in-env', 'high', `${where}: המשתנה ${str(e.name)} נראה כמו סוד וכתוב כערך ישיר. משתמשים ב-valueFrom.secretKeyRef`);
        }
        for (const vm of asArray(c.volumeMounts as Obj[] | undefined)) {
          if (isObject(vm) && !volumes.has(str(vm.name))) add(d, 'k8s-missing-volume', 'error', `${where}: ה-volumeMount "${str(vm.name)}" מצביע על volume שלא הוגדר`);
        }
      }
    }
  }

  // services, ingresses, autoscalers
  const byRef = new Map(docs.map((x) => [`${x.kind}/${x.ns}/${x.name}`, x]));
  const sas = new Set(docs.filter((x) => x.kind === 'ServiceAccount').map((x) => `${x.ns}/${x.name}`));
  for (const d of docs.filter((x) => x.kind === 'Service')) {
    const s = isObject(d.obj.spec) ? d.obj.spec : {};
    const sel = isObject(s.selector) ? Object.fromEntries(Object.entries(s.selector).map(([k, v]) => [k, String(v)])) : {};
    const targets = podLabels.filter((p) => p.doc.ns === d.ns && subset(sel, p.labels));
    if (Object.keys(sel).length === 0) add(d, 'k8s-service-no-selector', 'medium', `${d.ref}: ל-Service אין selector, ולכן לא יהיו לו נקודות קצה`);
    else if (targets.length === 0) add(d, 'k8s-service-no-endpoints', 'high', `${d.ref}: ה-selector לא תואם אף פוד, אז השירות ריק`);
    else
      for (const p of asArray(s.ports as Obj[] | undefined)) {
        if (!isObject(p)) continue;
        const tp = p.targetPort ?? p.port;
        const cports: Array<{ port: number | undefined; name: string }> = [];
        for (const t of targets) {
          const pod = podSpec(t.doc);
          for (const c of asArray(pod?.spec.containers as Obj[] | undefined)) for (const cp of asArray((isObject(c) ? c.ports : []) as Obj[])) if (isObject(cp)) cports.push({ port: typeof cp.containerPort === 'number' ? cp.containerPort : undefined, name: str(cp.name) });
        }
        if (cports.length && !cports.some((cp) => (typeof tp === 'number' ? cp.port === tp : cp.name === tp)))
          add(d, 'k8s-service-port-mismatch', 'high', `${d.ref}: targetPort ${String(tp)} לא קיים באף קונטיינר של הפודים שנבחרו (הפורטים: ${cports.map((c) => c.port ?? c.name).join(', ')})`);
      }
  }
  for (const d of docs.filter((x) => x.kind === 'Ingress')) {
    const s = isObject(d.obj.spec) ? d.obj.spec : {};
    const backends: Array<{ name: string; port: unknown }> = [];
    const be = (b: unknown) => {
      if (isObject(b) && isObject(b.service)) backends.push({ name: str(b.service.name), port: isObject(b.service.port) ? (b.service.port.number ?? b.service.port.name) : undefined });
    };
    be(s.defaultBackend);
    for (const r of asArray(s.rules as Obj[] | undefined)) if (isObject(r) && isObject(r.http)) for (const p of asArray(r.http.paths as Obj[] | undefined)) if (isObject(p)) be(p.backend);
    for (const b of backends) {
      const svc = byRef.get(`Service/${d.ns}/${b.name}`);
      if (!svc) add(d, 'k8s-ingress-missing-service', 'high', `${d.ref}: ה-Ingress מפנה ל-Service בשם ${b.name} שלא קיים`);
      else {
        const ports = asArray((isObject(svc.obj.spec) ? svc.obj.spec.ports : []) as Obj[]).filter(isObject);
        if (b.port !== undefined && !ports.some((p) => p.port === b.port || p.name === b.port)) add(d, 'k8s-ingress-port-mismatch', 'high', `${d.ref}: ל-Service ${b.name} אין פורט ${String(b.port)}`);
      }
    }
  }
  for (const d of docs.filter((x) => x.kind === 'HorizontalPodAutoscaler')) {
    const s = isObject(d.obj.spec) ? d.obj.spec : {};
    const t = isObject(s.scaleTargetRef) ? s.scaleTargetRef : {};
    if (!byRef.has(`${str(t.kind)}/${d.ns}/${str(t.name)}`)) add(d, 'k8s-hpa-missing-target', 'high', `${d.ref}: ה-HPA מכוון ל-${str(t.kind)}/${str(t.name)} שלא קיים`);
    if (typeof s.minReplicas === 'number' && typeof s.maxReplicas === 'number' && s.minReplicas > s.maxReplicas) add(d, 'k8s-hpa-min-gt-max', 'error', `${d.ref}: minReplicas גדול מ-maxReplicas`);
  }
  for (const d of docs.filter((x) => x.kind === 'Secret')) {
    for (const [k, v] of Object.entries(isObject(d.obj.data) ? d.obj.data : {})) {
      if (typeof v !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(v) || v.length % 4 !== 0) add(d, 'k8s-secret-bad-base64', 'error', `${d.ref}: הערך של data.${k} אינו base64 תקין. לטקסט רגיל משתמשים ב-stringData`);
    }
    if (isObject(d.obj.stringData)) add(d, 'k8s-secret-in-git', 'medium', `${d.ref}: סוד בטקסט גלוי בקובץ שנכנס ל-Git. משתמשים ב-Sealed Secrets, External Secrets או Key Vault`);
  }

  // RBAC
  const roles = new Map(docs.filter((x) => x.kind === 'Role' || x.kind === 'ClusterRole').map((x) => [`${x.kind}/${x.name}`, x]));
  for (const d of docs.filter((x) => x.kind === 'Role' || x.kind === 'ClusterRole')) {
    for (const r of asArray(d.obj.rules as Obj[] | undefined)) {
      if (!isObject(r)) continue;
      const verbs = asArray(r.verbs as string[] | undefined).map(String);
      const resources = asArray(r.resources as string[] | undefined).map(String);
      if (verbs.includes('*') || resources.includes('*')) add(d, 'k8s-rbac-wildcard', 'high', `${d.ref}: כלל עם "*" ב-verbs או ב-resources נותן הרשאות רחבות מדי`);
      else if (resources.includes('secrets') && verbs.some((v) => ['get', 'list', 'watch'].includes(v)) && !r.resourceNames) add(d, 'k8s-rbac-secrets', d.kind === 'ClusterRole' ? 'high' : 'medium', `${d.ref}: קריאה של כל ה-secrets ${d.kind === 'ClusterRole' ? 'בכל האשכול' : 'ב-namespace'}. מגבילים עם resourceNames`);
      if (verbs.some((v) => ['escalate', 'bind', 'impersonate'].includes(v))) add(d, 'k8s-rbac-escalate', 'high', `${d.ref}: הפועל ${verbs.find((v) => ['escalate', 'bind', 'impersonate'].includes(v))} מאפשר הסלמת הרשאות`);
    }
  }
  for (const d of docs.filter((x) => x.kind === 'RoleBinding' || x.kind === 'ClusterRoleBinding')) {
    const ref = isObject(d.obj.roleRef) ? d.obj.roleRef : {};
    const rk = str(ref.kind);
    const rn = str(ref.name);
    if (rn === 'cluster-admin') add(d, 'k8s-rbac-cluster-admin', 'critical', `${d.ref}: הצמדה ל-cluster-admin נותנת שליטה מלאה באשכול`);
    else if (!roles.has(`${rk}/${rn}`) && !/^(view|edit|admin|system:)/.test(rn)) add(d, 'k8s-rbac-missing-role', 'high', `${d.ref}: ה-${rk} בשם ${rn} לא קיים בקובץ`);
    for (const sub of asArray(d.obj.subjects as Obj[] | undefined)) {
      if (!isObject(sub)) continue;
      const sn = str(sub.name);
      if (/^system:(anonymous|unauthenticated)$/.test(sn)) add(d, 'k8s-rbac-anonymous', 'critical', `${d.ref}: ההצמדה פתוחה למשתמשים אנונימיים (${sn})`);
      else if (sn === 'system:authenticated' && rn !== 'view') add(d, 'k8s-rbac-everyone', 'high', `${d.ref}: ההצמדה פתוחה לכל משתמש מאומת (system:authenticated)`);
      if (str(sub.kind) === 'ServiceAccount' && sas.size > 0 && !sas.has(`${str(sub.namespace) || d.ns}/${sn}`)) add(d, 'k8s-rbac-missing-sa', 'medium', `${d.ref}: ה-ServiceAccount ${sn} לא מוגדר בקובץ`);
    }
  }
  for (const d of docs) view.objects.push({ ref: d.ref, kind: d.kind, name: d.name, notes: notes.get(d.ref) ?? [] });
  const kinds: Record<string, number> = {};
  for (const d of docs) kinds[d.kind] = (kinds[d.kind] ?? 0) + 1;
  return {
    kind: 'k8s',
    parsed: true,
    findings,
    facts: { objects: docs.length, kinds, workloads: podLabels.length, containers, images: [...new Set(images)].sort() },
    view,
  };
}
