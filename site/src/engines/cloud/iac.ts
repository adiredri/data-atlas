import { asArray, finding, isObject, type Analysis, type CloudFile, type CloudSession, type Finding } from './types';
import {
  evalNode,
  flatten,
  IacParseError,
  parseBicep,
  parseHcl,
  Ref,
  Unknown,
  type HclBlock,
  type Node,
  type Scope,
  type Val,
} from './iac-parse';

/**
 * Infrastructure-as-code checker (Terraform HCL and Bicep, simulated, ADR 0033). It reads the file, builds the list of resources,
 * compares it with a `state.json` ("what exists now") to print a plan like `terraform plan` / `az deployment what-if`, and runs a set of
 * security and hygiene rules. Which attribute change forces a replacement is a small table, NOT the provider's real schema.
 */

export type Action = 'create' | 'update' | 'replace' | 'destroy' | 'none';

export interface Res {
  address: string;
  type: string;
  attrs: Map<string, Val>;
  line: number;
  preventDestroy: boolean;
  ignore: string[];
}

interface OutputDecl {
  name: string;
  value: Val;
  sensitive: boolean;
  line: number;
}

interface Model {
  language: 'terraform' | 'bicep';
  resources: Res[];
  outputs: OutputDecl[];
  /** terraform required_providers without a version constraint */
  unpinnedProviders: string[];
  /** bicep: apiVersion per resource address */
  apiVersions: Map<string, string>;
  secureParams: Set<string>;
}

const SECRET_KEY = /(password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|connection[_-]?string)$/i;

/* ------------------------------------------------------------ model builders */

function blockToVal(b: HclBlock, scope: Scope): Val {
  const o: { [k: string]: Val } = {};
  for (const [k, n] of b.attrs) o[k] = evalNode(n, scope);
  addBlocks(o, b.blocks, scope);
  return o;
}

function addBlocks(o: { [k: string]: Val }, blocks: HclBlock[], scope: Scope): void {
  const groups = new Map<string, HclBlock[]>();
  for (const b of blocks) groups.set(b.type, [...(groups.get(b.type) ?? []), b]);
  for (const [type, list] of groups) {
    if (type === 'lifecycle' || type === 'dynamic') continue;
    o[type] = list.length === 1 ? blockToVal(list[0] as HclBlock, scope) : list.map((b) => blockToVal(b, scope));
  }
}

function buildTerraform(src: string): Model {
  const blocks = parseHcl(src);
  const scope: Scope = { vars: new Map(), locals: new Map() };
  for (const b of blocks) {
    if (b.type === 'variable') {
      const def = b.attrs.find(([k]) => k === 'default');
      if (def && b.labels[0]) scope.vars.set(b.labels[0], def[1]);
    } else if (b.type === 'locals') for (const [k, n] of b.attrs) scope.locals.set(k, n);
  }
  const model: Model = { language: 'terraform', resources: [], outputs: [], unpinnedProviders: [], apiVersions: new Map(), secureParams: new Set() };
  const seen = new Set<string>();
  for (const b of blocks) {
    if (b.type === 'resource' && b.labels.length === 2) {
      const [type, name] = b.labels as [string, string];
      const address = `${type}.${name}`;
      if (seen.has(address)) throw new IacParseError(`המשאב ${address} מוגדר פעמיים`, b.line);
      seen.add(address);
      const attrs = new Map<string, Val>();
      const body: { [k: string]: Val } = {};
      for (const [k, n] of b.attrs) body[k] = evalNode(n, scope);
      addBlocks(body, b.blocks, scope);
      flatten(body, '', attrs);
      attrs.delete('');
      // flatten with an empty prefix yields keys starting with "."? build them cleanly
      const clean = new Map<string, Val>();
      for (const [k, v] of attrs) clean.set(k.replace(/^\./, ''), v);
      const life = b.blocks.find((x) => x.type === 'lifecycle');
      const pd = life?.attrs.find(([k]) => k === 'prevent_destroy');
      const ig = life?.attrs.find(([k]) => k === 'ignore_changes');
      const igVal = ig ? evalNode(ig[1], scope) : [];
      const igList = Array.isArray(igVal) ? igVal.map((x) => (x instanceof Ref ? x.text : String(x))) : [];
      model.resources.push({ address, type, attrs: clean, line: b.line, preventDestroy: pd ? evalNode(pd[1], scope) === true : false, ignore: igList });
    } else if (b.type === 'output' && b.labels[0]) {
      const v = b.attrs.find(([k]) => k === 'value');
      const s = b.attrs.find(([k]) => k === 'sensitive');
      model.outputs.push({ name: b.labels[0], value: v ? evalNode(v[1], scope) : null, sensitive: s ? evalNode(s[1], scope) === true : false, line: b.line });
    } else if (b.type === 'terraform') {
      for (const rp of b.blocks.filter((x) => x.type === 'required_providers')) {
        for (const [k, n] of rp.attrs) {
          const v = evalNode(n, scope);
          if (!(isObject(v) && !(v instanceof Ref) && !(v instanceof Unknown) && typeof v.version === 'string')) model.unpinnedProviders.push(k);
        }
      }
    }
  }
  return model;
}

