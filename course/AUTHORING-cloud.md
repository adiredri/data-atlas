# Authoring cloud simulator content (widgets and `cloud-NNN` problems)

Engine: `site/src/engines/cloud` (ADR 0033). It is a **simulation in the browser**: no cloud account, no network call, no cost. It teaches the
concepts (how a policy is decided, how a subnet plan is cut, what a plan will do), not a vendor tool. Say so in a lesson that uses it.

Lessons of the cloud and DevOps track (m77 to m80, threads Q1 to Q4) **embed the widgets below** with `widget: <id>` in their front matter,
and link the problems through the `lessons:` field of each problem (and `code_refs`/quizzes as usual). Do not edit the engine; ask the Q5
owner for a missing rule.

## 1. Lesson widgets

Put `widget: cloud-iam` (one id) in the front matter of a lesson. The widget mounts in the lesson's "play" section: a short brief, "what to try",
the files in an editor, and live tables and findings under them. It grades nothing and stores nothing.

| Widget id | Kind | Files | Teaches |
|---|---|---|---|
| `cloud-iam` | iam | `policy.json` | a too-wide Allow, four requests, why each is allowed or denied |
| `cloud-iam-conditions` | iam | `policy.json` | a `Condition` (source IP, MFA, tags) and `${aws:username}` variables |
| `cloud-iam-boundary` | iam | `policy.json`, `boundary.json` (read-only) | permissions boundary: the effective permission is the intersection |
| `cloud-cidr` | cidr | `network.json` | VNet and subnets, reserved addresses, the "suggest a split" button (VLSM) |
| `cloud-cidr-peering` | cidr | `network.json` | peering needs non-overlapping ranges; private ranges |
| `cloud-cost` | cost | `estimate.json` | monthly cost of a small platform against a budget |
| `cloud-cost-finops` | cost | `estimate.json` | reserved, spot, tiers, tags (a FinOps review) |
| `cloud-iac` | iac | `main.tf`, `state.json` (read-only) | what a Terraform plan will create, change, replace or destroy |
| `cloud-iac-bicep` | iac | `main.bicep`, `state.json` (read-only) | the same in Bicep (`what-if`) |
| `cloud-k8s` | k8s | `manifest.yaml` | Deployment, Service, probes, resources, security context |
| `cloud-k8s-rbac` | k8s | `rbac.yaml` | Role, binding, `cluster-admin` and wildcards |
| `cloud-ci` | ci | `workflow.yml` | jobs, `needs`, triggers, permissions |
| `cloud-ci-security` | ci | `workflow.yml` | script injection and unpinned third-party actions |

The scenarios are defined in `site/src/engines/cloud/scenarios.ts` (`SCENARIOS`); each has `title_he`, `hint_he` and `try_he` (what the learner
should try), which the widget prints. A lesson should add its own text and not repeat them.

## 2. Problems (`course/problems/cloud/cloud-NNN.yaml`, ids `cloud-001` to `cloud-040`)

Common fields as in the other arena problems (`id`, `title_he`, `difficulty`, `topics` (glossary terms), `interview`, `roles`, `prompt`, `hints` (exactly three,
each with a Hebrew letter), `solution`, `explanation`, `lessons`, `verified`, `status`), plus:

```yaml
lang: cloud
cloud_kind: iam            # iam | cidr | cost | iac | k8s | ci
cloud_setup:
  files:
    - {name: policy.json, content: '...'}                 # editable
    - {name: boundary.json, content: '...', readonly: true, role: boundary}
  requests: [...]          # iam only
  provider: azure          # cidr only: aws | azure | gcp
  requirements: [{name: ingest, hosts: 120}]   # cidr only
  peers: ['10.0.0.0/16']   # cidr only
  budget_usd: 700          # cost only
  required_tags: [owner]   # cost and iac
  require_sha_pinning: true   # ci only (actions/* must be pinned too)
cloud_checks: [...]        # see section 3; every check needs `hint_he`
solution: |                # one file: the text. Several: sections that start with `=== <file name>`
```

Rules of thumb:

- **Grade the final state, never the route.** Any correct answer passes.
- **Every problem must fail at the start and when the first file is emptied.** An empty file has no findings, so a problem made only of `no_finding` checks passes
  on nothing. Add a positive `fact` (a count, a name) or a `decision`. `problems.test.ts` enforces this for all problems.
- **The prompt names what must stay true** (for example "keep one Deployment"), and a check enforces it.
- Hints go from a nudge to nearly the answer. Do not give the solution in hint 1.
- A Hebrew sentence with Latin names: use backticks or a hyphen (`ב-main`), never a Latin word glued to a Hebrew letter. Quote YAML scalars that contain `: `.
- `lessons:` must be real lesson ids. `topics:` must be glossary terms.

## 3. Check types (all must pass)

