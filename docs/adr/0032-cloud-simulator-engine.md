# 0032. Cloud simulator engine: one JSON session, six kinds, graded on the final state

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
The cloud and DevOps track (ADR 0031, modules m77-m80) teaches IAM, network planning, cost, infrastructure as code, Kubernetes and CI pipelines. The learner has no cloud account and the site must stay free (zero-cost rule), so practice has to run in the browser. The existing engines are SQL (sql.js, DuckDB), Python (Pyodide) and Git (a simulator in TypeScript). The Git engine is the model: no dependencies, the whole state is plain JSON, and a problem is graded on the state the learner ends up in, not on the commands.

## Options considered
1. **Run real tools in WebAssembly** (OpenTofu, kubeconform, actionlint, the AWS policy simulator). Rejected: most have no browser build, those that do are megabytes each, and none runs without credentials or network.
2. **A server-side checker** (a Vercel function that shells out). Rejected: it costs money at scale, needs the learner's text to leave the page, and cannot be tested offline.
3. **One hand-written engine, six small analysers behind one interface (chosen).** `analyze(session)` returns findings, facts and a view; `grade(session, checks)` compares the final analysis with the problem's checks. It simulates the concepts, not the vendor tools, and says so on screen.

## Decision
- **Where.** `site/src/engines/cloud`, no runtime dependencies, loaded only by `features/cloud` through `React.lazy`, so the initial bundle grows by under 0.1 KB gzip (the arena list code knows one more language). The Python CI cannot run TypeScript, so `tools/course_ci/problems.py` checks the structure of a cloud problem and `site/src/engines/cloud/problems.test.ts` (the Engines workflow) solves every one of them.
- **State.** A session is `{kind, setup, files}`; `files` maps a file name to its text. Reset is "recreate from setup". A draft in the browser is the JSON of the edited files.
- **Kinds.** `iam` (AWS-style evaluation: explicit deny, permissions boundary, identity and resource policies, conditions, `${var}`), `cidr` (parse, overlap, usable hosts per provider, VLSM planner, peering), `cost` (an illustrative price table, always labelled as such), `iac` (a Terraform HCL subset and a Bicep subset, planned against a `state.json`), `k8s` (manifest rules: selectors, probes, resources, security context, Services, RBAC), `ci` (GitHub Actions workflow: triggers, `needs` graph, permissions, pinning, injection, secrets). Each rule has a stable id, a severity and a Hebrew message.
- **Grading.** Six check types (`no_finding`, `has_finding`, `decision`, `fact`, `resource_attr`, `file_contains`), all must pass, each with a Hebrew hint. Unparseable files always fail. A problem must fail when the first file is emptied, so an empty file never counts as "no findings".
- **YAML and HCL.** Own subset parsers (no anchors, aliases, tags or merge keys; keys are strings). The subset is documented in `course/AUTHORING-cloud.md`; input outside it is reported as a parse error, never guessed.
- **Language.** `lang: cloud` joins `sql`, `python` and `git` in the arena; ids are `cloud-NNN`. Lesson widgets are `widget: cloud-<scenario>`.
- **No real calls, no accounts.** Nothing is sent anywhere. Prices and limits in the simulator are teaching values and are labelled as such.

## Consequences
- Easier: a new rule is one function and a test; a new problem is one YAML file; lessons embed a scenario by id.
- Harder: the simulator is not the vendor tool. A policy or plan that passes here can still fail in the real service, and the lessons must say where the model stops (see "What the simulation does not do" in `course/AUTHORING-cloud.md`).
- To revisit: the HCL and Bicep subsets (modules, `for_each`, functions) if lessons need them; a second provider order of evaluation for IAM (Azure RBAC, GCP) if lessons teach it hands-on; real price tables only if a free, dated source exists.
