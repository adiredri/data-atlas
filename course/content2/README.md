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