| `type` | Parameters | Meaning |
|---|---|---|
| `no_finding` | `rule?`, `min_severity?` (default `high`) | no finding of that rule, or none at that severity or worse |
| `has_finding` | `rule` | the engine must still report this rule (rarely used) |
| `decision` | `request`, `expect` (`allow`, `deny`, `explicit-deny`, `implicit-deny`) | iam: the outcome of one request (`deny` means either kind) |
| `fact` | `path` (dotted string or array of segments), then `equals`, `gte`, `lte`, `gt`, `lt`, `includes`, `not_includes` or `exists` | a number or a name from the analysis |
| `resource_attr` | `resource`, `attr`, then `equals`, `exists` or `includes` | iac: an attribute of a planned resource (`properties.supportsHttpsTrafficOnly`) |
| `file_contains` | `file`, `text`, `regex?`, `negate?` | the final text of a file |

Use an **array path** when a segment contains a dot (`['usable', 'app']`, `['gb', 'storage.hot']`). Unreadable files always fail an extra
first item, "the files read without errors".

### Facts per kind

- **iam**: `decisions` (`{requestId: allow | explicit-deny | implicit-deny}`), `allowedActions`, `statementCount`.
- **cidr**: `vnetPrefix`, `vnetSize`, `prefixes` and `usable` (by subnet name), `overlaps`, `subnetCount`, `freeAddresses`, `largestFreeBlock`, `usedPct`.
- **cost**: `total`, `budget`, `underBudget`, `byCategory`, `perSku`, `qty`, `gb`, `gbTotal`, `minHours`, `itemCount`.
- **iac**: `plan` (`add`, `change`, `destroy`, `replace`, `create`, `none`), `actions` (by address), `resources` (address to flat attributes), `resourceCount`, `outputs`, `language`.
- **k8s**: `objects`, `kinds` (count by kind), `workloads`, `containers`, `images`.
- **ci**: `jobs`, `steps`, `events`, `order` (a valid run order), `usesCount`, `pinnedActions`, `secretsUsed`, `acyclic`.

### Rule ids (what `no_finding` and `has_finding` name)

- **iam**: `iam-full-admin`, `iam-wildcard-action`, `iam-service-wildcard`, `iam-wildcard-resource`, `iam-allow-notaction`, `iam-allow-notresource`, `iam-passrole-wildcard`, `iam-public-principal`, `iam-missing-version`, `iam-invalid-json`, `iam-invalid-policy`, `iam-invalid-statement`, `iam-invalid-condition`.
- **cidr**: `cidr-invalid`, `cidr-host-bits`, `cidr-not-private`, `cidr-peer-overlap`, `cidr-duplicate-name`, `cidr-size-limit`, `cidr-outside-vnet`, `cidr-too-small`, `cidr-wasteful`, `cidr-missing-subnet`, `cidr-overlap`, `cidr-invalid-json`.
- **cost**: `cost-unknown-sku`, `cost-invalid-item`, `cost-over-budget`, `cost-always-on-dev`, `cost-spot-stateful`, `cost-missing-owner-tag`, `cost-egress-heavy`, `cost-no-discount`, `cost-reserved-dev`, `cost-invalid-json`.
- **iac**: `iac-azure-immutable` (Bicep: a new `location` or `kind`), `iac-public-storage`, `iac-no-https`, `iac-weak-tls`, `iac-unencrypted`, `iac-public-network`, `iac-open-ingress`, `iac-hardcoded-secret`, `iac-missing-tags`, `iac-sensitive-output`, `iac-unpinned-provider`, `iac-plan-destroys-stateful`, `iac-prevent-destroy`, `iac-old-api-version`, `iac-parse-error`, `iac-invalid-state`.
- **k8s**: `k8s-selector-mismatch`, `k8s-image-latest`, `k8s-image-no-tag`, `k8s-no-requests`, `k8s-no-limits`, `k8s-request-gt-limit`, `k8s-no-readiness`, `k8s-no-liveness`, `k8s-privileged`, `k8s-privilege-escalation`, `k8s-run-as-root`, `k8s-writable-rootfs`, `k8s-host-namespace`, `k8s-secret-in-env`, `k8s-secret-in-git`, `k8s-secret-bad-base64`, `k8s-missing-volume`, `k8s-service-no-endpoints`, `k8s-service-no-selector`, `k8s-service-port-mismatch`, `k8s-ingress-missing-service`, `k8s-ingress-port-mismatch`, `k8s-hpa-missing-target`, `k8s-hpa-min-gt-max`, `k8s-rbac-cluster-admin`, `k8s-rbac-wildcard`, `k8s-rbac-escalate`, `k8s-rbac-secrets`, `k8s-rbac-everyone`, `k8s-rbac-anonymous`, `k8s-rbac-missing-role`, `k8s-rbac-missing-sa`, `k8s-deprecated-api`, `k8s-single-replica`, `k8s-bad-name`, `k8s-yaml-error`.
- **ci**: `ci-no-trigger`, `ci-no-jobs`, `ci-needs-unknown`, `ci-needs-cycle`, `ci-no-runs-on`, `ci-no-steps`, `ci-no-permissions`, `ci-write-all`, `ci-continue-on-error`, `ci-no-timeout`, `ci-deploy-no-environment`, `ci-deploy-no-concurrency`, `ci-hardcoded-secret`, `ci-action-no-ref`, `ci-action-branch-ref`, `ci-action-not-sha`, `ci-prt-checkout`, `ci-script-injection`, `ci-curl-pipe-shell`, `ci-yaml-error`.

