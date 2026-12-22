import { abs, lookup, mkdirs, putFile, parentOf } from './fs';
import type { Command } from './commands';
import { opts } from './opts';

/**
 * Simulated network tools. There is no network in the browser sandbox, so these answer from a tiny fixed world:
 * one API (`api.commissions.local`), a few hosts, and key files with fake content. They exist so a lesson can
 * show real flags and real outputs; they never open a connection.
 */

const HOSTS: Record<string, string> = {
  'api.commissions.local': '10.0.1.15',
  'db.commissions.local': '10.0.2.20',
  'build.commissions.local': '10.0.3.5',
  localhost: '127.0.0.1',
};

// ipcalc -------------------------------------------------------------------------------------------------------------

const ip4 = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
const toInt = (a: string) => a.split('.').reduce((acc, p) => acc * 256 + Number(p), 0);

export const ipcalc: Command = (c) => {
  const arg = opts(c.args).pos[0];
  const m = arg && /^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/.exec(arg);
  if (!m || m[1]!.split('.').some((p) => Number(p) > 255) || Number(m[2]) > 32) {
    c.err('ipcalc: usage: ipcalc ADDRESS/PREFIX, for example ipcalc 10.0.1.0/24\n');
    return 1;
  }
  const prefix = Number(m[2]);
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const addr = toInt(m[1] as string) >>> 0;
  const net = (addr & mask) >>> 0;
  const bcast = (net | (~mask >>> 0)) >>> 0;
  const hosts = prefix >= 31 ? 2 ** (32 - prefix) : 2 ** (32 - prefix) - 2;
  c.out(
    [
      `Address:   ${m[1]}`,
      `Netmask:   ${ip4(mask)} = ${prefix}`,
      `Network:   ${ip4(net)}/${prefix}`,
      `Broadcast: ${ip4(bcast)}`,
      `HostMin:   ${ip4(prefix >= 31 ? net : net + 1)}`,
      `HostMax:   ${ip4(prefix >= 31 ? bcast : bcast - 1)}`,
      `Hosts/Net: ${hosts}`,
    ].join('\n') + '\n',
  );
  return 0;
};

// dig ----------------------------------------------------------------------------------------------------------------

export const dig: Command = (c) => {
  const { flags, pos } = opts(c.args.map((a) => (a === '+short' ? '--short' : a)));
  const name = (pos.find((p) => !/^(A|AAAA|MX|TXT|CNAME)$/.test(p)) ?? '').replace(/\.$/, '');
  if (!name) return c.err('dig: usage: dig [+short] NAME [TYPE]\n'), 1;
  const answer = HOSTS[name];
  if (flags.has('--short')) {
    if (answer) c.out(`${answer}\n`);
    return 0;
  }
  c.out(
    [
      `; <<>> simulated dig <<>> ${name}`,
      `;; ->>HEADER<<- opcode: QUERY, status: ${answer ? 'NOERROR' : 'NXDOMAIN'}, id: 4242`,
      `;; QUESTION SECTION:`,
      `;${name}.\t\tIN\tA`,
      ...(answer ? ['', ';; ANSWER SECTION:', `${name}.\t300\tIN\tA\t${answer}`] : []),
      '',
      `;; SERVER: 10.0.0.2#53 (simulated)`,
    ].join('\n') + '\n',
  );
  return 0;
};

// curl ---------------------------------------------------------------------------------------------------------------

interface Res {
  status: number;
  reason: string;
  headers: string[];
  body: string;
}

const REASON: Record<number, string> = { 200: 'OK', 201: 'Created', 301: 'Moved Permanently', 401: 'Unauthorized', 404: 'Not Found', 405: 'Method Not Allowed', 503: 'Service Unavailable' };

function respond(method: string, path: string, headers: Record<string, string>): Res {
  const json = (status: number, body: unknown, extra: string[] = []): Res => {
    const text = `${JSON.stringify(body)}\n`;
    return { status, reason: REASON[status] ?? '', headers: ['content-type: application/json', `content-length: ${text.length}`, ...extra], body: text };
  };
  const route = path.split('?')[0] as string;
  if (route === '/health') return json(200, { status: 'ok' });
  if (route === '/agents') {
    if (method === 'POST') return json(201, { agent_id: 'A007' }, ['location: /agents/A007']);
    if (method !== 'GET' && method !== 'HEAD') return json(405, { error: 'method not allowed' }, ['allow: GET, POST']);
    return json(200, [{ agent_id: 'A001', tier: 'Gold' }, { agent_id: 'A002', tier: 'Silver' }, { agent_id: 'A004', tier: 'Platinum' }]);
  }
  const one = /^\/agents\/(A\d{3})$/.exec(route);
  if (one) return ['A001', 'A002', 'A003', 'A004', 'A005', 'A006'].includes(one[1] as string) ? json(200, { agent_id: one[1], tier: 'Gold' }) : json(404, { error: 'agent not found' });
  if (route === '/payments') {
    const auth = Object.entries(headers).find(([k]) => k.toLowerCase() === 'authorization')?.[1];
    return auth === 'Bearer demo' ? json(200, [{ payment_id: 'P1001', amount: 1250.0 }, { payment_id: 'P1002', amount: 840.5 }]) : json(401, { error: 'missing or invalid token' }, ['www-authenticate: Bearer']);
  }
  if (route === '/old-agents') return { status: 301, reason: 'Moved Permanently', headers: ['location: /agents', 'content-length: 0'], body: '' };
  if (route === '/slow') return json(503, { error: 'try again later' }, ['retry-after: 30']);
  return json(404, { error: 'not found' });
}

