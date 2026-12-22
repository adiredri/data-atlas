import { describe, expect, it } from 'vitest';
import { createSession, execute, grade, terminalScenarioFor, TERMINAL_SCENARIOS } from './index';
import type { Session } from './index';

const proj = () => createSession(terminalScenarioFor('term-sandbox')!.setup);
const run = (s: Session, line: string) => execute(s, line);
const out = (s: Session, line: string) => run(s, line).out;

describe('filesystem and navigation', () => {
  it('starts in the project folder with a prompt-ready state', () => {
    const s = proj();
    expect(out(s, 'pwd')).toBe('/home/learner/commissions');
    expect(out(s, 'ls')).toBe('config  data  logs  out  README.md  scripts');
  });

  it('cd, relative and absolute paths, ~ and ..', () => {
    const s = proj();
    run(s, 'cd data');
    expect(out(s, 'pwd')).toBe('/home/learner/commissions/data');
    run(s, 'cd ../logs/old');
    expect(out(s, 'pwd')).toBe('/home/learner/commissions/logs/old');
    run(s, 'cd ~');
    expect(out(s, 'pwd')).toBe('/home/learner');
    run(s, 'cd -');
    expect(out(s, 'pwd')).toBe('/home/learner/commissions/logs/old');
    expect(run(s, 'cd nowhere').out).toBe('bash: cd: nowhere: No such file or directory');
    expect(run(s, 'cd /home/learner/commissions/README.md').out).toContain('Not a directory');
  });

  it('ls -l shows modes, sizes and links; -a shows dotfiles', () => {
    const s = proj();
    const l = out(s, 'ls -l config');
    expect(l).toContain('total 4');
    expect(l).toContain('-rw------- 1 learner learner');
    expect(l).toContain('settings.env');
    run(s, 'touch .hidden');
    expect(out(s, 'ls')).not.toContain('.hidden');
    expect(out(s, 'ls -a')).toContain('.hidden');
    run(s, 'ln -s data/agents.csv latest');
    expect(out(s, 'ls -l latest')).toContain('lrwxrwxrwx');
    expect(out(s, 'ls -l latest')).toContain('latest -> data/agents.csv');
    expect(out(s, 'cat latest').split('\n')[0]).toBe('agent_id,name,tier,region,active');
  });

  it('mkdir, touch, cp, mv, rm with GNU-style errors', () => {
    const s = proj();
    run(s, 'mkdir -p out/a/b');
    run(s, 'touch out/a/b/x.txt');
    run(s, 'cp -r out/a out/c');
    expect(out(s, 'find out -type f')).toBe('out/a/b/x.txt\nout/c/b/x.txt');
    run(s, 'mv out/c out/d');
    expect(out(s, 'ls out')).toBe('a  d');
    expect(run(s, 'rm out/a').out).toBe("rm: cannot remove 'out/a': Is a directory");
    expect(run(s, 'rm -r out/a').ok).toBe(true);
    expect(run(s, 'cat out/a/b/x.txt').out).toContain('No such file or directory');
    expect(run(s, 'mkdir out').out).toBe("mkdir: cannot create directory 'out': File exists");
    expect(run(s, 'cp -r').ok).toBe(false);
    expect(run(s, 'rm -f nothing').ok).toBe(true);
  });

  it('globs and braces', () => {
    const s = proj();
    expect(out(s, 'ls data/*.csv')).toBe('data/agents.csv  data/payments.csv');
    expect(out(s, 'echo logs/*.log')).toBe('logs/pipeline.log');
    expect(out(s, 'echo data/nothing*')).toBe('data/nothing*');
    run(s, 'mkdir -p out/{a,b}/x');
    expect(out(s, 'find out -type d')).toBe('out\nout/a\nout/a/x\nout/b\nout/b/x');
    expect(out(s, 'echo f{1..3}.txt')).toBe('f1.txt f2.txt f3.txt');
    expect(out(s, "echo '*'")).toBe('*');
  });
});

