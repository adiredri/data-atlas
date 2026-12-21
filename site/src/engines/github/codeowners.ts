import type { Files } from '../git/model';
import { ownersPatternMatches } from './glob';

export interface OwnerRule {
  pattern: string;
  owners: string[];
  line: number;
}

export const CODEOWNERS_PATHS = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'];

export function findCodeowners(tree: Files): { path: string; text: string } | null {
  for (const p of CODEOWNERS_PATHS) if (tree[p] !== undefined) return { path: p, text: tree[p] as string };
  return null;
}

export function parseCodeowners(text: string): { rules: OwnerRule[]; problems: Array<{ line: number; message: string }> } {
  const rules: OwnerRule[] = [];
  const problems: Array<{ line: number; message: string }> = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) return;
    const [pattern = '', ...owners] = line.split(/\s+/);
    for (const o of owners) {
      if (!/^@[\w.-]+(\/[\w.-]+)?$/.test(o) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o)) {
        problems.push({ line: i + 1, message: `invalid owner "${o}": use @user, @org/team or an email address` });
      }
    }
    rules.push({ pattern, owners: owners.filter((o) => o.startsWith('@')).map((o) => o.slice(1)), line: i + 1 });
  });
  return { rules, problems };
}

/** The owners of one path: the LAST matching rule wins (as on GitHub). */
export function ownersOf(rules: OwnerRule[], path: string): string[] {
  let hit: OwnerRule | null = null;
  for (const r of rules) if (ownersPatternMatches(r.pattern, path)) hit = r;
  return hit ? hit.owners : [];
}
