/**
 * Starting states for the lesson widget (`widget: git-sandbox...` in a lesson's front matter).
 * Each scenario is a setup script in the same language the learner types, plus `@origin` / `@clone` directives
 * that act as a teammate and as `git clone`.
 */

export interface Scenario {
  id: string;
  title_he: string;
  hint_he: string;
  setup: string[];
}

const IDENT = ['git config user.name "You"', 'git config user.email "you@example.com"'];

const HISTORY = [
  'git init',
  ...IDENT,
  'echo "# Commissions pipeline" > README.md',
  'git add README.md',
  'git commit -m "Add README"',
  'echo "agent_id,amount" > payments.csv',
  'git add payments.csv',
  'git commit -m "Add payments file"',
  'echo "SELECT * FROM payments;" > report.sql',
  'git add report.sql',
  'git commit -m "Add first report"',
  'echo "agent_id,amount,currency" > payments.csv',
  'git commit -am "Add currency column"',
  'echo "SELECT agent_id, SUM(amount) FROM payments GROUP BY agent_id;" > report.sql',
  'git commit -am "Aggregate by agent"',
];

export const SCENARIOS: Record<string, Scenario> = {
  'git-sandbox': {
    id: 'git-sandbox',
    title_he: 'תיקייה ריקה',
    hint_he: 'אין כאן עדיין ריפו. התחילו עם git init.',
    setup: [],
  },
  'git-sandbox-history': {
    id: 'git-sandbox-history',
    title_he: 'ריפו עם היסטוריה',
    hint_he: 'ריפו עם 5 קומיטים על main. נסו log, diff, show ו-restore.',
    setup: HISTORY,
  },
  'git-sandbox-branches': {
    id: 'git-sandbox-branches',
    title_he: 'שני ענפים שהתפצלו',
    hint_he: 'main ו-feature התפצלו. נסו merge, rebase ו-log --graph --all.',
    setup: [
      'git init',
      ...IDENT,
      'echo "base" > app.py',
      'git add app.py',
      'git commit -m "Start app"',
      'git switch -c feature',
      'echo "feature work" > feature.py',
      'git add feature.py',
      'git commit -m "Add feature"',
      'echo "more feature" >> feature.py',
      'git commit -am "Extend feature"',
      'git switch main',
      'echo "main work" > docs.md',
      'git add docs.md',
      'git commit -m "Add docs"',
    ],
  },
  'git-sandbox-conflict': {
    id: 'git-sandbox-conflict',
    title_he: 'קונפליקט מוכן',
    hint_he: 'שני ענפים שינו את אותה שורה. הריצו git merge feature ופתרו את הקונפליקט.',
    setup: [
      'git init',
      ...IDENT,
      'echo "rate = 0.10" > config.py',
      'git add config.py',
      'git commit -m "Add config"',
      'git switch -c feature',
      'echo "rate = 0.15" > config.py',
      'git commit -am "Raise rate to 0.15"',
      'git switch main',
      'echo "rate = 0.12" > config.py',
      'git commit -am "Raise rate to 0.12"',
    ],
  },
  'git-sandbox-remote': {
    id: 'git-sandbox-remote',
    title_he: 'עבודה מול שרת',
    hint_he: 'origin הוא השרת. עמית כבר דחף קומיט חדש. נסו fetch, pull ו-push.',
    setup: [
      '@origin git config user.name "Dana"',
      '@origin git config user.email "dana@example.com"',
      '@origin echo "v1" > app.py',
      '@origin git add app.py',
      '@origin git commit -m "Initial commit"',
      '@clone origin',
      ...IDENT,
      '@origin echo "v2" >> app.py',
      '@origin git commit -am "Dana: update app"',
    ],
  },
  'git-sandbox-recover': {
    id: 'git-sandbox-recover',
    title_he: 'הצלה אחרי טעות',
    hint_he: 'ריפו עם היסטוריה. נסו reset --hard ואז reflog כדי להחזיר את מה שאבד.',
    setup: HISTORY,
  },
};

export function scenarioFor(id: string | null | undefined): Scenario | null {
  return (id && SCENARIOS[id]) || null;
}