describe('redirects, pipes and control', () => {
  it('writes and appends with > and >>, reads with <', () => {
    const s = proj();
    run(s, 'echo one > out/n.txt');
    run(s, 'echo two >> out/n.txt');
    expect(out(s, 'cat out/n.txt')).toBe('one\ntwo');
    expect(out(s, 'wc -l < out/n.txt')).toBe('2');
    expect(run(s, 'echo x > nodir/f').out).toBe('bash: nodir/f: No such file or directory');
  });

  it('2> and 2>&1 and /dev/null', () => {
    const s = proj();
    expect(run(s, 'ls nope 2> /dev/null').out).toBe('');
    run(s, 'ls nope 2> out/err.txt');
    expect(out(s, 'cat out/err.txt')).toBe("ls: cannot access 'nope': No such file or directory");
    expect(out(s, 'ls nope 2>&1 | wc -l')).toBe('1');
  });

  it('pipelines: grep, sort, uniq -c, head, wc', () => {
    const s = proj();
    expect(out(s, 'grep ERROR logs/pipeline.log | wc -l')).toBe('2');
    expect(out(s, 'cut -d, -f4 data/payments.csv | tail -n +2 | sort | uniq -c | sort -rn | head -1')).toBe('      8 paid');
    expect(out(s, 'sort -t, -k3 -n data/payments.csv | head -2 | tail -1')).toBe('P1009,A002,-120.00,chargeback,2026-12-05');
    expect(out(s, 'grep -c WARN logs/pipeline.log')).toBe('2');
    expect(run(s, 'grep nothing-here logs/pipeline.log').status).toBe(1);
    expect(out(s, 'wc -l data/*.csv')).toBe(' 7 data/agents.csv\n13 data/payments.csv\n20 total');
  });

  it('&&, || and ;, and $?', () => {
    const s = proj();
    expect(out(s, 'grep -q ERROR logs/pipeline.log && echo found')).toBe('found');
    expect(out(s, 'grep -q NOPE logs/pipeline.log || echo missing')).toBe('missing');
    expect(out(s, 'false; echo $?')).toBe('1');
    expect(out(s, 'ls nope; echo $?').split('\n').pop()).toBe('2');
    expect(run(s, 'mkdir out/z && cd out/z').ok).toBe(true);
    expect(out(s, 'pwd')).toBe('/home/learner/commissions/out/z');
  });

  it('variables, quotes and command substitution', () => {
    const s = proj();
    run(s, 'NAME=world');
    expect(out(s, 'echo "hello $NAME" \'$NAME\'')).toBe('hello world $NAME');
    expect(out(s, 'echo ${NAME}s ${MISSING:-fallback}')).toBe('worlds fallback');
    expect(out(s, 'echo rows: $(wc -l < data/agents.csv)')).toBe('rows: 7');
    run(s, 'export MODE=dev');
    expect(out(s, 'env | grep MODE')).toBe('MODE=dev');
    expect(out(s, 'echo ~')).toBe('/home/learner');
  });

  it('for and if', () => {
    const s = proj();
    expect(out(s, 'for f in data/*.csv; do wc -l < $f; done')).toBe('7\n13');
    expect(out(s, 'if [ -f README.md ]; then echo yes; else echo no; fi')).toBe('yes');
    expect(out(s, 'if [ -d nope ]; then echo yes; else echo no; fi')).toBe('no');
  });

  it('xargs and find', () => {
    const s = proj();
    expect(out(s, 'find . -name "*.csv" | xargs wc -l')).toContain('20 total');
    expect(out(s, 'find logs -maxdepth 1 -type f')).toBe('logs/pipeline.log');
    run(s, 'find logs -name "*.log" | xargs rm');
    expect(out(s, 'find logs -type f')).toBe('');
  });
});

