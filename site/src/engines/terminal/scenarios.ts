import type { TerminalSetup } from './types';

/**
 * Starting points for the lesson widgets (`widget: term-<name>` in a lesson's front matter). They all share one
 * project folder, the one the commissions platform lives in, so a learner meets the same files in every lesson.
 */

const AGENTS = `agent_id,name,tier,region,active
A001,Dana Levi,Gold,North,true
A002,Yossi Cohen,Silver,Center,true
A003,Rina Mizrahi,Bronze,South,false
A004,Omer Katz,Platinum,Center,true
A005,Noa Peretz,Silver,North,true
A006,Eli Barak,Bronze,Center,true
`;

const PAYMENTS = `payment_id,agent_id,amount,status,paid_on
P1001,A001,1250.00,paid,2026-12-01
P1002,A002,840.50,paid,2026-12-01
P1003,A004,3100.00,paid,2026-12-02
P1004,A001,-500.00,chargeback,2026-12-03
P1005,A003,95.00,held,2026-12-03
P1006,A005,610.25,paid,2026-12-04
P1007,A006,230.00,paid,2026-12-04
P1008,A004,1780.00,paid,2026-12-05
P1009,A002,-120.00,chargeback,2026-12-05
P1010,A001,990.00,paid,2026-12-06
P1011,A005,75.00,held,2026-12-06
P1012,A004,2010.00,paid,2026-12-07
`;

const PIPELINE_LOG = `2026-12-21 20:00:01 INFO  start run=commissions_pipeline
2026-12-21 20:00:04 INFO  bronze payments rows=52000
2026-12-21 20:00:09 WARN  silver payments quarantined=14
2026-12-21 20:00:12 INFO  silver agents rows=1180
2026-12-21 20:00:30 ERROR gold agent_commission_summary timeout after 30s
2026-12-21 20:00:31 INFO  retry 1 of 3
2026-12-21 20:01:05 INFO  gold agent_commission_summary rows=1180
2026-12-21 20:01:09 WARN  reconciliation break agent=A003 diff=95.00
2026-12-21 20:01:12 ERROR notify slack failed status=503
2026-12-21 20:01:13 INFO  done status=ok duration=72s
`;

const OLD_LOG = `2026-12-19 20:00:02 INFO  start run=commissions_pipeline
2026-12-19 20:00:41 WARN  silver payments quarantined=3
2026-12-19 20:01:20 INFO  done status=ok duration=78s
`;

const CHECK_SH = `#!/bin/bash
# usage: check_data.sh FILE
if [ -f "$1" ]; then
  echo "rows: $(wc -l < "$1")"
else
  echo "missing: $1"
  exit 1
fi
`;

const RUN_SH = `#!/bin/bash
# the daily run, in miniature
echo "start $(date_placeholder)"
grep -c ERROR logs/pipeline.log
`;

const SETTINGS = `DB_HOST=db.commissions.local
DB_PORT=5432
API_TOKEN=demo-token-not-real
`;

/** The project folder every widget starts from (paths relative to the learner's home). */
export const PROJECT: TerminalSetup = {
  cwd: 'commissions',
  files: {
    'commissions/README.md': '# Commissions\nDaily pipeline: sources at 19:30, run at 20:00.\n',
    'commissions/data/agents.csv': AGENTS,
    'commissions/data/payments.csv': PAYMENTS,
    'commissions/logs/pipeline.log': PIPELINE_LOG,
    'commissions/logs/old/2026-12-19.log': OLD_LOG,
    'commissions/scripts/run_pipeline.sh': RUN_SH.replace('echo "start $(date_placeholder)"', 'echo "starting the daily run"'),
    'commissions/scripts/check_data.sh': { content: CHECK_SH, mode: '755' },
    'commissions/config/settings.env': { content: SETTINGS, mode: '600' },
  },
  dirs: ['commissions/out'],
};

export interface TerminalScenario {
  id: string;
  title_he: string;
  hint_he: string;
  setup: TerminalSetup;
  /** commands offered as chips under the terminal */
  quick: string[];
}

const at = (cwd: string): TerminalSetup => ({ ...PROJECT, cwd });

