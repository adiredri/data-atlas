import { finding, isObject, type Analysis, type CloudSession, type Finding } from './types';

/**
 * IPv4 CIDR arithmetic and a subnet-plan checker. Provider rules (illustrative of the public documentation, 2026):
 * AWS and Azure reserve 5 addresses in every subnet, Google Cloud reserves 4 in the primary range. Subnet size limits:
 * AWS /28../16, Azure /29../2 (we use /29../8), Google Cloud /29../8. Only IPv4 is simulated.
 */

export interface Cidr {
  /** the address as an unsigned 32-bit number */
  ip: number;
  prefix: number;
  /** first address of the block */
  start: number;
  /** last address of the block */
  end: number;
  /** true when the written address has bits set after the prefix (10.0.1.5/24) */
  hostBits: boolean;
}

export const ipToString = (n: number): string => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

export function parseIp(s: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim());
  if (!m) return null;
  const o = m.slice(1).map(Number);
  if (o.some((x) => x > 255)) return null;
  return ((o[0] as number) * 16777216 + (o[1] as number) * 65536 + (o[2] as number) * 256 + (o[3] as number)) >>> 0;
}

export function parseCidr(s: string): Cidr | string {
  const m = /^(\S+)\/(\d{1,2})$/.exec(s.trim());
  if (!m) return `"${s}" אינו בפורמט CIDR (למשל 10.0.1.0/24)`;
  const ip = parseIp(m[1] as string);
  if (ip === null) return `הכתובת "${m[1]}" אינה כתובת IPv4 תקינה (ארבעה מספרים בין 0 ל-255)`;
  const prefix = Number(m[2]);
  if (prefix > 32) return `הקידומת /${prefix} גדולה מ-32`;
  const size = 2 ** (32 - prefix);
  const start = prefix === 0 ? 0 : Math.floor(ip / size) * size;
  return { ip, prefix, start, end: start + size - 1, hostBits: start !== ip };
}

export function ipInCidr(ip: string, cidr: string): boolean {
  const a = parseIp(ip);
  const c = parseCidr(cidr);
  if (a === null || typeof c === 'string') return false;
  return a >= c.start && a <= c.end;
}

export const overlaps = (a: Cidr, b: Cidr): boolean => a.start <= b.end && b.start <= a.end;
export const contains = (outer: Cidr, inner: Cidr): boolean => inner.start >= outer.start && inner.end <= outer.end;
export const blockSize = (prefix: number): number => 2 ** (32 - prefix);

export type Provider = 'aws' | 'azure' | 'gcp';

export const RESERVED: Record<Provider, number> = { aws: 5, azure: 5, gcp: 4 };
const LIMITS: Record<Provider, { min: number; max: number }> = { aws: { max: 28, min: 16 }, azure: { max: 29, min: 8 }, gcp: { max: 29, min: 8 } };

export const usableHosts = (prefix: number, provider: Provider): number => Math.max(0, blockSize(prefix) - RESERVED[provider]);

/** the longest prefix (smallest block) that still gives `hosts` usable addresses */
export function prefixForHosts(hosts: number, provider: Provider): number {
  for (let p = 32; p >= 0; p--) if (usableHosts(p, provider) >= hosts) return p;
  return 0;
}

export interface PlanSubnet {
  name: string;
  cidr: string;
}

/** Variable-length subnet masking: biggest first, each placed at the lowest aligned free address. Null if it does not fit. */
export function planSubnets(vnet: string, reqs: Array<{ name: string; hosts: number }>, provider: Provider, taken: string[] = []): PlanSubnet[] | null {
  const v = parseCidr(vnet);
  if (typeof v === 'string') return null;
  const used: Cidr[] = taken.map(parseCidr).filter((c): c is Cidr => typeof c !== 'string');
  const out: PlanSubnet[] = [];
  for (const r of [...reqs].sort((a, b) => b.hosts - a.hosts)) {
    const prefix = Math.min(LIMITS[provider].max, prefixForHosts(r.hosts, provider));
    const size = blockSize(prefix);
    let placed = false;
    for (let at = Math.ceil(v.start / size) * size; at + size - 1 <= v.end; at += size) {
      const c: Cidr = { ip: at, prefix, start: at, end: at + size - 1, hostBits: false };
      if (!used.some((u) => overlaps(u, c))) {
        used.push(c);
        out.push({ name: r.name, cidr: `${ipToString(at)}/${prefix}` });
        placed = true;
        break;
      }
    }
    if (!placed) return null;
  }
  return out;
}

