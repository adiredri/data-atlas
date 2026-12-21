// Wheel packs (ADR 0030, 0032): a few pure-Python wheels that Pyodide does not ship, one pack for mini-Spark
// (sqlframe, sqlglot, prettytable) and one for the tooling lessons (pandera, typer, structlog, tenacity,
// pydantic-settings). The browser's CSP blocks PyPI, so the build downloads the pinned
// files once, verifies their sha256 against assets.config.json and serves them from our own origin
// (engines/wheels/). Used by prepare-assets.mjs and by spark/problems.test.ts.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const sha256Of = (buf) => createHash('sha256').update(buf).digest('hex');

async function fetchWithRetry(url, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
  throw new Error(`download ${url}: ${last instanceof Error ? last.message : last}`);
}

/** `sqlframe-4.12.0-py3-none-any.whl` -> { name: 'sqlframe', version: '4.12.0' } */
export function parseWheelName(file) {
  const m = /^([A-Za-z0-9_.]+?)-([0-9][^-]*)-/.exec(file);
  if (!m) throw new Error(`not a wheel file name: ${file}`);
  return { name: m[1].replace(/_/g, '-'), version: m[2] };
}

/** Look the file's URL up in PyPI's JSON API (file URLs contain a content-addressed path). */
async function pypiUrl(file) {
  const { name, version } = parseWheelName(file);
  const meta = JSON.parse((await fetchWithRetry(`https://pypi.org/pypi/${name}/${version}/json`)).toString('utf8'));
  const hit = meta.urls.find((u) => u.filename === file);
  if (!hit) throw new Error(`${file} is not on PyPI (${name} ${version})`);
  return hit.url;
}

/**
 * Put the pinned wheels into `dest` (created if needed) and write `dest/index.json`.
 * Wheels come from `cacheDir` when present there (offline builds), else from PyPI. Every file is checked
 * against the pinned sha256.
 * @param {{ pyodidePackages: string[], needs?: Record<string,string[]>, files: Record<string,string> }} cfg  the "wheels" or "tooling" section of assets.config.json
 * @param {string} dest
 * @param {{ cacheDir?: string, log?: (m: string) => void }} [opts]
 * @returns {Promise<{ files: Record<string, number>, index: object }>}
 */
export async function prepareWheels(cfg, dest, opts = {}) {
  const log = opts.log ?? (() => {});
  await mkdir(dest, { recursive: true });
  const sizes = {};
  for (const [file, pinned] of Object.entries(cfg.files)) {
    const target = path.join(dest, file);
    let buf = null;
    if (opts.cacheDir) {
      try {
        buf = await readFile(path.join(opts.cacheDir, file));
      } catch {
        buf = null;
      }
    }
    if (!buf) {
      log(`downloading ${file}`);
      buf = await fetchWithRetry(await pypiUrl(file));
    }
    const digest = sha256Of(buf);
    if (digest !== pinned) throw new Error(`${file}: sha256 mismatch (got ${digest}, pinned ${pinned})`);
    await writeFile(target, buf);
    sizes[file] = buf.length;
  }
  const index = { pyodidePackages: cfg.pyodidePackages, wheels: Object.keys(cfg.files), ...(cfg.needs ? { needs: cfg.needs } : {}) };
  await writeFile(path.join(dest, 'index.json'), JSON.stringify(index));
  return { files: sizes, index };
}
