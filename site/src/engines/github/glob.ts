/** Pattern matching for workflow filters (branches, tags, paths) and for CODEOWNERS. */

function escapeRe(ch: string): string {
  return /[.+^${}()|\\]/.test(ch) ? `\\${ch}` : ch;
}

/** GitHub Actions filter patterns: `*` = anything but `/`, `**` = anything, `?` = one character, `[abc]` classes. */
export function globToRegExp(pattern: string): RegExp {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i] as string;
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        i++;
        // `**/` is any number of whole folders, also none: it never ends in the middle of a name
        if (pattern[i + 1] === '/') {
          re += '(?:.*/)?';
          i++;
        } else re += '.*';
      } else re += '[^/]*';
    } else if (ch === '?') re += '[^/]';
    else if (ch === '[') {
      const end = pattern.indexOf(']', i);
      if (end === -1) re += '\\[';
      else {
        re += `[${pattern.slice(i + 1, end).replace(/^!/, '^')}]`;
        i = end;
      }
    } else re += escapeRe(ch);
  }
  return new RegExp(`^${re}$`);
}

export const globMatch = (pattern: string, value: string): boolean => globToRegExp(pattern).test(value);

/**
 * A filter list such as `branches: [main, 'release/**', '!release/old']`: a value matches when some positive pattern
 * matches and no later negative pattern un-matches it. An empty list matches everything.
 */
export function filterMatch(patterns: string[], value: string): boolean {
  if (!patterns.length) return true;
  let ok = false;
  for (const p of patterns) {
    if (p.startsWith('!')) {
      if (globMatch(p.slice(1), value)) ok = false;
    } else if (globMatch(p, value)) ok = true;
  }
  return ok;
}

/** `paths:` filters match when at least one changed file matches. */
export function pathsMatch(patterns: string[], changed: string[]): boolean {
  if (!patterns.length) return true;
  return changed.some((f) => filterMatch(patterns, f));
}

/** CODEOWNERS (gitignore-like): `*.sql`, `/docs/`, `src/**`, `docs/*`. */
export function ownersPatternMatches(pattern: string, path: string): boolean {
  let p = pattern;
  const anchored = p.startsWith('/') || p.slice(0, -1).includes('/');
  const dirOnly = p.endsWith('/');
  p = p.replace(/^\//, '').replace(/\/$/, '');
  let re = '';
  for (let i = 0; i < p.length; i++) {
    const ch = p[i] as string;
    if (ch === '*') {
      if (p[i + 1] === '*') {
        i++;
        if (p[i + 1] === '/') {
          re += '(?:.*/)?';
          i++;
        } else re += '.*';
      } else re += '[^/]*';
    } else if (ch === '?') re += '[^/]';
    else re += escapeRe(ch);
  }
  const prefix = anchored ? '^' : '^(?:.*/)?';
  const tail = dirOnly ? '/.*$' : /\/\*$/.test(pattern) ? '$' : '(?:/.*)?$';
  return new RegExp(prefix + re + tail).test(path);
}
