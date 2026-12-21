# Authoring term examples (`example` and `example_cast`)

Every glossary term gets one concrete example, set in the **insurance commissions organisation**: the company that runs
[atlas-platform](https://github.com/adiredri/atlas-platform) (four source systems, medallion pipeline, daily run, Gold tables the
finance team signs off). The reader should finish the example knowing **who** does something, **in which meeting or document**,
and **with what number or artifact**. A definition says what a term is; the example shows what it looks like on a Tuesday.

Fields in `course/glossary/terms/<id>.yaml` (schema: `course/schema/term.schema.json`):

| Field | Rule |
|---|---|
| `example` | Hebrew, 2 to 4 sentences, 60 to 700 characters, one paragraph. Markdown-lite: `**bold**` for a person's name and `` `code` `` for a column, table, file or command. Nothing else (no lists, links, headings or HTML). |
| `example_cast` | Optional list of person ids from `course/org/people.yaml`, in the order they appear. The term sheet shows them as "name · role" chips under the text. Must be real ids and needs an `example`. |

The term sheet draws a box titled "דוגמה מהארגון" (the extended entries already have their own "דוגמה" section for code, so the two are
told apart). An entry without an example shows no box. Do not edit any other field of a term when you add an example.

## Rules for a good example

1. **One scenario, not a list.** One moment with a beginning and an outcome ("X saw Y, Z asked W, they decided V").
2. **Named person with a role.** Use a person from the cast table below, with the role in parentheses on first mention: `**מתן ברק** (מהנדס דאטה)`. Never invent a new person, a new team or a new system; if you need someone who is not in `people.yaml`, use a role ("אנליסט", "הצרכן") instead of a name.
3. **A number or an artifact.** A row count, a percentage, a date, a table or column name, a file path, a ticket, an ADR number. Use names that exist in atlas-platform (`dim_agent`, `reconciliation_status`, `silver/_quarantine/payments`, `agents.yaml`, `commissions_pipeline`, ADR 0001..0014) and keep the business rules true: chargeback window 90 days, renewal pays 50% of the first-year rate, override 10%, a payment goes on hold when the net falls below minus 500, tiers Bronze/Silver/Gold/Platinum, sources land at 19:30 and the pipeline runs at 20:00 Israel time.
4. **A meeting or a document.** Place it in one of the standing meetings (below) or a document type from `course/org/documents` (ADR, data contract, runbook, SLA doc, post-mortem...). That is how the learner learns who talks to whom.
5. **Not a repeat of `short`.** The definition is already on the card. Do not restate it ("X is a way to..."); show it in use, including what would have gone wrong without it. The validator rejects an example equal to `short`.
6. **No fluff.** No "imagine that", no moral at the end, no adjectives that do not carry a fact. If a sentence can be deleted without losing a name, a number or a decision, delete it.
7. **True to the term.** The scenario must be a correct use of the term in the real platform. If the term is not in the platform (a front-end term, a cloud service we do not use), set it in the same organisation anyway: the Data Atlas site team, the finance team's Excel, a vendor evaluation. Never claim the platform uses something it does not; the repo's code is the source of truth.
8. **Numbers are illustrative.** They are plausible, internally consistent and never presented as real measurements. Do not put a price, a version or a limit of a real product in an example unless you checked it (then it belongs in the term's `short` or long entry with a `verified` date, not here).
9. **Hebrew first.** Professional English words stay in English (`MERGE`, ADR, Pull Request); the build isolates Latin runs automatically, so never glue a Latin word to a Hebrew letter without a hyphen (`ב-Spark`).
10. **Terms of one lesson thread**: a new term from a content thread carries its own `example` when it is created.

## The cast: who does what on the commissions platform

From `course/org/people.yaml` (54 invented people; Adir is the CEO, for the experience). The first column is the id to put in
`example_cast`. Pick the person whose job the sentence is really about; do not use the same two people everywhere (spread the cast).

| Person id | Name | Role | What they do on this platform |
|---|---|---|---|
| `adir` | אדיר | CEO | Receives the QBR, asks for one clear number instead of three reports. |
| `noa-shapira` | נועה שפירא | CFO | Owns the definition of "net commission"; signs the monthly close; asks what it costs. |
| `ron-avrahami` | רון אברהמי | COO | Operations of agencies and payment runs; sponsor of delivery plans. |
| `tamar-goldman` | תמר גולדמן | CTO | Technology decisions, reliability, the 3 a.m. question; chairs architecture reviews with the data architect. |
| `amir-haddad` | אמיר חדד | CPO | Product priorities; the data product is one of his stakeholders' asks. |
| `yael-dayan` | יעל דיין | CISO | Security policy: masking, access, audit. |
| `ido-malka` | עידו מלכה | Head of Data | Prioritises the data roadmap, presents the QBR, owns data governance council. |
| `liat-ben-david` | ליאת בן־דוד | Data architect | Medallion layout, modelling (SCD2), writes the ADRs, leads design reviews. |
| `ori-segev` | אורי שגב | AI solution architect | Designs AI use cases on the data (RAG, agents, guardrails). |
| `lior-peretz` | ליאור פרץ | Data product manager | Consumers, metrics and the roadmap of the Gold tables; data product spec. |
| `shani-azulay` | שני אזולאי | Data steward | Definitions, owners, quarantine triage, data-quality review, governance council. |
| `matan-barak` | מתן ברק | Data engineer | Builds Bronze/Silver ingestion, SCD2, MERGE loads, the daily job. |
| `hadas-levin` | הדס לוין | Data engineer | Gold aggregations, backfills, incremental loads, late-arriving data. |
| `eitan-koren` | איתן קורן | Platform engineer | Databricks workspace, Unity Catalog, Terraform, CI/CD pipelines, secrets. |
| `noga-sasson` | נגה ששון | Analytics engineer | Serving views, semantic definitions, tests on the marts. |
| `gil-nahum` | גיל נחום | BI developer | Dashboards on `commissions_serving`; reports freshness complaints. |
| `maya-oren` | מאיה אורן | Data analyst | Asks the questions ("why did commissions drop in Q2?"); reads Gold via masked views. |
| `yonatan-rosen` | יונתן רוזן | Data analyst | Same, for the agency and region cuts. |
| `dana-mizrahi` | דנה מזרחי | Data scientist | Chargeback-risk and churn models; experiments and A/B tests. |
| `shai-cohen` | שי כהן | ML engineer | Feature pipelines, model serving, monitoring drift. |
| `rotem-ashkenazi` | רותם אשכנזי | FP&A | Forecasts and variance analysis; consumes `agent_commission_summary`. |
| `avi-tal` | אבי טל | Controller | Month-end close; reads `reconciliation_report` before signing. |
| `keren-hazan` | קרן חזן | Commissions accountant | Chargebacks, held payments, reconciliation breaks with the finance system. |
| `nir-ben-ami` | ניר בן־עמי | Procurement | Vendor contracts, licences, RFPs for tools. |
| `tali-regev` | טלי רגב | FinOps | Cloud cost, tags, budgets, showback. |
| `alon-dagan` | אלון דגן | PMO | Portfolio and governance of delivery; status reports and steerco. |
| `orly-sharabi` | אורלי שרעבי | Programme manager | Cross-team plans, dependencies, risks. |
| `tomer-fisher` | תומר פישר | Project manager | Plan, scope, RAID log of the data project. |
| `einav-lahav` | עינב להב | Scrum master | Runs sprint planning, daily, review and retro for the data team. |
| `moshe-biton` | משה ביטון | Agency manager | Business user: asks why an agent's payment is smaller. |
| `sivan-amar` | סיוון עמר | Account executive | Sales side: agent onboarding and tiers. |
| `yarden-mor` | ירדן מור | Customer success | Agent support, escalations about payments. |
| `hila-friedman` | הילה פרידמן | Support agent | First line: tickets from agents about statements. |
| `oren-sabag` | אורן סבג | Marketing manager | Campaign data, attribution, consent. |
| `nadav-eshel` | נדב אשל | Engineering manager | Runs the backend team that owns the source systems. |
| `reut-alfasi` | רעות אלפסי | Tech lead | Technical lead of the backend team; code review standards. |
| `omri-kaplan` | עומרי קפלן | Backend engineer | Changes in the commission engine and policy admin system (schema changes upstream). |
| `lihi-peled` | ליהי פלד | Backend engineer | Same, APIs and events. |
| `barak-yosef` | ברק יוסף | Frontend engineer | The agent portal and the Data Atlas site UI. |
| `gali-tzur` | גלי צור | QA engineer | Test plans, regression, acceptance tests of changes. |
| `daniel-ofer` | דניאל עופר | DevOps / SRE | On-call, monitoring, alerts, incident handling, deployment. |
| `hagit-nissim` | חגית ניסים | IT manager | Corporate IT, access requests, devices. |
| `sagi-amsalem` | שגיא אמסלם | Helpdesk | Access and account tickets. |
| `adi-vaknin` | עדי וקנין | Security engineer | Scanning, secrets, hardening, reviews of pipelines. |
| `itay-shalom` | איתי שלום | Infosec analyst | Alerts, audit logs, investigations. |
| `michal-ron` | מיכל רון | Product manager | Product requirements for the agent portal (a data consumer). |
| `elad-dror` | אלעד דרור | Product designer | Screens and design systems. |
| `shir-amit` | שיר עמית | UX researcher | Interviews with agents and finance users. |
| `yuval-navon` | יובל נבון | Business analyst | Requirements, definitions, source-to-target mappings with finance. |
| `shira-alon` | שירה אלון | Legal counsel | Contracts, regulation, retention. |
| `hen-avital` | חן אביטל | DPO | Privacy: PII, DPIA, deletion requests. |
| `liron-shamir` | לירון שמיר | Compliance officer | Regulatory obligations, controls. |
| `yoram-eliyahu` | יורם אליהו | Internal audit | Audit trail, evidence, control testing. |
| `hila-peretz` | הילה פרץ | HR / talent | Hiring, levels, onboarding, performance cycle. |

Grouping to remember: **data team** (Ido, Liat, Lior, Shani, Matan, Hadas, Eitan, Noga, Gil, Maya, Yonatan, Dana, Shai, Ori),
**delivery** (Alon, Orly, Tomer, Einav), **engineering** (Nadav, Reut, Omri, Lihi, Barak, Gali, Daniel, Hagit), **finance**
(Noa, Rotem, Avi, Keren, Nir, Tali), **security, legal and risk** (Yael, Adi, Itay, Hen, Shira, Liron, Yoram),
**product and business** (Amir, Michal, Elad, Shir, Yuval, Moshe, Sivan, Yarden, Hila, Oren).

## The standing meetings

Use these names so a term teaches the rhythm of the organisation too. The ones with a file are in `course/org/meetings/`; the data-quality review is an informal standing meeting of the data team (use it by name,
there is nothing to link to yet).

| Meeting | Hebrew name | When | Who typically speaks | What it decides |
|---|---|---|---|---|
| Daily stand-up (`daily-standup`) | סטנד-אפ יומי | every morning, 15 min | the data team, Einav | what runs, what is blocked; the first question is "did last night's run pass?" |
| Backlog refinement (`backlog-refinement`) | ליטוש backlog | weekly | Lior, Yuval, Matan, Hadas | clarifies and estimates stories before the sprint |
| Sprint planning (`sprint-planning`) | תוכנית ספרינט | start of a 2-week sprint | Einav, Lior, the team | sprint goal and what fits |
| Sprint review (`sprint-review`) | סקירת ספרינט | end of the sprint | the team, stakeholders (Moshe, Avi, Maya) | shows what shipped, collects feedback |
| Retrospective (`retrospective`) | רטרו | end of the sprint | the team, Einav | one to three improvement actions with an owner and a date |
| Design / architecture review (`design-review`) | סקירת תכנון | before building a decision that is hard to reverse | Liat, Tamar, Yael, Matan, Eitan | approves a design, writes an ADR |
| Data-quality review | סקירת איכות נתונים | weekly | Shani, Matan, Keren, Avi | quarantine counts, failing checks, who fixes what |
| Governance council (`governance-council`) | ועדת ממשל נתונים | monthly | Ido, Hen, Shani | definitions, ownership, access |
| Incident review (`postmortem-review`) | תחקיר תקלה | after an incident | Daniel, whoever was involved | blameless timeline, root cause, actions |
| Stakeholder sync (`stakeholder-sync`) | סנכרון עם בעלי עניין | every two weeks | Lior, Moshe, Noa's team | request status and expectations |
| Steering committee (`steerco`) | ועדת היגוי | monthly | Ron, Noa, Alon, Ido | budget, risks, go/no-go |
| Quarterly business review (`qbr`) | סקירה רבעונית | quarterly | Ido to Noa and Adir | results against targets, next quarter |
| 1:1 (`one-on-one`) | 1:1 | weekly | a manager and a report | growth, blockers |

## Seeds for common situations (use as a pattern, not a template to copy)

- **A change upstream breaks the data**: Omri or Lihi (backend) changes a column; Matan sees it as a failed check; the data contract and the design review decide.
- **Month-end close**: Keren and Avi read `reconciliation_report`; breaks go to Matan; Noa signs.
- **A business question**: Moshe asks why an agent was paid less; Maya answers from `commissions_serving`; Keren explains the chargeback.
- **An incident at night**: Daniel is paged at 20:40; the run is repeated safely; Einav schedules the incident review; the action goes to the next sprint.
- **A decision**: Liat writes an ADR, Tamar challenges it in the design review, Yael adds a security condition.
- **Privacy**: Hen asks which columns are PII; Adi checks the masking views; Yael signs the exception.
- **Cost**: Tali shows the monthly bill by tag; Eitan reduces cluster size; Noa asks about the QBR number.
- **People and process**: Hila runs the hiring loop; Einav runs the retro; Alon asks for a status report.

## Model examples (15)

These are already in the glossary; read two or three before writing your own.

| Term | Domain | Cast |
|---|---|---|
| `scd2` | modeling | Matan, Rotem |
| `medallion-architecture` | architecture | Liat, Avi |
| `quarantine` | quality | Shani, Keren |
| `data-contract` | quality | Eitan, Omri |
| `idempotency` | processing | Daniel, Hadas |
| `reconciliation` | quality | Keren, Avi, Matan |
| `orchestration` | orchestration | Matan, Einav |
| `ci-cd` | devops | Gali, Liat, Daniel |
| `adr` | architecture | Liat, Tamar |
| `unity-catalog` | governance | Yael, Eitan, Maya |
| `pii` | security | Hen, Adi |
| `retrospective` | product-management | Einav, Matan |
| `chargeback` | business | Moshe, Keren |
| `backfill` | orchestration | Hadas, Einav, Avi |
| `qbr` | business | Ido, Noa, Adir, Shani |

Pattern of the best one (`quarantine`): trigger with a number (14 of 52,000 rows, the 20:00 run), a named person and an artifact
(`silver/_quarantine/payments`), a hand-off to a second role (Keren, finance), a meeting that closes it (the weekly data-quality review),
and an outcome (corrected rows in the next run). It never says what quarantine is.

## Checks and the gate

`python -m tools.course_ci validate` checks every example: the schema (length, markdown-lite), `example_cast` ids against `people.yaml`,
that the text is not the same as `short`, balanced `**` and backticks, no lists, links or HTML, 2 to 4 sentences (a warning), and the Latin/Hebrew
bidi rules. It prints one warning with the number of terms that have no example yet. The final gate is
`python -m tools.course_ci validate --require-examples tier12` (tier 1 and 2 terms without an example are an error), and the release gate is
`--require-examples all`.

Do not run `link-lessons` just for examples, and do not touch the other fields of a term in an example-only change.