function buildBicep(src: string): Model {
  const items = parseBicep(src);
  const scope: Scope = { vars: new Map(), locals: new Map() };
  const model: Model = { language: 'bicep', resources: [], outputs: [], unpinnedProviders: [], apiVersions: new Map(), secureParams: new Set() };
  for (const it of items) {
    if (it.kind === 'param' && it.value) scope.vars.set(it.name, it.value);
    if (it.kind === 'var' && it.value) scope.vars.set(it.name, it.value);
  }
  // the lexer drops decorators, so @secure() is recovered from the text
  const lines = src.split('\n');
  for (const it of items) if (it.kind === 'param' && /@secure\(\)/.test(lines[it.line - 2] ?? '') ) model.secureParams.add(it.name);
  const seen = new Set<string>();
  for (const it of items) {
    if (it.kind === 'resource' && !it.existing && it.value) {
      if (seen.has(it.name)) throw new IacParseError(`המשאב ${it.name} מוגדר פעמיים`, it.line);
      seen.add(it.name);
      const v = evalNode(it.value, scope);
      const attrs = new Map<string, Val>();
      if (isObject(v) && !(v instanceof Ref) && !(v instanceof Unknown)) flatten(v as { [k: string]: Val }, '', attrs);
      const clean = new Map<string, Val>();
      for (const [k, x] of attrs) clean.set(k.replace(/^\./, ''), x);
      model.resources.push({ address: it.name, type: it.type as string, attrs: clean, line: it.line, preventDestroy: false, ignore: [] });
      if (it.version) model.apiVersions.set(it.name, it.version);
    } else if (it.kind === 'output' && it.value) model.outputs.push({ name: it.name, value: evalNode(it.value, scope), sensitive: false, line: it.line });
  }
  return model;
}

/* ------------------------------------------------------------------ the plan */

const GENERIC_FORCES_NEW = ['name', 'location', 'bucket', 'cidr_block', 'availability_zone', 'resource_group_name', 'account_kind', 'kind'];
const FORCES_NEW: Record<string, string[]> = {
  aws_db_instance: ['engine', 'db_name', 'username', 'storage_encrypted', 'availability_zone'],
  aws_instance: ['ami', 'subnet_id', 'availability_zone'],
  azurerm_storage_account: ['account_tier', 'account_kind', 'name', 'location', 'resource_group_name'],
};
/**
 * Azure Resource Manager never deletes and recreates: a new `name` creates a second resource next to the old one, a
 * change of one of these is refused, and in the default incremental mode what is missing from the file is left alone.
 */
const ARM_IMMUTABLE = new Set(['location', 'kind']);
const STATEFUL = new Set([
  'aws_db_instance',
  'aws_s3_bucket',
  'aws_ebs_volume',
  'azurerm_storage_account',
  'azurerm_mssql_database',
  'azurerm_postgresql_flexible_server',
  'Microsoft.Storage/storageAccounts',
  'Microsoft.DBforPostgreSQL/flexibleServers',
  'Microsoft.Sql/servers/databases',
]);

const same = (a: Val | undefined, b: Val | undefined): boolean => JSON.stringify(a) === JSON.stringify(b);
/** also a list with a reference in it: `[aws_security_group.a.id]` is known only after apply */
const isUnknown = (v: Val | undefined): boolean => v instanceof Ref || v instanceof Unknown || (Array.isArray(v) && v.some(isUnknown));

