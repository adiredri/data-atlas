# Content2 term claims

Each thread of the content2 release may create only the glossary terms listed in `claims/<thread>.yaml`
(ids, English and Hebrew names, first domain). Rules, enforced by `python -m tools.course_ci validate`
(check `claims`, ADR 0030):

- one file per thread, named after the thread (`B1.yaml` ... `G3.yaml`);
- an id is claimed once across all files;
- no id, English name or Hebrew name may clash with an existing term or alias; if you find a clash, add an
  alias to the existing term and remove the row from your claim file;
- the domain must exist in `course/glossary/domains.yaml`.

| Group | Files | Terms |
|---|---|---|
| Lesson threads, NumPy to executives (B1-B4) | B1 18, B2 27, B3 21, B4 19 | 85 |
| Lesson threads, C wave (C1-C6) | C1 17, C2 14, C3 16, C4 14, C5 4, C6 13 | 78 |
| Lesson threads, D wave (D1-D7) | D1 24, D2 12, D3 22, D4 17, D5 24, D6 23, D7 23 | 145 |
| Role and org threads (R1-R7) | R1 4, R2 11, R3 7, R4 20, R6 4, R7 2 | 48 |
| Glossary threads (management terms) | G1 130, G2 120, G3 110 | 360 |

## TPM academy and cloud/DevOps track (X0b, ADR 0031)

| Group | Files | Terms |
|---|---|---|
| TPM academy (m73-m76, role pages) | T1 45, T2 23, T3 21, T4 11, T5 6, T6 5 | 111 |
| Cloud and DevOps (m77-m80, simulator, role pages) | Q1 21, Q2 27, Q3 21, Q4 24, Q5 4, Q6 2 | 99 |

Threads: T1 m73 lessons 1-5, T2 m73 lessons 6-10, T3 m74, T4 m75 (20 templates), T5 m76 (12 cases), T6 TPM role pages, interview round and leftovers; Q1 m77, Q2 m78, Q3 m79, Q4 m80, Q5 cloud simulator, Q6 cloud and DevOps role pages and leftovers.

### Link only, never claim again
Candidates that already exist or are claimed by another thread. A lesson thread links the id in the last column (the term is created by its owner, so a lesson may only `[[link]]` it after that term exists; before that, name it in plain text).

| Wanted by | Wanted | Link this instead |
|---|---|---|
| T1 | wbs | wbs |
| T1 | gantt | gantt-chart |
| T1 | critical-path | critical-path |
| T1 | pmbok | pmbok |
| T1 | prince2 | prince2 |
| T1 | total-cost-of-ownership | tco |
| T1 | program-management | programme-management |
| T1 | portfolio-management | project-portfolio |
| T1 | benefits-realization | benefits-realization (claimed by B4) |
| T1 | steering-committee | steering-committee |
| T1 | project-sponsor | project-sponsor (claimed by B4) |
| T1 | stage-gate | stage-gate |
| T2 | build-buy-partner | build-buy-partner (claimed by G2) |
| T2 | data-product-manager | data-product-manager |
| T2 | definition-of-ready | definition-of-ready |
| T3 | jira | jira (claimed by B4) |
| T3 | rpa | robotic-process-automation (claimed by G2) |
| T3 | vendor-lock-in | vendor-lock-in |
| T4 | project-charter | project-charter (claimed by B4) |
| T4 | gap-analysis | gap-analysis |
| T4 | communication-plan | communication-plan (claimed by B4) |
| T4 | design-review | design-review |
| T4 | cutover-plan | cutover-plan (claimed by R3) |
| T4 | root-cause-analysis | root-cause-analysis |
| T6 | program-manager | program-manager |
| T6 | chief-ai-officer | caio (claimed by G3) |
| T6 | chief-information-officer | cio (claimed by G3) |
| Q1 | availability-zone | region-availability-zone |
| Q1 | least-privilege | least-privilege |
| Q1 | service-principal | service-principal |
| Q1 | cidr | cidr (claimed by D1) |
| Q1 | subnet | subnet (claimed by D1) |
| Q1 | private-endpoint | private-endpoint |
| Q1 | dns | dns (claimed by D1) |
| Q1 | storage-tier | storage-class |
| Q1 | virtual-machine | virtual-machine |
| Q1 | autoscaling | autoscaling |
| Q1 | egress-cost | egress-cost |
| Q1 | well-architected-framework | well-architected-framework |
| Q1 | iaas-paas-saas | saas |
| Q1 | hybrid-cloud | multi-cloud |
| Q1 | multi-cloud | multi-cloud |
| Q1 | single-sign-on | single-sign-on |
| Q1 | multi-factor-authentication | mfa |
| Q1 | api-gateway | api-gateway |
| Q1 | savings-plan | savings-plan |
| Q1 | showback-chargeback | showback-chargeback |
| Q1 | container-registry | artifact-repository |
| Q2 | entra-id | azure-active-directory |
| Q2 | network-security-group | network-security-group |
| Q2 | adls-gen2 | adls |
| Q3 | failed-deployment-recovery-time | mttr |
| Q3 | build-artifact | build-artifact |
| Q3 | artifact-repository | artifact-repository |
| Q3 | trunk-based-development | trunk-based-development |
| Q3 | rolling-deployment | rolling-deployment |
| Q3 | configuration-drift | drift-detection |
| Q3 | dataops | platform-engineer |
| Q3 | environment-promotion | environment-promotion |
| Q3 | shift-left | shift-left |
| Q3 | immutable-infrastructure | immutable-infrastructure |
| Q3 | workload-identity-federation | workload-identity-federation |
| Q3 | self-hosted-runner | runner |
| Q4 | distributed-tracing | distributed-tracing |
| Q4 | structured-logging | structured-logging |
| Q4 | burn-rate | burn-rate |
| Q4 | blameless-postmortem | postmortem |
| Q4 | on-call-rotation | on-call |
| Q4 | capacity-planning | capacity-planning |
| Q6 | platform-engineer | platform-engineer |
| Q6 | devops-engineer | devops-sre (alias) |
| Q6 | site-reliability-engineer | devops-sre (alias) |
| Q6 | finops-practitioner | finops (alias) |