describe('permissions and scripts', () => {
  it('chmod numeric and symbolic, stat', () => {
    const s = proj();
    expect(out(s, 'stat -c "%a %A" scripts/run_pipeline.sh')).toBe('644 -rw-r--r--');
    run(s, 'chmod 755 scripts/run_pipeline.sh');
    expect(out(s, 'stat -c %a scripts/run_pipeline.sh')).toBe('755');
    run(s, 'chmod go-rx scripts/run_pipeline.sh');
    expect(out(s, 'stat -c %a scripts/run_pipeline.sh')).toBe('700');
    run(s, 'chmod u-x,g+r scripts/run_pipeline.sh');
    expect(out(s, 'stat -c %a scripts/run_pipeline.sh')).toBe('640');
    run(s, 'chmod -x scripts/check_data.sh');
    expect(out(s, 'stat -c %a scripts/check_data.sh')).toBe('644');
    run(s, 'chmod +x scripts/check_data.sh');
    expect(out(s, 'stat -c %a scripts/check_data.sh')).toBe('755');
    run(s, 'chmod -R 700 out');
    expect(out(s, 'stat -c %a out')).toBe('700');
  });

  it('refuses to read, write and run without the right bits', () => {
    const s = proj();
    run(s, 'chmod 000 data/agents.csv');
    expect(run(s, 'cat data/agents.csv').out).toBe('cat: data/agents.csv: Permission denied');
    run(s, 'chmod 444 data/payments.csv');
    expect(run(s, 'echo x >> data/payments.csv').out).toBe('bash: data/payments.csv: Permission denied');
    expect(run(s, './scripts/run_pipeline.sh').out).toBe('bash: ./scripts/run_pipeline.sh: Permission denied');
    expect(run(s, './scripts/run_pipeline.sh').status).toBe(126);
    expect(run(s, 'bash scripts/run_pipeline.sh').out).toContain('run finished');
  });

  it('runs scripts with arguments and exit codes', () => {
    const s = proj();
    expect(out(s, './scripts/check_data.sh data/agents.csv')).toBe('rows: 7');
    const r = run(s, './scripts/check_data.sh data/none.csv');
    expect(r.out).toBe('missing: data/none.csv');
    expect(r.status).toBe(1);
    expect(out(s, './scripts/check_data.sh data/agents.csv | tr a-z A-Z')).toBe('ROWS: 7');
  });

  it('unsupported tools say so honestly', () => {
    const s = proj();
    expect(run(s, 'jq .').out).toContain('not part of the mini-terminal');
    expect(run(s, 'foo').out).toBe('bash: foo: command not found');
    expect(run(s, 'foo').status).toBe(127);
  });
});

describe('text tools', () => {
  it('awk and sed one-liners', () => {
    const s = proj();
    expect(out(s, "awk -F, 'NR==2{print $1, $3}' data/payments.csv")).toBe('P1001 1250.00');
    expect(out(s, "awk -F, '$4==\"held\"{print $1}' data/payments.csv")).toBe('P1005\nP1011');
    expect(out(s, "awk -F, 'NR>1{s+=$3} END{print s}' data/payments.csv")).toBe('10360.8');
    expect(out(s, "awk -F, 'NR>1 && $3>2000{print $2}' data/payments.csv")).toBe('A004\nA004');
    expect(out(s, "sed 's/true/yes/' data/agents.csv | head -2")).toBe('agent_id,name,tier,region,active\nA001,Dana Levi,Gold,North,yes');
    expect(out(s, "sed -n '2,3p' data/agents.csv")).toBe('A001,Dana Levi,Gold,North,true\nA002,Yossi Cohen,Silver,Center,true');
    expect(out(s, "sed '1d' data/agents.csv | wc -l")).toBe('6');
    run(s, "sed -i 's/Bronze/Basic/' data/agents.csv");
    expect(out(s, 'grep -c Basic data/agents.csv')).toBe('2');
    expect(out(s, 'echo a,b,c | tr , "\\n"')).toBe('a\nb\nc');
  });

  it('grep options', () => {
    const s = proj();
    expect(out(s, 'grep -n ERROR logs/pipeline.log').split('\n')[0]).toBe('5:2026-12-21 20:00:30 ERROR gold agent_commission_summary timeout after 30s');
    expect(out(s, 'grep -i error logs/pipeline.log | wc -l')).toBe('2');
    expect(out(s, 'grep -v INFO logs/pipeline.log | wc -l')).toBe('4');
    expect(out(s, 'grep -rl ERROR logs')).toBe('logs/pipeline.log');
    expect(out(s, 'grep -E "WARN|ERROR" logs/pipeline.log | wc -l')).toBe('4');
    expect(out(s, 'grep "WARN\\|ERROR" logs/pipeline.log | wc -l')).toBe('4');
    expect(out(s, 'grep -o "rows=[0-9]*" logs/pipeline.log | head -1')).toBe('rows=52000');
    expect(out(s, 'grep -c . data/agents.csv data/payments.csv')).toBe('data/agents.csv:7\ndata/payments.csv:13');
  });
});