export const TERMINAL_SCENARIOS: TerminalScenario[] = [
  { id: 'term-sandbox', title_he: 'תיקיית הפרויקט', hint_he: 'מסוף חופשי על תיקיית הפרויקט (מערכת קבצים וירטואלית). נסו ls, cd, cat ו-pwd.', setup: at('commissions'), quick: ['ls -l', 'pwd', 'cat README.md', 'ls data', 'help'] },
  { id: 'term-files', title_he: 'ניווט והרשאות', hint_he: 'מסוף על תיקיית הפרויקט. שימו לב להרשאות ב-ls -l: לקובץ ההגדרות יש 600.', setup: at('commissions'), quick: ['ls -la', 'cd data', 'cd ..', 'ls -l config', 'stat -c "%a %n" config/settings.env'] },
  { id: 'term-processes', title_he: 'משתנים וקודי יציאה', hint_he: 'מסוף לתרגול משתנים ו-$?. בסימולטור אין תהליכים אמיתיים, אבל יש קוד יציאה לכל פקודה.', setup: at('commissions'), quick: ['echo $HOME', 'ls missing; echo $?', 'grep -q ERROR logs/pipeline.log && echo found', 'export MODE=dev', 'env'] },
  { id: 'term-pipes', title_he: 'צינורות ופילטרים', hint_he: 'מסוף על יומן ההרצה ועל קובצי הנתונים. חברו פקודות עם |.', setup: at('commissions'), quick: ['grep ERROR logs/pipeline.log', 'grep -c INFO logs/pipeline.log', 'cut -d, -f4 data/payments.csv | sort | uniq -c', 'sort -t, -k3 -n data/payments.csv | tail -3', 'wc -l data/*.csv'] },
  { id: 'term-text', title_he: 'עיבוד טקסט', hint_he: 'מסוף על קובצי ה-CSV. יש awk ו-sed בתת-קבוצה קטנה. ל-jq אין תמיכה בסימולטור.', setup: at('commissions/data'), quick: ["awk -F, '{print $1, $3}' payments.csv", "awk -F, '$4==\"held\"{print $1}' payments.csv", "sed 's/true/yes/' agents.csv", "awk -F, 'NR>1{s+=$3} END{print s}' payments.csv"] },
  { id: 'term-scripts', title_he: 'סקריפטים', hint_he: 'מסוף על תיקיית הסקריפטים. הריצו ./check_data.sh ו-bash run_pipeline.sh, ושימו לב מה קורה כשאין הרשאת הרצה.', setup: at('commissions/scripts'), quick: ['ls -l', './check_data.sh ../data/agents.csv', './run_pipeline.sh', 'bash run_pipeline.sh', 'cat check_data.sh'] },
  { id: 'term-scheduling', title_he: 'שירותים ותזמון', hint_he: 'אין כאן cron ו-systemd אמיתיים. אפשר לכתוב קובץ crontab ו-unit כטקסט ולבדוק אותם עם cat ו-grep.', setup: at('commissions'), quick: ['mkdir -p ops', "echo '30 19 * * * /home/learner/commissions/scripts/run_pipeline.sh' > ops/crontab.txt", 'cat ops/crontab.txt', 'cut -d" " -f1,2 ops/crontab.txt'] },
  { id: 'term-ssh', title_he: 'מפתחות ו-SSH', hint_he: 'ssh-keygen כאן יוצר קבצים מדומים. אפשר לבדוק מה קורה כשהרשאות המפתח הפרטי רחבות מדי.', setup: at('commissions'), quick: ['ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519', 'ls -l ~/.ssh', 'chmod 600 ~/.ssh/id_ed25519', 'ssh -i ~/.ssh/id_ed25519 deploy@build.commissions.local'] },
  { id: 'term-http', title_he: 'HTTP עם curl', hint_he: 'ה-curl כאן מדבר עם API מדומה בשם api.commissions.local. נסו -i, -I, -H ו-/agents.', setup: at('commissions'), quick: ['curl -i http://api.commissions.local/health', 'curl -s http://api.commissions.local/agents', 'curl -I http://api.commissions.local/agents/A999', 'curl -s -H "Authorization: Bearer demo" http://api.commissions.local/payments'] },
  { id: 'term-net', title_he: 'רשתות: כתובות ו-DNS', hint_he: 'ipcalc ו-dig כאן מדומים. חשבו רשתות משנה, ובדקו מה dig מחזיר לשמות של הפרויקט.', setup: at('commissions'), quick: ['ipcalc 10.0.1.0/24', 'ipcalc 10.0.0.0/16', 'dig +short api.commissions.local', 'dig +short db.commissions.local'] },
  { id: 'term-windows', title_he: 'מסוף כמו ב-WSL', hint_he: 'ב-WSL נתיבי Windows מופיעים תחת /mnt/c. כאן יש תיקייה כזו בקטן, כדי לראות את ההבדל בין נתיב Windows לנתיב Linux.', setup: { ...at('commissions'), dirs: ['/mnt/c/Users/learner/Documents', 'commissions/out'], files: { ...PROJECT.files, '/mnt/c/Users/learner/Documents/notes.txt': 'WSL sees Windows files under /mnt/c\n' } }, quick: ['ls /mnt/c/Users/learner/Documents', 'cat /mnt/c/Users/learner/Documents/notes.txt', 'pwd', 'cp /mnt/c/Users/learner/Documents/notes.txt out/'] },
];

export function terminalScenarioFor(id: string): TerminalScenario | null {
  return TERMINAL_SCENARIOS.find((s) => s.id === id) ?? null;
}