export const curl: Command = (c) => {
  const { flags, vals, pos } = opts(c.args, ['-X', '-H', '-d', '-o', '-w', '--data', '--header', '--request', '--output', '--write-out']);
  const url = pos[0];
  if (!url) return c.err("curl: try 'curl --help' for more information\n"), 2;
  const m = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url);
  const host = m?.[2] ?? '';
  if (!m || !HOSTS[host]) return c.err(`curl: (6) Could not resolve host: ${host || url}\n`), 6;
  const method = (vals['-X'] ?? vals['--request'] ?? (flags.has('-I') ? 'HEAD' : vals['-d'] || vals['--data'] ? 'POST' : 'GET')).toUpperCase();
  const reqHeaders: Record<string, string> = {};
  for (const h of c.args.flatMap((a, i, all) => (a === '-H' || a === '--header' ? [all[i + 1] as string] : []))) {
    const k = h.indexOf(':');
    if (k > 0) reqHeaders[h.slice(0, k).trim()] = h.slice(k + 1).trim();
  }
  let path = m[4] ?? '/';
  let res = respond(method, path, reqHeaders);
  const verbose: string[] = [];
  if (flags.has('-v')) verbose.push(`> ${method} ${path} HTTP/1.1`, `> Host: ${host}`, ...Object.entries(reqHeaders).map(([k, v]) => `> ${k}: ${v}`), '>');
  let shownHeaders = '';
  for (let hop = 0; res.status === 301 && flags.has('-L') && hop < 5; hop++) {
    shownHeaders += `HTTP/1.1 ${res.status} ${res.reason}\n${res.headers.join('\n')}\n\n`;
    path = (res.headers.find((h) => h.startsWith('location:')) ?? '').slice(9).trim();
    res = respond(method, path, reqHeaders);
  }
  if (flags.has('-v')) for (const l of [...verbose, `< HTTP/1.1 ${res.status} ${res.reason}`, ...res.headers.map((h) => `< ${h}`), '<']) c.err(`${l}\n`);
  const fail = flags.has('-f') && res.status >= 400;
  if (fail) return c.err(`curl: (22) The requested URL returned error: ${res.status}\n`), 22;
  const head = `HTTP/1.1 ${res.status} ${res.reason}\n${res.headers.join('\n')}\n\n`;
  let text = '';
  if (flags.has('-I')) text = shownHeaders + head.replace(/\n\n$/, '\n\n');
  else {
    if (flags.has('-i')) text += shownHeaders + head;
    text += res.body;
  }
  const outFile = vals['-o'] ?? vals['--output'];
  if (outFile === '/dev/null') text = flags.has('-i') ? shownHeaders + head : '';
  else if (outFile) {
    const p = abs(c.s, outFile);
    const parent = lookup(c.s, parentOf(p));
    if (!parent || parent.t !== 'd') return c.err(`curl: (23) Failed writing body: ${outFile}: No such file or directory\n`), 23;
    putFile(c.s, p, res.body);
    text = flags.has('-i') ? shownHeaders + head : '';
  }
  const fmt = vals['-w'] ?? vals['--write-out'];
  if (fmt) text += fmt.replace(/%\{http_code\}/g, String(res.status)).replace(/\\n/g, '\n');
  c.out(text);
  return 0;
};

// ssh-keygen and ssh -------------------------------------------------------------------------------------------------

export const sshKeygen: Command = (c) => {
  const { vals } = opts(c.args, ['-t', '-f', '-N', '-C', '-b']);
  const type = vals['-t'] ?? 'ed25519';
  const file = abs(c.s, vals['-f'] ?? `~/.ssh/id_${type}`);
  if (lookup(c.s, file)) return c.err(`${file} already exists.\nOverwrite (y/n)? (not asked in this simulator: nothing was changed)\n`), 1;
  mkdirs(c.s, parentOf(file));
  const dir = c.s.nodes[parentOf(file)];
  if (dir && dir.t === 'd' && parentOf(file).endsWith('/.ssh') && dir.m === 0o755) dir.m = 0o700;
  const comment = vals['-C'] ?? `${c.s.user}@commissions`;
  putFile(c.s, file, `-----BEGIN OPENSSH PRIVATE KEY-----\nSIMULATED-KEY-NOT-REAL-${type}\n-----END OPENSSH PRIVATE KEY-----\n`, 0o600);
  putFile(c.s, `${file}.pub`, `ssh-${type} AAAASIMULATEDPUBLICKEY ${comment}\n`, 0o644);
  c.out(`Generating public/private ${type} key pair.\nYour identification has been saved in ${file}\nYour public key has been saved in ${file}.pub\nThe key fingerprint is:\nSHA256:SIMULATED ${comment}\n`);
  return 0;
};

export const ssh: Command = (c) => {
  const { vals, pos } = opts(c.args, ['-i', '-p', '-L', '-o']);
  const target = pos[0];
  if (!target) return c.err('usage: ssh [-i identity_file] [user@]hostname\n'), 255;
  const host = target.includes('@') ? target.slice(target.indexOf('@') + 1) : target;
  if (!HOSTS[host]) return c.err(`ssh: Could not resolve hostname ${host}: Name or service not known\n`), 255;
  const key = vals['-i'];
  if (!key) return c.err(`${target}: Permission denied (publickey).\n`), 255;
  const n = lookup(c.s, abs(c.s, key));
  if (!n || n.t !== 'f') return c.err(`Warning: Identity file ${key} not accessible: No such file or directory.\n${target}: Permission denied (publickey).\n`), 255;
  if (n.m & 0o077) {
    c.err(
      `@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions ${(n.m & 0o777).toString(8).padStart(4, '0')} for '${key}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\n${target}: Permission denied (publickey).\n`,
    );
    return 255;
  }
  c.out(`Welcome to ${host} (simulated: no connection was opened)\n`);
  return 0;
};
