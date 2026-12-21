/**
 * Starting states of the GitHub widgets (`widget: github-pr | github-actions | github-protect`) and the base
 * repositories that GitHub problems start from (`@repo commissions` in a `github_setup`).
 * Setups are written in the language the learner types; `@origin` runs as a teammate (Dana) in the remote,
 * `@actor <user> gh ...` acts on GitHub as someone else.
 */

export interface GithubScenario {
  id: string;
  title_he: string;
  hint_he: string;
  setup: string[];
  /** which panel the widget shows */
  panel: 'pr' | 'actions' | 'protect';
}

const IDENT = ['git config user.name "You"', 'git config user.email "you@example.com"'];

/** A shell command that writes a file with the given lines. Avoid backslashes and percent signs in `text`. */
export function put(path: string, text: string, who = ''): string {
  const body = text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/\n/g, '\\n');
  return `${who}printf "${body}\\n" > ${path}`;
}

export const CI_YML = `name: CI
on:
  push:
    branches: [main]
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
          cache: pip
      - run: pip install -r requirements.txt
      - run: pytest
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: ruff check .`;

const BASE_FILES: Array<[string, string]> = [
  ['README.md', '# Commissions pipeline'],
  ['requirements.txt', 'pandas==2.2.0\nrequests==2.31.0'],
  ['src/commissions.py', 'RATE = 0.10\n\ndef commission(amount):\n    return amount * RATE'],
  ['tests/test_commissions.py', 'from src.commissions import commission\n\ndef test_rate():\n    assert commission(100) == 10'],
  ['.github/workflows/ci.yml', CI_YML],
];

/** `@repo commissions`: a GitHub repository `acme/project` with a Python project and a CI workflow, cloned for the learner. */
export function baseRepo(name: string): string[] {
  if (name !== 'commissions') throw new Error(`@repo: unknown base repository "${name}" (use "commissions")`);
  return [
    '@origin git config user.name "Dana"',
    '@origin git config user.email "dana@example.com"',
    ...BASE_FILES.map(([p, t]) => put(p, t, '@origin ')),
    '@origin git add .',
    '@origin git commit -m "Initial commit"',
    '@clone origin https://github.com/acme/project.git',
    ...IDENT,
  ];
}

const switchMain = '@origin git switch main';

export const SCENARIOS: Record<string, GithubScenario> = {
  'github-pr': {
    id: 'github-pr',
    panel: 'pr',
    title_he: 'pull request פתוח וצוות',
    hint_he: 'דנה פתחה PR #1 וביקשה ממכם ביקורת. הריפו acme/project עם בדיקות CI. נסו gh pr view 1, gh pr checks 1, gh pr review 1 ו-gh pr merge 1 --squash.',
    setup: [
      '@repo commissions',
      '@origin git switch -c feature/fx-rates',
      put('src/fx.py', 'RATES = {"USD": 3.6, "EUR": 3.9}', '@origin '),
      '@origin git add src/fx.py',
      '@origin git commit -m "Add FX rates table"',
      switchMain,
      '@actor Dana gh pr create --head feature/fx-rates --title "Add FX rates table" --body "Needed for the EUR agents." --reviewer You',
    ],
  },
  'github-actions': {
    id: 'github-actions',
    panel: 'actions',
    title_he: 'workflow שרץ על כל push',
    hint_he: 'ב-.github/workflows יש ci.yml ו-deploy.yml. ערכו, הריצו actionlint, דחפו ובדקו gh run list ו-gh run view. שום קוד לא רץ באמת: זה סימולטור.',
    setup: [
      '@repo commissions',
      put('.github/workflows/deploy.yml', 'name: Deploy\non:\n  workflow_dispatch:\n    inputs:\n      target:\n        description: Environment\n        required: true\n        default: dev\npermissions:\n  contents: read\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    environment: production\n    steps:\n      - uses: actions/checkout@v4\n      - run: databricks bundle deploy -t ${{ inputs.target }}\n        env:\n          DATABRICKS_TOKEN: ${{ secrets.DATABRICKS_TOKEN }}'),
      'git add .',
      'git commit -m "Add deploy workflow"',
      'git push',
      '@actor You gh sim env production --reviewer You',
    ],
  },
  'github-protect': {
    id: 'github-protect',
    panel: 'protect',
    title_he: 'ענף main מוגן',
    hint_he: 'main דורש PR, אישור אחד, בדיקה test ובעלי קוד מ-CODEOWNERS. אתם עם הרשאת write. נסו git push ל-main ואז gh pr view 1.',
    setup: [
      '@repo commissions',
      put('.github/CODEOWNERS', '* @Dana\n/src/ @acme/data-team', '@origin '),
      '@origin git add .github/CODEOWNERS',
      '@origin git commit -m "Add CODEOWNERS"',
      '@origin git switch -c feature/new-rate',
      put('src/commissions.py', 'RATE = 0.12\n\ndef commission(amount):\n    return amount * RATE', '@origin '),
      '@origin git commit -am "Raise rate to 12 percent"',
      switchMain,
      'git pull',
      '@actor You gh sim team data-team Noa Omer',
      '@actor You gh sim protect main --approvals 1 --checks test --codeowners',
      '@actor Dana gh pr create --head feature/new-rate --title "Raise rate to 12 percent" --body "As agreed with finance."',
      '@actor You gh sim role You write',
    ],
  },
};

export function githubScenarioFor(id: string | null | undefined): GithubScenario | null {
  return (id && SCENARIOS[id]) || null;
}