Severities: `error` (the file cannot be read or is invalid; `no_finding` never counts these, the "files read" item does), `critical`, `high`, `medium`, `low`, `info`.

## 4. File formats, by kind

- **iam**: a policy JSON (`Version`, `Statement` with `Effect`, `Action`/`NotAction`, `Resource`/`NotResource`, `Principal`, `Condition`). `requests` are `{id, label_he, action, resource, principal?, context?}`.
  Evaluation order (AWS style, stated on screen): explicit Deny, boundary must Allow, identity or resource policy must Allow, otherwise implicit deny. Files with `role: resource` are resource policies,
  `role: boundary` boundaries. Condition operators supported: `String*`, `Arn*`, `Numeric*`, `Date*`, `IpAddress`/`NotIpAddress`, `Bool`, `Null`, with `ForAnyValue`/`ForAllValues` and `IfExists`; policy variables `${aws:username}` and any key in `context`.
- **cidr**: JSON `{vnet, subnets: [{name, cidr}]}`. Reserved addresses per subnet: 5 in AWS and Azure, 4 in GCP. Size limits follow the provider: a VPC and its subnets are /16 to /28 in AWS, and /8 to /29 in Azure and GCP.
- **cost**: JSON `{items: [{sku, qty?, hours?, gb?, pricing?, env?, tags?}]}`. `pricing`: `on-demand`, `reserved-1y` (x0.65), `reserved-3y` (x0.5), `spot` (x0.3). A month is 730 hours. A reserved item is billed for the whole month even when `hours` is lower.
  **The price table is illustrative** (labelled so on the screen) and has 18 SKUs (`vm.small`, `vm.medium`, `vm.large`, `k8s.control-plane`, `db.medium`, `dbu.jobs`, `dbu.sql`, `storage.hot`, `storage.cool`, `storage.archive`, `disk.ssd`,
  `egress`, `nat.gateway`, `nat.data`, `lb.standard`, `functions.requests`, `logs.ingest`, `monitor.metrics`). Never present them as real prices; a lesson that quotes real prices must say where and when it checked.
- **iac**: Terraform (HCL subset: `resource`, `variable`, `output`, `locals`, `provider`, `terraform` blocks, strings, numbers, booleans, lists, maps, `var.x`, `local.x`, references and `${}` interpolation) or Bicep (`param`, `var`, `resource`, `output`, objects and arrays, `'${x}'` interpolation, `existing`).
  Not supported: expanding modules, `for_each`/`count`, functions, `dynamic` blocks, conditionals. The plan is computed against `state.json`: `{resources: [{address, type, attrs}]}` where `attrs` are flat keys (`'properties.supportsHttpsTrafficOnly': true`). Changing an attribute in the small "forces new" table (for example `name`, `location`, `identifier`, `cidr_block`, plus a few per resource type; it is NOT the provider's real schema)
  makes a replace; removing a resource destroys it. The state file is read-only.
- **k8s**: one or more YAML documents separated by `---`. Workloads (Deployment, StatefulSet, DaemonSet, ReplicaSet, Job, CronJob, Pod) get the container rules; Service, Ingress, HorizontalPodAutoscaler, Secret, Role, ClusterRole, RoleBinding, ClusterRoleBinding and ServiceAccount get their own cross-checks. Other kinds are counted and otherwise ignored.
- **ci**: a GitHub Actions workflow. Azure Pipelines and GitLab CI have other key names and the same ideas; a lesson can show them as read-only text next to the widget.
- **YAML subset** (all YAML kinds): block maps and lists, flow collections, `|` and `>` scalars, comments, `---`. No anchors, aliases, tags or merge keys. Keys are always strings, so `on:` stays the key `on`. Tabs are an error.

## 5. What the simulation does not do

Say these in the lesson that uses the widget, in your own words:

- The IAM evaluator implements one provider's order (AWS). Azure RBAC (role assignments and scope) and GCP (inheritance through folders) differ; the widget is not a substitute for the provider's policy simulator.
- No SCPs, session policies, resource-based cross-account rules, ABAC beyond the tag keys in `context`.
- The cost table is invented. Egress, tiers and discounts are modelled with one number each.
- The Terraform and Bicep subsets are small; a real `plan` also evaluates providers, modules and data sources, and shows "known after apply".
- The Kubernetes checks are lint rules, not the API server's admission or schema validation.
- Nothing is run: a workflow that passes here can still fail on a runner.

## 6. Checks before you commit

```bash
python -m tools.course_ci validate --enforce-coverage      # schema, topics, lessons, cloud structure
cd site/src/engines && npx tsc -p . && npx vitest run cloud # every problem fails at the start and passes with its solution
```

A new problem file needs no code. A new **rule** or **widget scenario** is an engine change: add the rule with a unit test in `cloud.test.ts` and, if a problem uses it, list it in section 3.
