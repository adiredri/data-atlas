# Explanations for the project file explorer (`/project/files`)

Every `*.yaml` here is merged by `tools/course_ci/files.py`. Split by area (one file per top folder is a good size).
The keys under `entries` are paths in the platform repository (folders without a trailing slash).

```yaml
entries:
  src/commissions_pipeline/transformations/fact_payments.py:
    summary: 'one line, shown in the folder list'
    layer: 'Silver'            # optional; the screen guesses it from the folder
    name: 'why it is called so'
    what: 'what is inside and why it exists'
    place:                     # its place in the architecture: text, stations, or both
      text: '...'
      stations:
        - { name: 'bronze.payments', text: 'as it arrived' }
        - { name: 'silver.fact_payments', text: 'this file', here: true }
    without: 'what would happen without it'
    question: { q: 'an interview question', a: 'its answer' }
    links:                     # pages of this site
      - { to: '/term/medallion', label: 'Medallion' }
local:                         # on the learner's computer but not in Git
  - { name: '.venv', text: '...' }
trails:                        # a walk through several files
  - id: payment
    title: '...'
    stations:
      - title: 'ניקוי'
        path: src/commissions_pipeline/transformations/fact_payments.py
        match: ['read_new_bronze']   # text of the lines to highlight (not line numbers, so reformatting keeps them)
        text: '...'
        io: [{ name: 'bronze.payments', text: '...' }]
        why: 'why it matters to the next station'
        question: { q: '...', a: '...' }
require_all: false             # true once every file and folder is explained: then a gap fails CI
```

In every Hebrew text, put code words between backticks (`` `src` ``): they are shown in the code font, left to right.

`python -m tools.course_ci validate --only files` checks that every path and every `match` text still exists.
The source code itself (with its Hebrew comments) comes from the platform commit pinned in `platform.lock`.