describe('simulated network tools', () => {
  it('ipcalc, dig and curl answer from a fixed world', () => {
    const s = proj();
    expect(out(s, 'ipcalc 10.0.1.0/24')).toContain('Hosts/Net: 254');
    expect(out(s, 'ipcalc 10.0.0.0/16')).toContain('Broadcast: 10.0.255.255');
    expect(out(s, 'dig +short api.commissions.local')).toBe('10.0.1.15');
    expect(out(s, 'curl -s http://api.commissions.local/health')).toBe('{"status":"ok"}');
    expect(out(s, 'curl -i http://api.commissions.local/agents/A999')).toContain('HTTP/1.1 404 Not Found');
    expect(run(s, 'curl -f http://api.commissions.local/agents/A999').status).toBe(22);
    expect(out(s, 'curl -s -o /dev/null -w "%{http_code}" http://api.commissions.local/payments')).toBe('401');
    expect(out(s, 'curl -s -w "%{http_code}" -H "Authorization: Bearer demo" -o out/p.json http://api.commissions.local/payments')).toBe('200');
    expect(out(s, 'curl -sL http://api.commissions.local/old-agents | head -c 20')).toBe('[{"agent_id":"A001",');
    expect(run(s, 'curl http://example.org').status).toBe(6);
  });

  it('ssh refuses a key that is too open', () => {
    const s = proj();
    run(s, 'ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519');
    expect(out(s, 'stat -c %a ~/.ssh/id_ed25519')).toBe('600');
    run(s, 'chmod 644 ~/.ssh/id_ed25519');
    const r = run(s, 'ssh -i ~/.ssh/id_ed25519 deploy@build.commissions.local');
    expect(r.out).toContain('UNPROTECTED PRIVATE KEY FILE');
    expect(r.status).toBe(255);
    run(s, 'chmod 600 ~/.ssh/id_ed25519');
    expect(out(s, 'ssh -i ~/.ssh/id_ed25519 deploy@build.commissions.local')).toContain('Welcome to build.commissions.local');
  });
});

describe('grading', () => {
  it('judges the final filesystem and output, not the commands', () => {
    const s = proj();
    const checks = [
      { type: 'file', path: 'out/errors.log', contains: 'timeout' },
      { type: 'mode', path: 'scripts/run_pipeline.sh', mode: '755' },
      { type: 'output', equals: '2' },
      { type: 'used', commands: ['grep'] },
      { type: 'cwd', path: '~/commissions' },
    ];
    expect(grade(s, checks).passed).toBe(false);
    run(s, 'grep ERROR logs/pipeline.log > out/errors.log');
    run(s, 'chmod 755 scripts/run_pipeline.sh');
    run(s, 'grep -c ERROR logs/pipeline.log');
    const v = grade(s, checks);
    expect(v.items.filter((i) => !i.ok)).toEqual([]);
    expect(v.passed).toBe(true);
  });

  it('every scenario builds and its quick commands run without throwing', () => {
    for (const sc of TERMINAL_SCENARIOS) {
      const s = createSession(sc.setup);
      expect(s.nodes[s.cwd]?.t, sc.id).toBe('d');
      for (const q of sc.quick) expect(() => run(s, q), `${sc.id}: ${q}`).not.toThrow();
    }
  });

  it('a runaway loop is stopped', () => {
    const s = proj();
    const r = run(s, 'for i in {1..3000}; do for j in 1 2 3; do echo $i; done; done');
    expect(r.out).toContain('too many steps');
  });
});