const PRIVATE = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10'];

export function analyzeCidr(session: CloudSession): Analysis {
  const findings: Finding[] = [];
  const file = session.setup.files.find((f) => !f.readonly) ?? session.setup.files[0];
  const name = file?.name ?? 'network.json';
  const provider: Provider = session.setup.provider ?? 'azure';
  const empty: Analysis = { kind: 'cidr', parsed: false, findings, facts: {}, view: { kind: 'cidr', vnet: null, rows: [], used_pct: 0 } };
  let doc: unknown;
  try {
    doc = JSON.parse(session.files[name] ?? file?.content ?? '');
  } catch (e) {
    findings.push(finding('cidr-invalid-json', 'error', `הקובץ ${name} אינו JSON תקין: ${(e as Error).message}`, { file: name }));
    return empty;
  }
  if (!isObject(doc) || typeof doc.vnet !== 'string' || !Array.isArray(doc.subnets)) {
    findings.push(finding('cidr-invalid-json', 'error', 'המבנה צריך להיות {"vnet": "10.0.0.0/16", "subnets": [{"name": ..., "cidr": ...}]}', { file: name }));
    return empty;
  }
  const vnet = parseCidr(doc.vnet);
  if (typeof vnet === 'string') {
    findings.push(finding('cidr-invalid', 'error', `הרשת: ${vnet}`, { file: name, subject: 'vnet' }));
    return empty;
  }
  if (vnet.hostBits) findings.push(finding('cidr-host-bits', 'medium', `לרשת ${doc.vnet} יש ביטים של מארח אחרי הקידומת. הרשת האמיתית היא ${ipToString(vnet.start)}/${vnet.prefix}`, { file: name, subject: 'vnet' }));
  if (!PRIVATE.some((p) => contains(parseCidr(p) as Cidr, vnet))) findings.push(finding('cidr-not-private', 'medium', `הטווח ${doc.vnet} אינו טווח פרטי (RFC 1918), ולכן עלול להתנגש בכתובות ציבוריות`, { file: name, subject: 'vnet' }));
  for (const peer of session.setup.peers ?? []) {
    const p = parseCidr(peer);
    if (typeof p !== 'string' && overlaps(vnet, p)) findings.push(finding('cidr-peer-overlap', 'high', `הרשת חופפת לרשת ${peer} שצריך לחבר אליה (peering). רשתות חופפות אי אפשר לחבר`, { file: name, subject: 'vnet' }));
  }

  const need = new Map((session.setup.requirements ?? []).map((r) => [r.name, r.hosts]));
  const rows: Extract<Analysis['view'], { kind: 'cidr' }>['rows'] = [];
  const parsed: Array<{ name: string; c: Cidr }> = [];
  const names = new Set<string>();
  let ok = true;
  const prefixes: Record<string, number> = {};
  const usableBy: Record<string, number> = {};
  (doc.subnets as unknown[]).forEach((raw, i) => {
    if (!isObject(raw) || typeof raw.name !== 'string' || typeof raw.cidr !== 'string') {
      findings.push(finding('cidr-invalid', 'error', `תת-רשת #${i + 1} חייבת name ו-cidr כמחרוזות`, { file: name }));
      ok = false;
      return;
    }
    const nm = raw.name;
    if (names.has(nm)) findings.push(finding('cidr-duplicate-name', 'medium', `השם "${nm}" מופיע יותר מפעם אחת`, { file: name, subject: nm }));
    names.add(nm);
    const c = parseCidr(raw.cidr);
    if (typeof c === 'string') {
      findings.push(finding('cidr-invalid', 'error', `תת-הרשת ${nm}: ${c}`, { file: name, subject: nm }));
      ok = false;
      return;
    }
    if (c.hostBits) findings.push(finding('cidr-host-bits', 'medium', `בתת-הרשת ${nm} (${raw.cidr}) יש ביטים של מארח אחרי הקידומת. הבלוק האמיתי הוא ${ipToString(c.start)}/${c.prefix}`, { file: name, subject: nm }));
    if (c.prefix > LIMITS[provider].max || c.prefix < LIMITS[provider].min)
      findings.push(finding('cidr-size-limit', 'high', `תת-רשת ב-${provider === 'aws' ? 'AWS' : provider === 'azure' ? 'Azure' : 'Google Cloud'} חייבת להיות בין /${LIMITS[provider].min} ל-/${LIMITS[provider].max}, ו-${nm} היא /${c.prefix}`, { file: name, subject: nm }));
    if (!contains(vnet, c)) findings.push(finding('cidr-outside-vnet', 'high', `תת-הרשת ${nm} (${raw.cidr}) יוצאת מגבולות הרשת ${doc.vnet}`, { file: name, subject: nm }));
    const usable = usableHosts(c.prefix, provider);
    const needed = need.get(nm) ?? null;
    let rowOk = true;
    if (needed !== null && usable < needed) {
      findings.push(finding('cidr-too-small', 'high', `תת-הרשת ${nm} נותנת ${usable} כתובות שמישות, ונדרשות ${needed}`, { file: name, subject: nm }));
      rowOk = false;
    } else if (needed !== null && usable > needed * 8 && usable > 64)
      findings.push(finding('cidr-wasteful', 'low', `תת-הרשת ${nm} נותנת ${usable} כתובות ונדרשות ${needed}. אפשר קידומת ארוכה יותר ולחסוך מקום לצמיחה`, { file: name, subject: nm }));
    parsed.push({ name: nm, c });
    prefixes[nm] = c.prefix;
    usableBy[nm] = usable;
    rows.push({ name: nm, cidr: raw.cidr, first: ipToString(c.start), last: ipToString(c.end), total: blockSize(c.prefix), usable, needed, ok: rowOk });
  });
  for (const r of need.keys()) if (!names.has(r)) findings.push(finding('cidr-missing-subnet', 'high', `חסרה תת-רשת בשם ${r}`, { file: name, subject: r }));
  let overlapCount = 0;
  for (let i = 0; i < parsed.length; i++)
    for (let j = i + 1; j < parsed.length; j++)
      if (overlaps((parsed[i] as { c: Cidr }).c, (parsed[j] as { c: Cidr }).c)) {
        overlapCount++;
        findings.push(finding('cidr-overlap', 'high', `תת-הרשתות ${(parsed[i] as { name: string }).name} ו-${(parsed[j] as { name: string }).name} חופפות`, { file: name, subject: `${(parsed[i] as { name: string }).name}/${(parsed[j] as { name: string }).name}` }));
        const r = rows.find((x) => x.name === (parsed[j] as { name: string }).name);
        if (r) r.ok = false;
      }
  for (const r of rows) if (findings.some((f) => f.subject === r.name && f.severity !== 'low' && f.severity !== 'info')) r.ok = false;
  // used share: union of the subnets inside the network
  const total = blockSize(vnet.prefix);
  const sorted = parsed.map((p) => p.c).filter((c) => contains(vnet, c)).sort((a, b) => a.start - b.start);
  let covered = 0;
  let edge = -1;
  for (const c of sorted) {
    const from = Math.max(c.start, edge + 1);
    if (c.end >= from) covered += c.end - from + 1;
    edge = Math.max(edge, c.end);
  }
  // largest free block (a power of two, aligned) left in the network
  let largest = 0;
  for (let p = vnet.prefix; p <= 30 && covered < total; p++) {
    const size = blockSize(p);
    for (let at = vnet.start; at + size - 1 <= vnet.end && largest < size; at += size) if (!sorted.some((s) => overlaps(s, { ip: at, prefix: p, start: at, end: at + size - 1, hostBits: false }))) largest = size;
  }
  return {
    kind: 'cidr',
    parsed: ok,
    findings,
    facts: {
      vnetPrefix: vnet.prefix,
      vnetSize: total,
      prefixes,
      usable: usableBy,
      overlaps: overlapCount,
      subnetCount: parsed.length,
      freeAddresses: total - covered,
      largestFreeBlock: largest,
      usedPct: Math.round((covered / total) * 100),
    },
    view: { kind: 'cidr', vnet: doc.vnet, rows, used_pct: Math.round((covered / total) * 100) },
  };
}
