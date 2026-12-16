/*
  Writes src/features/library/icons.data.json: the marks for every `icon:` slug used by
  course/glossary/terms/*.yaml. The library page loads this file lazily, so the 3,000-icon package
  never reaches the browser. A plain slug is a Simple Icons mark (CC0); `devicon:<name>` is the one-colour
  "plain" variant from the devicon package (MIT) for brands Simple Icons dropped. Run `npm run gen:icons` after adding a term with a new `icon:`;
  src/features/library/icons.test.ts fails when the file is out of date.
*/
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as simpleIcons from 'simple-icons';

const deviconDir = new URL('../node_modules/devicon/icons/', import.meta.url).pathname;

const termsDir = new URL('../../course/glossary/terms/', import.meta.url).pathname;
const out = new URL('../src/features/library/icons.data.json', import.meta.url).pathname;

const slugs = new Set();
for (const name of readdirSync(termsDir)) {
  if (!name.endsWith('.yaml')) continue;
  const m = /^icon: ((?:devicon:)?[a-z0-9]+)\s*$/m.exec(readFileSync(join(termsDir, name), 'utf8'));
  if (m && m[1] !== 'null') slugs.add(m[1]);
}

/** The one-colour "plain" (or "original") variant: every path joined, the first fill as the brand colour. */
function readDevicon(name) {
  let svg;
  for (const variant of ['plain', 'original']) {
    try {
      svg = readFileSync(join(deviconDir, name, `${name}-${variant}.svg`), 'utf8');
      break;
    } catch {
      /* try the next variant */
    }
  }
  if (!svg) throw new Error(`devicon has no "${name}"`);
  const paths = [...svg.matchAll(/<path\b[^>]*?\sd="([^"]+)"[^>]*>/g)].filter((m) => !/fill="none"/.test(m[0])).map((m) => m[1]);
  const fill = /fill="#([0-9a-fA-F]{3,6})"/.exec(svg)?.[1] ?? '1e3a8a';
  const hex = (fill.length === 3 ? [...fill].map((c) => c + c).join('') : fill).toUpperCase();
  return { path: paths.join(' '), hex, vb: 128 };
}

const bySlug = new Map(Object.values(simpleIcons).filter((v) => v && typeof v === 'object' && v.slug).map((v) => [v.slug, v]));
const data = {};
for (const slug of [...slugs].sort()) {
  if (slug.startsWith('devicon:')) {
    data[slug] = readDevicon(slug.slice(8));
    continue;
  }
  const icon = bySlug.get(slug);
  if (!icon) throw new Error(`Simple Icons has no "${slug}" (see course/glossary/README.md: use icon: null)`);
  data[slug] = { path: icon.path, hex: icon.hex };
}
writeFileSync(out, `${JSON.stringify(data, null, 1)}\n`);
console.log(`wrote ${Object.keys(data).length} icons to src/features/library/icons.data.json`);
