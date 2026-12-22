/*
  Writes src/features/library/icons.data.json (one colour) and icons.color.json (full colour): the marks for every `icon:` slug used by
  course/glossary/terms/*.yaml. The library page loads them lazily, so the icon packages never reach
  the browser. Slug forms (licences: docs/THIRD_PARTY_ICONS.md):
    <name>          Simple Icons, one colour (CC0)
    devicon:<name>  devicon "plain" variant, one colour (MIT)
    logos:<name>    SVG Logos via Iconify, full colour (CC0)
    vscode:<name>   vscode-icons file-type mark via Iconify, full colour (MIT)
    lobe:<name>     LobeHub static SVG, AI brands (MIT)
  A one-colour mark is stored as {path, hex}; the others as {svg}, a checked SVG document that the page
  shows through <img> (no script or external reference can run or load from there).
  Run `npm run gen:icons` after adding a term with a new `icon:`;
  src/features/library/icons.test.ts fails when the file is out of date.
*/
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import * as simpleIcons from 'simple-icons';

const deviconDir = new URL('../node_modules/devicon/icons/', import.meta.url).pathname;

const termsDir = new URL('../../course/glossary/terms/', import.meta.url).pathname;
const library = new URL('../src/features/library/', import.meta.url).pathname;

const slugs = new Set();
for (const name of readdirSync(termsDir)) {
  if (!name.endsWith('.yaml')) continue;
  const m = /^icon: ((?:(?:devicon|logos|vscode|lobe):)?[a-z0-9-]+)\s*$/m.exec(readFileSync(join(termsDir, name), 'utf8'));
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

const require = createRequire(import.meta.url);
const iconify = { logos: require('@iconify-json/logos/icons.json'), vscode: require('@iconify-json/vscode-icons/icons.json') };
const lobeDir = new URL('../node_modules/@lobehub/icons-static-svg/icons/', import.meta.url).pathname;

/** A mark is drawing only: anything that could run or fetch stops the build. */
const UNSAFE = /<(script|foreignObject|image|style|a|iframe)\b|\son\w+\s*=|(href|src)\s*=\s*["'](?!#)|url\(\s*["']?(?!#)|@import|<!DOCTYPE|<!ENTITY/i;
function checked(slug, svg) {
  if (UNSAFE.test(svg)) throw new Error(`unsafe SVG in "${slug}"`);
  return { svg };
}

function readIconify(set, name, slug) {
  const pack = iconify[set];
  const key = set === 'vscode' ? `file-type-${name}` : name;
  const icon = pack.icons[key] ?? pack.icons[pack.aliases?.[key]?.parent];
  if (!icon) throw new Error(`${set} has no "${name}"`);
  const w = icon.width ?? pack.width ?? 16;
  const h = icon.height ?? pack.height ?? 16;
  // the viewBox gives the <img> its shape, so a wide mark is fitted and never stretched
  return checked(slug, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${icon.left ?? 0} ${icon.top ?? 0} ${w} ${h}" width="${w}" height="${h}">${icon.body}</svg>`);
}

function readLobe(name, slug) {
  const svg = readFileSync(join(lobeDir, `${name}.svg`), 'utf8')
    .replace(/<title>.*?<\/title>/s, '')
    .replace(/currentColor/g, '#111111')
    .replace(/\s(width|height)="1em"/g, ' $1="24"')
    .replace(/\sstyle="[^"]*"/, '')
    .trim();
  return checked(slug, svg);
}

const bySlug = new Map(Object.values(simpleIcons).filter((v) => v && typeof v === 'object' && v.slug).map((v) => [v.slug, v]));
const data = {};
for (const slug of [...slugs].sort()) {
  if (slug.startsWith('devicon:')) {
    data[slug] = readDevicon(slug.slice(8));
    continue;
  }
  const [source, name] = slug.includes(':') ? slug.split(':') : [null, slug];
  if (source) {
    data[slug] = source === 'lobe' ? readLobe(name, slug) : readIconify(source, name, slug);
    continue;
  }
  const icon = bySlug.get(slug);
  if (!icon) throw new Error(`Simple Icons has no "${slug}" (see course/glossary/README.md: use icon: null)`);
  data[slug] = { path: icon.path, hex: icon.hex };
}
// two files, so neither grows past what one lazy request should carry
for (const [file, colour] of [['icons.data.json', false], ['icons.color.json', true]]) {
  const part = Object.fromEntries(Object.entries(data).filter(([, v]) => Boolean(v.svg) === colour));
  writeFileSync(join(library, file), `${JSON.stringify(part, null, 1)}\n`);
  console.log(`wrote ${Object.keys(part).length} icons to src/features/library/${file}`);
}
