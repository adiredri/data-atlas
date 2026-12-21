# Engines

In-browser SQL (SQLite via sql.js, DuckDB-wasm) and Python (Pyodide) with a Hebrew-aware answer checker.
Design, measurements and the required CSP are in `docs/adr/0015-course-runtime.md`.

```ts
import { createSqlEngine, createPythonEngine, check } from 'src/engines';

const db = createSqlEngine({ kind: 'duckdb', onProgress: (p) => setProgress(p) });
await db.load('payments_raw');                 // fetches content/datasets/payments_raw.json
const res = await db.run('SELECT 1 AS x');     // never throws: read res.error_he
const verdict = check(problem.check, res);     // { ok, kind, message_he }

const py = createPythonEngine();               // nothing downloads until ready() or run()
const out = await py.run('import pandas as pd\npd.DataFrame({"a": [1]})');   // out.table is checker-ready

// PySpark (mini-Spark, ADR 0032): loads sqlframe + DuckDB on first use, gives the code a `spark` session
await py.run('result = spark.range(3)', { spark: true, capture: { variable: 'result' } });
```

Development
- `npm ci` here, then `npm test` (unit), `npm run typecheck`, `npm run test:e2e` (real Chromium, strict CSP).
- `npm run prepare-assets` builds `site/public/engines/` (workers + wasm). Add `-- --python-selfhost` to also copy
  Pyodide for offline work. Wheels come from the Pyodide CDN at build time, or from `PYODIDE_WHEEL_CACHE`.
- Workers (`workers/*.mjs`) are plain JS bundled by esbuild into static files; the page-side API is TypeScript
  with no runtime dependencies.
- **mini-Spark** (`spark/`): `atlas_spark.py` is the whole engine (browser and content CI), `loader.mjs` starts it in a
  Pyodide instance, `problems.test.ts` runs every `engine: spark` problem on real Pyodide (needs the Pyodide CDN and PyPI,
  or `PYODIDE_INDEX_URL` + `SPARK_WHEEL_CACHE` offline). The pinned wheel pack (`assets.config.json`, `wheels`) is
  downloaded by `prepare-assets` into `public/engines/wheels/`; `--skip spark` leaves it out. Authoring:
  `course/AUTHORING-pyspark.md`.
- **Tooling wheel pack** (`tooling/`): pandera, typer, structlog, tenacity and pydantic-settings, which Pyodide does not
  ship. `loader.mjs` detects the import, loads the Pyodide packages that module needs and unpacks the pinned wheels
  (`assets.config.json`, `tooling`), served from `public/engines/wheels-tooling/` (`--skip tooling` leaves them out).
  `pack.test.ts` runs every lesson widget that imports one of them on real Pyodide.