interface StateRes {
  address: string;
  type?: string;
  attrs: Record<string, Val>;
}

function readState(file: CloudFile | undefined, text: string | undefined, findings: Finding[]): StateRes[] {
  if (!file) return [];
  try {
    const d = JSON.parse(text ?? file.content) as unknown;
    const list = isObject(d) ? d.resources : d;
    return asArray(list as StateRes[]).filter((r) => isObject(r) && typeof r.address === 'string');
  } catch (e) {
    findings.push(finding('iac-invalid-state', 'error', `קובץ המצב ${file.name} אינו JSON תקין: ${(e as Error).message}`, { file: file.name }));
    return [];
  }
}

function computePlan(model: Model, state: StateRes[], bicep: boolean): Array<{ address: string; type: string; action: Action; changes: string[]; forced: boolean; line?: number }> {
  const out: Array<{ address: string; type: string; action: Action; changes: string[]; forced: boolean; line?: number }> = [];
  const existing = new Map(state.map((s) => [s.address, s]));
  for (const r of model.resources) {
    const cur = existing.get(r.address);
    if (!cur) {
      out.push({ address: r.address, type: r.type, action: 'create', changes: [], forced: false, line: r.line });
      continue;
    }
    const changes: string[] = [];
    let forced = false;
    if (bicep && !isUnknown(r.attrs.get('name')) && r.attrs.has('name') && 'name' in cur.attrs && !same(r.attrs.get('name'), cur.attrs.name)) {
      out.push({ address: r.address, type: r.type, action: 'create', changes: [`+ name: ${JSON.stringify(r.attrs.get('name'))} (${JSON.stringify(cur.attrs.name)} הקיים נשאר כמו שהוא)`], forced: false, line: r.line });
      continue;
    }
    const forces = bicep ? ARM_IMMUTABLE : new Set([...GENERIC_FORCES_NEW, ...(FORCES_NEW[r.type] ?? [])]);
    const keys = new Set([...r.attrs.keys(), ...Object.keys(cur.attrs)]);
    for (const k of [...keys].sort()) {
      if (r.ignore.some((i) => k === i || k.startsWith(i + '.'))) continue;
      const want = r.attrs.get(k);
      const have = cur.attrs[k];
      if (isUnknown(want)) continue;
      // arrays are stored both whole and per index; compare the whole one only
      if (/\.\d+$/.test(k) && r.attrs.has(k.replace(/\.\d+$/, ''))) continue;
      if (want === undefined && have === undefined) continue;
      if (!same(want, have)) {
        const force = forces.has(k);
        if (force && want !== undefined && have !== undefined) forced = true;
        changes.push(`${force && want !== undefined && have !== undefined ? '!' : '~'} ${k}: ${have === undefined ? '(לא קיים)' : JSON.stringify(have)} → ${want === undefined ? '(יוסר)' : JSON.stringify(want)}`);
      }
    }
    out.push({ address: r.address, type: r.type, action: changes.length === 0 ? 'none' : forced && !bicep ? 'replace' : 'update', changes, forced, line: r.line });
  }
  const have = new Set(model.resources.map((r) => r.address));
  for (const s of state) if (!have.has(s.address)) out.push({ address: s.address, type: s.type ?? s.address.split('.')[0] ?? '', action: bicep ? 'none' : 'destroy', changes: bicep ? ['לא מופיע בקובץ: פריסה במצב incremental לא נוגעת בו'] : [], forced: false });
  return out;
}

/* --------------------------------------------------------------------- rules */

const num = (v: Val | undefined): number | null => (typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null);
const str = (v: Val | undefined): string => (typeof v === 'string' ? v : '');

