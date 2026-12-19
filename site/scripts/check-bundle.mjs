#!/usr/bin/env node
/*
  Bundle budget (U4). Adds up the gzip size of the JavaScript the browser must download before the first screen:
  the entry script and every modulepreload in dist/index.html. Lazy route chunks do not count.
  Run after `npm run build`. BUDGET_KB overrides the limit. The default is the size when U4 landed (about 183 KB), so the
  check only stops growth (186 since round 4: the top-bar title, the day/night row in the avatar menu and the Git area, about 0.6 KB; round 4 workstreams must win it back); the goal in the UX audit is 130 KB, which needs the Radix toast and menus lazy-loaded.
*/
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const dist = join(fileURLToPath(new URL('..', import.meta.url)), 'dist');
const budgetKb = Number(process.env.BUDGET_KB ?? 186);
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const files = new Set();
for (const m of html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\srel="modulepreload"[^>]*\shref)="(\/[^"]+\.js)"/g)) files.add(m[1]);
for (const m of html.matchAll(/<link[^>]*\shref="(\/[^"]+\.js)"[^>]*\srel="modulepreload"/g)) files.add(m[1]);

let total = 0;
for (const f of files) {
  const kb = gzipSync(readFileSync(join(dist, f)), { level: 9 }).length / 1024;
  total += kb;
  console.log(`${kb.toFixed(1).padStart(7)} KB  ${f}`);
}
console.log(`${total.toFixed(1).padStart(7)} KB  initial JavaScript (gzip), budget ${budgetKb} KB`);
if (total > budgetKb) {
  console.error(`Over budget by ${(total - budgetKb).toFixed(1)} KB: lazy-load something, or raise BUDGET_KB with a reason.`);
  process.exit(1);
}
