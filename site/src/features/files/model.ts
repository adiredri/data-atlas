/** The file explorer's data: the records tools/course_ci/files.py writes, and the tree built from them. */

export interface Station {
  name: string;
  text?: string;
  /** the file being read */
  here?: boolean;
}

export interface Explanation {
  summary?: string;
  layer?: string;
  name?: string;
  what?: string;
  place?: { text?: string; stations?: Station[] };
  without?: string;
  question?: { q: string; a: string };
  links?: Array<{ to: string; label: string }>;
}

export interface Entry extends Explanation {
  /** the path in the platform repository; '' is the root */
  id: string;
  dir?: boolean;
  binary?: boolean;
  /** where the source text is, under /content */
  src?: string;
  lines?: number;
  lessons?: Array<{ id: string; title: string }>;
}

export interface TrailStation {
  title: string;
  path: string;
  lines: number[];
  text: string;
  io?: Station[];
  why?: string;
  question?: { q: string; a: string };
}

export interface Trail {
  id: string;
  title: string;
  stations: TrailStation[];
}

export interface LocalName {
  name: string;
  text: string;
}

export interface Meta {
  id: '@meta';
  repo: string;
  sha: string;
  trails: Trail[];
  local: LocalName[];
}

export interface Project {
  meta: Meta;
  byPath: Map<string, Entry>;
  /** the children of a folder ('' is the root), folders first, then by name */
  children: Map<string, Entry[]>;
  /** every file, in the order the tree shows them */
  files: Entry[];
  /** folders and files, without the root */
  total: number;
}

export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
export const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
/** the folders above a path, the nearest last */
export const ancestorsOf = (path: string) => path.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'));

const byKind = (a: Entry, b: Entry) => Number(!a.dir) - Number(!b.dir) || nameOf(a.id).localeCompare(nameOf(b.id), 'en');

export function buildProject(records: Array<Entry | Meta>): Project {
  const meta = records.find((r): r is Meta => r.id === '@meta') ?? { id: '@meta', repo: 'adiredri/atlas-platform', sha: 'main', trails: [], local: [] };
  const entries = records.filter((r): r is Entry => r.id !== '@meta');
  const byPath = new Map<string, Entry>([['', { id: '', dir: true }], ...entries.map((e) => [e.id, e] as const)]);
  const children = new Map<string, Entry[]>();
  for (const e of entries) {
    const p = parentOf(e.id);
    const list = children.get(p);
    if (list) list.push(e);
    else children.set(p, [e]);
  }
  for (const list of children.values()) list.sort(byKind);
  const files: Entry[] = [];
  const walk = (dir: string) => {
    for (const e of children.get(dir) ?? []) {
      if (e.dir) walk(e.id);
      else files.push(e);
    }
  };
  walk('');
  return { meta, byPath, children, files, total: entries.length };
}

export interface Row {
  entry: Entry;
  depth: number;
  open: boolean;
}

/**
 * The rows the tree shows. With a query, only what matches (in its path or its one-line summary) and the folders above it,
 * all open.
 */
export function treeRows(project: Project, expanded: ReadonlySet<string>, query = ''): Row[] {
  const q = query.trim().toLowerCase();
  let keep: Set<string> | null = null;
  if (q) {
    keep = new Set();
    for (const e of project.byPath.values()) {
      if (e.id && (nameOf(e.id).toLowerCase().includes(q) || e.summary?.toLowerCase().includes(q))) {
        keep.add(e.id);
        for (const a of ancestorsOf(e.id)) keep.add(a);
      }
    }
  }
  const out: Row[] = [];
  const walk = (dir: string, depth: number) => {
    for (const entry of project.children.get(dir) ?? []) {
      if (keep && !keep.has(entry.id)) continue;
      const open = Boolean(entry.dir) && (keep ? true : expanded.has(entry.id));
      out.push({ entry, depth, open });
      if (open) walk(entry.id, depth + 1);
    }
  };
  walk('', 0);
  return out;
}

const KIND: Record<string, string> = {
  py: 'קובץ Python',
  sql: 'קובץ SQL',
  yml: 'קובץ YAML',
  yaml: 'קובץ YAML',
  md: 'מסמך Markdown',
  tf: 'קובץ Terraform',
  hcl: 'קובץ Terraform',
  toml: 'קובץ הגדרות TOML',
  txt: 'קובץ טקסט',
  sh: 'סקריפט Shell',
  ps1: 'סקריפט PowerShell',
  json: 'קובץ JSON',
};

export const extOf = (path: string) => {
  const name = nameOf(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
};

const LAYERS: Array<[string, string]> = [
  ['src/commissions_pipeline/ingestion', 'Bronze'],
  ['src/commissions_pipeline/transformations', 'Silver'],
  ['src/commissions_pipeline/aggregations', 'Gold'],
];

export function layerOf(e: Entry): string | undefined {
  return e.layer ?? LAYERS.find(([prefix]) => e.id === prefix || e.id.startsWith(`${prefix}/`))?.[1];
}

/** "קובץ Python · שכבת Silver", "תיקייה · בתוך src" */
export function subtitleOf(e: Entry): string {
  if (e.id === '') return 'כל התיקיות והקבצים';
  const layer = layerOf(e);
  const kind = e.dir ? 'תיקייה' : (KIND[extOf(e.id)] ?? (nameOf(e.id).startsWith('.git') ? 'קובץ הגדרות של Git' : 'קובץ'));
  const where = e.dir && parentOf(e.id) ? `בתוך ${parentOf(e.id)}` : undefined;
  return [kind, layer ? `שכבת ${layer}` : where].filter(Boolean).join(' · ');
}

export const githubUrl = (meta: Meta, e: Entry) => `https://github.com/${meta.repo}/${e.dir ? 'tree' : 'blob'}/${meta.sha}${e.id ? `/${e.id}` : ''}`;