function items(attrs: Map<string, Val>, prefix: string): Array<Map<string, Val>> {
  const idx = new Set<number>();
  for (const k of attrs.keys()) {
    const m = new RegExp(`^${prefix.replace(/\./g, '\\.')}\\.(\\d+)\\.`).exec(k);
    if (m) idx.add(Number(m[1]));
  }
  if (idx.size === 0) {
    // a single nested block is flattened without an index (ingress.from_port)
    const only = new Map<string, Val>();
    for (const [k, v] of attrs) if (k.startsWith(`${prefix}.`)) only.set(k.slice(prefix.length + 1), v);
    return only.size ? [only] : [];
  }
  return [...idx].sort((a, b) => a - b).map((i) => {
    const sub = new Map<string, Val>();
    for (const [k, v] of attrs) if (k.startsWith(`${prefix}.${i}.`)) sub.set(k.slice(prefix.length + String(i).length + 2), v);
    return sub;
  });
}

const OPEN = ['0.0.0.0/0', '::/0', '*', 'internet', 'any'];
const isOpen = (v: Val | undefined): boolean => (Array.isArray(v) ? v.some((x) => OPEN.includes(String(x).toLowerCase())) : OPEN.includes(String(v ?? '').toLowerCase()));
const portsCover = (from: number | null, to: number | null, port: number): boolean => from !== null && to !== null && from <= port && port <= to;