describe('awk arrays, printf and if', () => {
  const data = () => createSession(terminalScenarioFor('term-text')!.setup);
  it('counts and sums by key with arrays', () => {
    const s = data();
    expect(out(s, "awk -F, 'NR>1 {n[$4]++} END {for (k in n) print k, n[k]}' payments.csv | sort")).toBe('chargeback 2\nheld 2\npaid 8');
    expect(out(s, "awk -F, 'NR>1 {s[$2]+=$3} END {for (a in s) print a, s[a]}' payments.csv | sort | head -1")).toBe('A001 1740');
  });
  it('printf, if/else and length', () => {
    const s = data();
    expect(out(s, `awk 'BEGIN {printf "%d items, %.1f%%\\n", 3, 12.34}'`)).toBe('3 items, 12.3%');
    expect(out(s, `awk -F, 'NR>1 { if ($4=="held") print $1; else n++ } END {print n}' payments.csv`)).toBe('P1005\nP1011\n10');
    expect(out(s, `awk -F, 'NR==2 {print length($2), toupper($3)}' agents.csv`)).toBe('9 GOLD');
  });
});

describe('same results as a real bash', () => {
  const run = (cmds: string[]) => {
    const s = createSession({ cwd: 'w', files: { 'w/a.csv': 'id,tier\nA1,Gold\nA2,Silver\n' } });
    return cmds.map((c) => execute(s, c).out);
  };
  it('applies redirections from left to right', () => {
    expect(run(['ls nope a.csv > f 2>&1', 'grep -c "" f', 'ls nope a.csv 2>&1 > g', 'cat g'])).toEqual(['', '2', "ls: cannot access 'nope': No such file or directory", 'a.csv']);
    expect(run(['ls nope > /dev/null 2>&1', 'ls nope 2>&1 | grep -c cannot'])).toEqual(['', '1']);
  });
  it('gives a child process only the exported variables', () => {
    expect(run(['M=1', "bash -c 'echo [$M]'", 'export M', "bash -c 'echo [$M]'", "N=2 bash -c 'echo [$N]'", 'echo "[$N]"'])).toEqual(['', '[]', '', '[1]', '[2]', '[]']);
  });
  it('keeps the cd and the variables of a script in the script, and those of source in the shell', () => {
    expect(run(["printf 'B=9\\ncd /\\n' > s.sh", 'bash s.sh', 'echo "[$B]"', 'pwd', '. ./s.sh', 'echo $B', 'pwd'])).toEqual(['', '', '[]', '/home/learner/w', '', '9', '/']);
  });
  it('does not split an assignment and computes $(( ))', () => {
    expect(run(['A="x y"', 'B=$A', 'echo "$B"', 'N=4', 'echo $(( (N+2)*3 - 7/2 ))'])).toEqual(['', '', 'x y', '', '15']);
  });
  it('runs awk patterns without an action, sed -i.bak and an escaped &', () => {
    expect(run(["awk 'NR==2' a.csv", "sed -i.bak 's/Gold/\\&/' a.csv", 'cat a.csv.bak', 'tail -n +2 a.csv'])).toEqual(['A1,Gold', '', 'id,tier\nA1,Gold\nA2,Silver', 'A1,&\nA2,Silver']);
  });
  it('applies the umask to chmod without a letter', () => {
    expect(run(['chmod 600 a.csv', 'chmod +w a.csv', 'stat -c %a a.csv', 'chmod +x a.csv', 'stat -c %a a.csv'])).toEqual(['', '', '600', '', '711']);
  });
  it('says so when an option is not available, instead of ignoring it', () => {
    expect(run(['echo a b | xargs -n1', 'sort -t, -k2 -k1 a.csv', "sed 's/A/B/2' a.csv", 'set -e']).every((t) => /available in this|not simulated/.test(t))).toBe(true);
  });
});
