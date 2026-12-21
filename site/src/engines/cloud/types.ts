/**
 * The cloud simulator (ADR 0033). Everything here is plain data: a session is a few text files, and `analyze`
 * turns them into findings, facts and a view for the UI. Nothing calls a real cloud, nothing needs an account.
 */

export type CloudKind = 'iam' | 'cidr' | 'cost' | 'iac' | 'k8s' | 'ci';

export const CLOUD_KINDS: readonly CloudKind[] = ['iam', 'cidr', 'cost', 'iac', 'k8s', 'ci'];

export type Severity = 'error' | 'critical' | 'high' | 'medium' | 'low' | 'info';

export const SEVERITY_ORDER: Record<Severity, number> = { error: 0, critical: 1, high: 2, medium: 3, low: 4, info: 5 };

export interface Finding {
  /** stable id, for example `iam-wildcard-action`; the checks of a problem refer to it */
  rule: string;
  severity: Severity;
  message_he: string;
  /** the file and, when known, the line */
  file?: string;
  line?: number;
  /** what the finding is about, for example a resource or a request id */
  subject?: string;
}

export interface CloudFile {
  name: string;
  content: string;
  /** shown but not editable (a boundary policy, the current state) */
  readonly?: boolean;
  /** iam only: how the policy takes part in the decision. Default identity. */
  role?: 'identity' | 'boundary' | 'resource';
}

export interface IamRequest {
  id: string;
  label_he: string;
  action: string;
  resource: string;
  /** the caller; needed only for resource policies (a Principal element) */
  principal?: string;
  context?: Record<string, string | number | boolean | string[]>;
}

export interface CloudSetup {
  files: CloudFile[];
  requests?: IamRequest[];
  provider?: 'aws' | 'azure' | 'gcp';
  requirements?: Array<{ name: string; hosts: number }>;
  /** cidr: ranges of networks this one has to be peered with (they must not overlap) */
  peers?: string[];
  budget_usd?: number;
  required_tags?: string[];
  require_sha_pinning?: boolean;
}

export interface CloudSession {
  kind: CloudKind;
  setup: CloudSetup;
  /** the current text of every file, by name (this is the whole state) */
  files: Record<string, string>;
}

/** What the UI draws, per kind. Kept as plain JSON so it can be tested and printed. */
export type View =
  | { kind: 'iam'; rows: Array<{ id: string; label_he: string; action: string; resource: string; decision: 'allow' | 'explicit-deny' | 'implicit-deny'; why_he: string }> }
  | {
      kind: 'cidr';
      vnet: string | null;
      rows: Array<{ name: string; cidr: string; first: string; last: string; total: number; usable: number; needed: number | null; ok: boolean }>;
      /** 0..100, share of the network that subnets take */
      used_pct: number;
    }
  | {
      kind: 'cost';
      rows: Array<{ sku: string; label: string; qty: number; unit: string; amount: number; pricing: string; monthly: number }>;
      total: number;
      budget: number | null;
    }
  | { kind: 'iac'; language: 'terraform' | 'bicep' | null; plan: Array<{ address: string; action: 'create' | 'update' | 'replace' | 'destroy' | 'none'; changes: string[] }>; summary: string }
  | { kind: 'k8s'; objects: Array<{ ref: string; kind: string; name: string; notes: string[] }> }
  | { kind: 'ci'; jobs: Array<{ id: string; needs: string[]; steps: number; runsOn: string }>; order: string[] };

export interface Analysis {
  kind: CloudKind;
  /** false when a file could not be read at all (the checks that need its content then fail) */
  parsed: boolean;
  findings: Finding[];
  /** machine-readable numbers and names, addressed by `fact` checks with a dotted path */
  facts: Record<string, unknown>;
  view: View;
}

export const asArray = <T>(v: T | T[] | undefined | null): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Wildcard match with `*` (any run) and `?` (one character), as IAM and most cloud policy languages do. */
export function glob(pattern: string, value: string, ignoreCase = false): boolean {
  const p = ignoreCase ? pattern.toLowerCase() : pattern;
  const v = ignoreCase ? value.toLowerCase() : value;
  // iterative matcher with backtracking on the last star (no regex, so no escaping surprises)
  let pi = 0;
  let vi = 0;
  let star = -1;
  let mark = 0;
  while (vi < v.length) {
    if (pi < p.length && (p[pi] === '?' || p[pi] === v[vi])) {
      pi++;
      vi++;
    } else if (pi < p.length && p[pi] === '*') {
      star = pi++;
      mark = vi;
    } else if (star >= 0) {
      pi = star + 1;
      vi = ++mark;
    } else return false;
  }
  while (pi < p.length && p[pi] === '*') pi++;
  return pi === p.length;
}

export function finding(rule: string, severity: Severity, message_he: string, extra: Partial<Finding> = {}): Finding {
  return { rule, severity, message_he, ...extra };
}

/** Lines `1:` style positions for a JSON/YAML error message. */
export function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