function lint(model: Model, plan: ReturnType<typeof computePlan>, session: CloudSession, file: string, findings: Finding[]): void {
  const req = session.setup.required_tags ?? [];
  const all = model.resources;
  const f = (rule: string, sev: Finding['severity'], msg: string, r?: Res) => findings.push(finding(rule, sev, msg, { file, ...(r ? { subject: r.address, line: r.line } : {}) }));
  const has = (t: string) => all.filter((r) => r.type === t);
  for (const r of all) {
    const t = r.type;
    const a = r.attrs;
    const secretKeys: string[] = [];
    for (const [k, v] of a) {
      const leaf = k.split('.').pop() as string;
      if (SECRET_KEY.test(leaf) && typeof v === 'string' && v !== '' && !/^\$\{/.test(v)) secretKeys.push(k);
      if (typeof v === 'string' && /AKIA[0-9A-Z]{16}/.test(v)) f('iac-hardcoded-secret', 'critical', `מפתח גישה של AWS כתוב בקוד ב-${r.address} (${k})`, r);
    }
    for (const k of secretKeys) f('iac-hardcoded-secret', 'critical', `הסוד ב-${r.address}.${k} כתוב כטקסט בקוד. מקבלים אותו ממשתנה רגיש או מ-Key Vault / Secrets Manager`, r);

    // public storage
    if (t === 'aws_s3_bucket' && /^public-read/.test(str(a.get('acl')))) f('iac-public-storage', 'critical', `הדלי ${r.address} פתוח לכולם (acl = ${str(a.get('acl'))})`, r);
    if (t === 'azurerm_storage_account' && (a.get('allow_nested_items_to_be_public') === true || a.get('allow_blob_public_access') === true)) f('iac-public-storage', 'critical', `חשבון האחסון ${r.address} מאפשר גישה ציבורית ל-blobs`, r);
    if (t === 'Microsoft.Storage/storageAccounts' && a.get('properties.allowBlobPublicAccess') === true) f('iac-public-storage', 'critical', `חשבון האחסון ${r.address} מאפשר גישה ציבורית ל-blobs (allowBlobPublicAccess)`, r);
    // transport security
    if (t === 'azurerm_storage_account' && (a.get('enable_https_traffic_only') === false || a.get('https_traffic_only_enabled') === false)) f('iac-no-https', 'high', `${r.address} מאפשר HTTP לא מוצפן`, r);
    if (t === 'Microsoft.Storage/storageAccounts' && a.get('properties.supportsHttpsTrafficOnly') === false) f('iac-no-https', 'high', `${r.address} מאפשר HTTP לא מוצפן (supportsHttpsTrafficOnly)`, r);
    const tls = str(a.get('min_tls_version')) || str(a.get('properties.minimumTlsVersion'));
    if (/^TLS1_[01]$/.test(tls)) f('iac-weak-tls', 'medium', `${r.address} מאפשר גרסת TLS ישנה (${tls})`, r);
    // encryption at rest
    if (t === 'aws_db_instance' && a.get('storage_encrypted') !== true) f('iac-unencrypted', 'high', `מסד הנתונים ${r.address} לא מוצפן במנוחה (storage_encrypted)`, r);
    if (t === 'aws_ebs_volume' && a.get('encrypted') !== true) f('iac-unencrypted', 'high', `הדיסק ${r.address} לא מוצפן`, r);
    if (t === 'aws_s3_bucket' && ![...a.keys()].some((k) => k.startsWith('server_side_encryption_configuration')) && !has('aws_s3_bucket_server_side_encryption_configuration').some((x) => x.attrs.get('bucket') instanceof Ref && (x.attrs.get('bucket') as Ref).text.startsWith(r.address)))
      f('iac-unencrypted', 'medium', `לדלי ${r.address} אין הגדרת הצפנה`, r);
    // network exposure
    if (t === 'aws_db_instance' && a.get('publicly_accessible') === true) f('iac-public-network', 'high', `מסד הנתונים ${r.address} נגיש מהאינטרנט (publicly_accessible)`, r);
    if (/^Microsoft\.(Sql|DBforPostgreSQL|KeyVault|Storage)/.test(t) && a.get('properties.publicNetworkAccess') === 'Enabled') f('iac-public-network', 'medium', `${r.address} פתוח לרשת הציבורית (publicNetworkAccess = Enabled)`, r);
    if (t === 'aws_security_group' || t === 'aws_security_group_rule') {
      const rules = t === 'aws_security_group' ? items(a, 'ingress') : a.get('type') === 'ingress' ? [a] : [];
      for (const ru of rules) {
        const from = num(ru.get('from_port'));
        const to = num(ru.get('to_port'));
        const cidrs = ru.get('cidr_blocks') ?? ru.get('ipv6_cidr_blocks');
        if (!isOpen(cidrs)) continue;
        const all_ = str(ru.get('protocol')) === '-1' || (from === 0 && to === 0 && str(ru.get('protocol')) === '-1');
        if (all_ || portsCover(from, to, 22) || portsCover(from, to, 3389)) f('iac-open-ingress', 'critical', `${r.address} פותח SSH, RDP או את כל הפורטים לכל האינטרנט (0.0.0.0/0)`, r);
      }
    }
    if (t === 'azurerm_network_security_rule' && str(a.get('direction')) === 'Inbound' && str(a.get('access')) === 'Allow' && isOpen(a.get('source_address_prefix'))) {
      const p = str(a.get('destination_port_range'));
      if (p === '*' || p === '22' || p === '3389') f('iac-open-ingress', 'critical', `${r.address} פותח SSH, RDP או את כל הפורטים לכל האינטרנט`, r);
    }
    if (t === 'Microsoft.Network/networkSecurityGroups')
      for (const ru of items(a, 'properties.securityRules')) {
        if (str(ru.get('properties.direction')) === 'Inbound' && str(ru.get('properties.access')) === 'Allow' && isOpen(ru.get('properties.sourceAddressPrefix'))) {
          const p = str(ru.get('properties.destinationPortRange'));
          if (p === '*' || p === '22' || p === '3389') f('iac-open-ingress', 'critical', `${r.address}: הכלל ${str(ru.get('name'))} פותח SSH, RDP או את כל הפורטים לכל האינטרנט`, r);
        }
      }
    // tags
    const taggable = /^(aws_(s3_bucket|instance|db_instance|vpc|subnet|security_group|ebs_volume)|azurerm_(resource_group|storage_account|virtual_network|key_vault|databricks_workspace|kubernetes_cluster|postgresql_flexible_server))$/.test(t) || (t.startsWith('Microsoft.') && t.split('/').length === 2);
    if (req.length && taggable) {
      const tagKeys = [...a.keys()].filter((k) => k.startsWith('tags.')).map((k) => k.slice(5).toLowerCase());
      const missing = req.filter((x) => !tagKeys.includes(x.toLowerCase()));
      if (missing.length) f('iac-missing-tags', 'medium', `ב-${r.address} חסרים תגים: ${missing.join(', ')}`, r);
    }
    // old api versions (bicep)
    const ver = model.apiVersions.get(r.address);
    if (ver && /^(\d{4})/.test(ver) && Number(ver.slice(0, 4)) < 2021) f('iac-old-api-version', 'low', `${r.address} משתמש בגרסת API ישנה (${ver})`, r);
  }
  for (const o of model.outputs) {
    const name = o.name;
    const textRef = o.value instanceof Ref ? o.value.text : '';
    if ((SECRET_KEY.test(name) || /password|secret|token|key/i.test(textRef)) && !o.sensitive) findings.push(finding('iac-sensitive-output', 'medium', `הפלט ${name} נראה כמו סוד ולא מסומן sensitive = true, אז הוא יודפס בלוגים`, { file, subject: name, line: o.line }));
  }
  for (const p of model.unpinnedProviders) findings.push(finding('iac-unpinned-provider', 'low', `לספק ${p} אין אילוץ גרסה (version) ב-required_providers`, { file, subject: p }));
  for (const p of plan) {
    if (p.action === 'update' && p.forced) findings.push(finding('iac-azure-immutable', 'high', `Azure ידחה את הפריסה: אי אפשר לשנות location או kind של ${p.address} הקיים`, { file, subject: p.address, ...(p.line ? { line: p.line } : {}) }));
    if ((p.action === 'destroy' || p.action === 'replace') && STATEFUL.has(p.type)) findings.push(finding('iac-plan-destroys-stateful', 'high', `התוכנית ${p.action === 'replace' ? 'מחליפה (מוחקת ויוצרת מחדש)' : 'מוחקת'} את ${p.address}, משאב ששומר נתונים`, { file, subject: p.address }));
    const r = model.resources.find((x) => x.address === p.address);
    if ((p.action === 'destroy' || p.action === 'replace') && r?.preventDestroy) findings.push(finding('iac-prevent-destroy', 'high', `${p.address} מוגן ב-prevent_destroy אבל התוכנית מוחקת אותו, ו-apply ייכשל`, { file, subject: p.address }));
  }
}

/* -------------------------------------------------------------------- entry */

export function analyzeIac(session: CloudSession): Analysis {
  const findings: Finding[] = [];
  const file = session.setup.files.find((f) => !f.readonly && /\.(tf|bicep)$/.test(f.name)) ?? session.setup.files.find((f) => !f.readonly) ?? session.setup.files[0];
  const name = file?.name ?? 'main.tf';
  const stateFile = session.setup.files.find((f) => f.name === 'state.json');
  const language = name.endsWith('.bicep') ? 'bicep' : 'terraform';
  const view: Extract<Analysis['view'], { kind: 'iac' }> = { kind: 'iac', language, plan: [], summary: '' };
  const fail = (e: unknown): Analysis => {
    findings.push(finding('iac-parse-error', 'error', `לא הצלחנו לקרוא את ${name}: ${(e as Error).message}`, { file: name, ...(e instanceof IacParseError ? { line: e.line } : {}) }));
    return { kind: 'iac', parsed: false, findings, facts: { language }, view };
  };
  let model: Model;
  try {
    model = language === 'bicep' ? buildBicep(session.files[name] ?? file?.content ?? '') : buildTerraform(session.files[name] ?? file?.content ?? '');
  } catch (e) {
    return fail(e);
  }
  const state = readState(stateFile, stateFile ? (session.files[stateFile.name] ?? stateFile.content) : undefined, findings);
  const plan = computePlan(model, state, language === 'bicep');
  lint(model, plan, session, name, findings);
  const count = (a: Action) => plan.filter((p) => p.action === a).length;
  const add = count('create') + count('replace');
  const change = count('update');
  const destroy = count('destroy') + count('replace');
  view.plan = plan.map((p) => ({ address: p.address, action: p.action, changes: p.changes }));
  view.summary = `Plan: ${add} to add, ${change} to change, ${destroy} to destroy`;
  const resources: Record<string, Record<string, unknown>> = {};
  for (const r of model.resources) {
    const o: Record<string, unknown> = {};
    for (const [k, v] of r.attrs) o[k] = v instanceof Ref ? `ref(${v.text})` : v instanceof Unknown ? '(expression)' : v;
    resources[r.address] = o;
  }
  return {
    kind: 'iac',
    parsed: true,
    findings,
    facts: {
      language,
      plan: { add, change, destroy, replace: count('replace'), create: count('create'), none: count('none') },
      actions: Object.fromEntries(plan.map((p) => [p.address, p.action])),
      resourceCount: model.resources.length,
      resources,
      outputs: model.outputs.map((o) => o.name),
    },
    view,
  };
}

export type { Node };
