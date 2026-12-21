import { describe, expect, it } from 'vitest';
import { analyze, applySolution, createSession, grade, parseYaml, parseYamlDocs, planSubnets, SCENARIOS, setFile, usableHosts, YamlError } from './index';
import type { CloudSetup } from './index';
import { glob } from './types';
import { conditionHolds } from './iam';
import { parseCidr } from './cidr';
import { parseQuantity } from './k8s';

const j = (o: unknown) => JSON.stringify(o);
const rules = (a: ReturnType<typeof analyze>) => a.findings.map((f) => f.rule);

describe('yaml subset', () => {
  it('reads maps, lists, scalars and flow collections', () => {
    const v = parseYaml(`a: 1\nb: "x: y"\nc: [1, two, 'three']\nd: {k: v, n: 2}\ne:\n  - name: one\n    port: 80\n  - name: two\nf:\n- x\n- y\ng: true\nh: ~\non: push\nimage: nginx:1.2 # comment\n`);
    expect(v).toEqual({ a: 1, b: 'x: y', c: [1, 'two', 'three'], d: { k: 'v', n: 2 }, e: [{ name: 'one', port: 80 }, { name: 'two' }], f: ['x', 'y'], g: true, h: null, on: 'push', image: 'nginx:1.2' });
  });
  it('reads block scalars and nested lists', () => {
    const v = parseYaml(`run: |\n  echo a\n  echo b\nfolded: >\n  one\n  two\nsteps:\n  - uses: x@v1\n    with:\n      k: v\n  - run: echo hi\n`) as Record<string, unknown>;
    expect(v.run).toBe('echo a\necho b\n');
    expect(v.folded).toBe('one two\n');
    expect(v.steps).toEqual([{ uses: 'x@v1', with: { k: 'v' } }, { run: 'echo hi' }]);
  });
  it('splits documents and reports errors with a line', () => {
    expect(parseYamlDocs('a: 1\n---\nb: 2\n---\n').map((d) => d.value)).toEqual([{ a: 1 }, { b: 2 }]);
    expect(() => parseYaml('a: 1\na: 2\n')).toThrow(/פעמיים/);
    expect(() => parseYaml('a:\n\t- b\n')).toThrow(YamlError);
    expect(() => parseYaml('a: &x 1\n')).toThrow(/עוגנים/);
    expect(() => parseYaml('a: [1, 2\n')).toThrow(/לא נסגר/);
  });
});

describe('glob', () => {
  it('matches * and ?', () => {
    expect(glob('s3:Get*', 's3:GetObject')).toBe(true);
    expect(glob('arn:aws:s3:::b/*', 'arn:aws:s3:::b/x/y')).toBe(true);
    expect(glob('a?c', 'abc')).toBe(true);
    expect(glob('a?c', 'ac')).toBe(false);
    expect(glob('s3:get*', 'S3:GetObject', true)).toBe(true);
  });
});

const iam = (policy: unknown, extra: Partial<CloudSetup> = {}, requests: CloudSetup['requests'] = []) =>
  createSession('iam', { files: [{ name: 'policy.json', content: j(policy) }], requests, ...extra });

describe('iam', () => {
  const read = { id: 'r', label_he: 'x', action: 's3:GetObject', resource: 'arn:aws:s3:::b/k' };
  it('denies by default and allows on a match', () => {
    const allow = { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 's3:GetObject', Resource: 'arn:aws:s3:::b/*' }] };
    expect(analyze(iam(allow, {}, [read])).facts.decisions).toEqual({ r: 'allow' });
    expect(analyze(iam({ ...allow, Statement: [] }, {}, [read])).facts.decisions).toEqual({ r: 'implicit-deny' });
  });
  it('explicit deny beats allow', () => {
    const p = { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 's3:*', Resource: '*' }, { Effect: 'Deny', Action: 's3:GetObject', Resource: 'arn:aws:s3:::b/k' }] };
    expect(analyze(iam(p, {}, [read])).facts.decisions).toEqual({ r: 'explicit-deny' });
  });
  it('requires the boundary to allow too', () => {
    const p = { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 's3:*', Resource: '*' }] };
    const b = { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 's3:ListBucket', Resource: '*' }] };
    const s = iam(p, {}, [read]);
    s.setup.files.push({ name: 'boundary.json', content: j(b), role: 'boundary' });
    s.files['boundary.json'] = j(b);
    expect(analyze(s).facts.decisions).toEqual({ r: 'implicit-deny' });
  });
  it('evaluates conditions, variables and missing keys', () => {
    expect(conditionHolds({ IpAddress: { 'aws:SourceIp': '10.0.0.0/8' } }, { 'aws:SourceIp': '10.1.2.3' })).toBe(true);
    expect(conditionHolds({ IpAddress: { 'aws:SourceIp': '10.0.0.0/8' } }, { 'aws:SourceIp': '8.8.8.8' })).toBe(false);
    expect(conditionHolds({ Bool: { 'aws:MultiFactorAuthPresent': 'true' } }, {})).toBe(false);
    expect(conditionHolds({ StringNotEquals: { 'aws:username': 'bob' } }, {})).toBe(true);
    expect(conditionHolds({ Null: { 'aws:TokenIssueTime': 'true' } }, {})).toBe(true);
    expect(conditionHolds({ StringEquals: { 's3:prefix': ['a', 'b'] } }, { 's3:prefix': 'b' })).toBe(true);
    const p = { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 's3:GetObject', Resource: 'arn:aws:s3:::home/${aws:username}/*' }] };
    const own = { id: 'own', label_he: 'x', action: 's3:GetObject', resource: 'arn:aws:s3:::home/dana/f', context: { 'aws:username': 'dana' } };
    const other = { ...own, id: 'other', resource: 'arn:aws:s3:::home/bob/f' };
    expect(analyze(iam(p, {}, [own, other])).facts.decisions).toEqual({ own: 'allow', other: 'implicit-deny' });
  });
  it('flags over-wide policies and invalid statements', () => {
    expect(rules(analyze(iam({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: '*', Resource: '*' }] })))).toContain('iam-full-admin');
    expect(rules(analyze(iam({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 's3:*', Resource: 'arn:aws:s3:::b' }] })))).toContain('iam-service-wildcard');
    expect(rules(analyze(iam({ Statement: [{ Effect: 'Allow', Action: 's3:GetObject', Resource: '*' }] })))).toEqual(expect.arrayContaining(['iam-missing-version', 'iam-wildcard-resource']));
    const bad = analyze(iam({ Version: '2012-10-17', Statement: [{ Action: 's3:GetObject', Resource: '*' }] }));
    expect(rules(bad)).toContain('iam-invalid-statement');
    expect(analyze(createSession('iam', { files: [{ name: 'policy.json', content: '{oops' }] })).parsed).toBe(false);
  });
  it('reports an unknown condition operator instead of ignoring the Deny, and survives a null statement', () => {
    const typo = analyze(iam({ Version: '2012-10-17', Statement: [{ Effect: 'Deny', Action: '*', Resource: '*', Condition: { Boolean: { 'aws:SecureTransport': 'false' } } }] }));
    expect(rules(typo)).toContain('iam-invalid-condition');
    expect(typo.parsed).toBe(false);
    const ok = { 'ForAnyValue:StringLike': { 'aws:TagKeys': 'x*' }, BoolIfExists: { 'aws:SecureTransport': 'true' }, NotIpAddress: { 'aws:SourceIp': '10.0.0.0/8' } };
    expect(rules(analyze(iam({ Version: '2012-10-17', Statement: [{ Effect: 'Deny', Action: '*', Resource: '*', Condition: ok }] })))).not.toContain('iam-invalid-condition');
    expect(rules(analyze(iam({ Version: '2012-10-17', Statement: [null] })))).toContain('iam-invalid-statement');
  });
});

describe('cidr', () => {
  it('parses and measures', () => {
    expect(parseCidr('10.0.1.0/24')).toMatchObject({ prefix: 24, hostBits: false });
    expect(parseCidr('10.0.1.5/24')).toMatchObject({ hostBits: true });
    expect(typeof parseCidr('10.0.300.0/24')).toBe('string');
    expect(usableHosts(24, 'azure')).toBe(251);
    expect(usableHosts(24, 'gcp')).toBe(252);
  });
  it('plans largest first and finds overlaps and shortfalls', () => {
    const plan = planSubnets('10.0.0.0/16', [{ name: 'a', hosts: 20 }, { name: 'b', hosts: 200 }, { name: 'c', hosts: 100 }], 'azure');
    expect(plan).toEqual([{ name: 'b', cidr: '10.0.0.0/24' }, { name: 'c', cidr: '10.0.1.0/25' }, { name: 'a', cidr: '10.0.1.128/27' }]);
    const s = createSession('cidr', { files: [{ name: 'n.json', content: j({ vnet: '10.0.0.0/16', subnets: [{ name: 'a', cidr: '10.0.0.0/24' }, { name: 'b', cidr: '10.0.0.128/25' }, { name: 'c', cidr: '10.1.0.0/24' }] }) }], provider: 'azure', requirements: [{ name: 'a', hosts: 300 }] });
    const a = analyze(s);
    expect(rules(a)).toEqual(expect.arrayContaining(['cidr-overlap', 'cidr-outside-vnet', 'cidr-too-small']));
    expect(a.facts.overlaps).toBe(1);
  });
  it('answers at once when the subnets fill a very large network', () => {
    const s = createSession('cidr', { files: [{ name: 'n.json', content: j({ vnet: '0.0.0.0/0', subnets: [{ name: 'a', cidr: '0.0.0.0/0' }] }) }] });
    expect(analyze(s).facts).toMatchObject({ freeAddresses: 0, largestFreeBlock: 0 });
  });
  it('checks peering overlap and private ranges', () => {
    const s = createSession('cidr', { files: [{ name: 'n.json', content: j({ vnet: '10.0.0.0/16', subnets: [] }) }], peers: ['10.0.0.0/8'] });
    expect(rules(analyze(s))).toContain('cidr-peer-overlap');
    expect(rules(analyze(createSession('cidr', { files: [{ name: 'n.json', content: j({ vnet: '8.8.0.0/16', subnets: [] }) }] })))).toContain('cidr-not-private');
  });
});

describe('cost', () => {
  const est = (items: unknown[], extra: Partial<CloudSetup> = {}) => analyze(createSession('cost', { files: [{ name: 'e.json', content: j({ items }) }], ...extra }));
  it('adds up with discounts and free tiers', () => {
    expect(est([{ sku: 'vm.medium', qty: 2 }]).facts.total).toBe(146);
    expect(est([{ sku: 'vm.medium', qty: 1, pricing: 'reserved-1y' }]).facts.total).toBe(47.45);
    expect(est([{ sku: 'vm.medium', hours: 200, pricing: 'reserved-1y' }]).facts.total).toBe(47.45);
    expect(est([{ sku: 'egress', gb: 300 }]).facts.total).toBe(18);
    expect(est([{ sku: 'storage.hot', gb: 1000 }]).facts.total).toBe(20);
  });
  it('flags over budget, spot on stateful, unknown sku', () => {
    expect(rules(est([{ sku: 'vm.large' }], { budget_usd: 100 }))).toContain('cost-over-budget');
    expect(rules(est([{ sku: 'db.medium', pricing: 'spot' }]))).toContain('cost-spot-stateful');
    expect(est([{ sku: 'nope' }]).parsed).toBe(false);
  });
});

const tf = (body: string, state?: unknown, extra: Partial<CloudSetup> = {}) =>
  analyze(createSession('iac', { files: [{ name: 'main.tf', content: body }, ...(state ? [{ name: 'state.json', content: j(state), readonly: true }] : [])], ...extra }));

describe('iac terraform', () => {
  const bucket = `variable "env" { default = "dev" }\nresource "aws_s3_bucket" "raw" {\n  bucket = "raw-\${var.env}"\n  acl = "private"\n  tags = { owner = "x" }\n}\n`;
  it('computes a plan against the state', () => {
    const state = { resources: [{ address: 'aws_s3_bucket.raw', type: 'aws_s3_bucket', attrs: { bucket: 'raw-dev', acl: 'private', 'tags.owner': 'x' } }] };
    const same = tf(bucket, state);
    expect(same.facts.plan).toMatchObject({ add: 0, change: 0, destroy: 0 });
    const upd = tf(bucket.replace('private', 'public-read'), state);
    expect(upd.facts.plan).toMatchObject({ change: 1 });
    expect(rules(upd)).toContain('iac-public-storage');
    const repl = tf(bucket.replace('raw-', 'new-'), state);
    expect(repl.facts.plan).toMatchObject({ add: 1, destroy: 1, replace: 1 });
    expect(rules(repl)).toContain('iac-plan-destroys-stateful');
    const inList = tf('resource "aws_instance" "a" {\n  vpc_security_group_ids = [aws_security_group.s.id]\n}\n', { resources: [{ address: 'aws_instance.a', type: 'aws_instance', attrs: { vpc_security_group_ids: ['sg-1'] } }] });
    expect(inList.facts.actions).toEqual({ 'aws_instance.a': 'none' });
    const gone = tf('', state);
    expect(gone.facts.plan).toMatchObject({ destroy: 1 });
    const fresh = tf(bucket);
    expect(fresh.facts.plan).toMatchObject({ add: 1 });
  });
  it('honours ignore_changes and prevent_destroy', () => {
    const state = { resources: [{ address: 'aws_s3_bucket.raw', type: 'aws_s3_bucket', attrs: { bucket: 'raw-dev', acl: 'private', 'tags.owner': 'y' } }] };
    const ign = bucket.replace('tags = { owner = "x" }', 'tags = { owner = "x" }\n  lifecycle {\n    ignore_changes = [tags]\n  }');
    expect(tf(ign, state).facts.plan).toMatchObject({ change: 0 });
    const pd = bucket.replace('raw-', 'new-').replace('acl = "private"', 'acl = "private"\n  lifecycle {\n    prevent_destroy = true\n  }');
    expect(rules(tf(pd, { resources: [{ address: 'aws_s3_bucket.raw', type: 'aws_s3_bucket', attrs: { bucket: 'raw-dev' } }] }))).toContain('iac-prevent-destroy');
  });
  it('finds secrets, open ports, unencrypted databases and missing tags', () => {
    const a = tf(`resource "aws_db_instance" "m" {\n  password = "hunter2"\n  publicly_accessible = true\n}\nresource "aws_security_group" "sg" {\n  ingress {\n    from_port = 22\n    to_port = 22\n    protocol = "tcp"\n    cidr_blocks = ["0.0.0.0/0"]\n  }\n}\noutput "pw" {\n  value = aws_db_instance.m.password\n}\n`, undefined, { required_tags: ['owner'] });
    expect(rules(a)).toEqual(expect.arrayContaining(['iac-hardcoded-secret', 'iac-unencrypted', 'iac-public-network', 'iac-open-ingress', 'iac-missing-tags', 'iac-sensitive-output']));
    const fixed = tf(`variable "pw" {}\nresource "aws_db_instance" "m" {\n  password = var.pw\n  storage_encrypted = true\n  tags = { owner = "a" }\n}\n`, undefined, { required_tags: ['owner'] });
    expect(rules(fixed)).not.toEqual(expect.arrayContaining(['iac-hardcoded-secret']));
    expect(rules(fixed)).not.toContain('iac-unencrypted');
  });
  it('reports parse errors with a line and keeps unknown expressions out of the plan', () => {
    const bad = tf('resource "aws_s3_bucket" "raw" {\n  bucket = \n');
    expect(bad.parsed).toBe(false);
    expect(bad.findings[0]?.rule).toBe('iac-parse-error');
    const expr = tf(`resource "aws_instance" "w" {\n  instance_type = var.big ? "m5.xlarge" : "t3.micro"\n  ami = data.aws_ami.x.id\n}\n`, { resources: [{ address: 'aws_instance.w', type: 'aws_instance', attrs: { instance_type: 'q', ami: 'ami-1' } }] });
    expect(expr.facts.plan).toMatchObject({ change: 0 });
  });
});

describe('iac bicep', () => {
  const src = (extra = '', location = 'westeurope') => `param location string = '${location}'\nresource lake 'Microsoft.Storage/storageAccounts@2023-05-01' = {\n  name: 'stx'\n  location: location\n  kind: 'StorageV2'\n  properties: {\n    supportsHttpsTrafficOnly: true\n    allowBlobPublicAccess: false\n${extra}  }\n}\n`;
  const state = { resources: [{ address: 'lake', type: 'Microsoft.Storage/storageAccounts', attrs: { name: 'stx', location: 'westeurope', kind: 'StorageV2', 'properties.supportsHttpsTrafficOnly': true, 'properties.allowBlobPublicAccess': false } }] };
  const run = (body: string) => analyze(createSession('iac', { files: [{ name: 'main.bicep', content: body }, { name: 'state.json', content: j(state), readonly: true }] }));
  it('plans and lints', () => {
    expect(run(src()).facts.plan).toMatchObject({ add: 0, change: 0, destroy: 0 });
    expect(run(src('    minimumTlsVersion: \'TLS1_0\'\n')).facts.plan).toMatchObject({ change: 1 });
    expect(rules(run(src('    minimumTlsVersion: \'TLS1_0\'\n')))).toContain('iac-weak-tls');
    // Azure refuses a new region for an existing account, and a new name is a second account
    const moved = run(src('', 'northeurope'));
    expect(moved.facts.plan).toMatchObject({ replace: 0, change: 1, destroy: 0 });
    expect(rules(moved)).toContain('iac-azure-immutable');
    const renamed = run(src().replace("'stx'", "'sty'"));
    expect(renamed.facts.plan).toMatchObject({ create: 1, replace: 0, destroy: 0 });
    // incremental mode: a resource that is not in the file stays
    expect(run("param location string = 'westeurope'\n").facts.plan).toMatchObject({ destroy: 0, none: 1 });
    expect(rules(run(src().replace('allowBlobPublicAccess: false', 'allowBlobPublicAccess: true')))).toContain('iac-public-storage');
  });
  it('rejects broken syntax', () => {
    expect(run("resource lake 'Microsoft.Storage/storageAccounts@2023-05-01' = {\n  name: \n").parsed).toBe(false);
  });
});

describe('k8s', () => {
  const run = (y: string) => analyze(createSession('k8s', { files: [{ name: 'm.yaml', content: y }] }));
  const good = SCENARIOS.find((s) => s.id === 'cloud-k8s')?.setup.files[0]?.content as string;
  it('quantities', () => {
    expect(parseQuantity('500m')).toBe(0.5);
    expect(parseQuantity('1Gi')).toBe(1024 ** 3);
    expect(parseQuantity('2')).toBe(2);
    expect(parseQuantity('2x')).toBeNull();
  });
  it('passes a sensible manifest with only soft findings', () => {
    const a = run(good);
    expect(a.parsed).toBe(true);
    expect(a.findings.filter((f) => ['error', 'critical', 'high'].includes(f.severity))).toEqual([]);
  });
  it('finds selector, image, probe, secret and service problems', () => {
    expect(rules(run(good.replace('app: commissions-api\n    spec', 'app: other\n    spec')))).toContain('k8s-selector-mismatch');
    expect(rules(run(good.replace(':1.4.2', ':latest')))).toContain('k8s-image-latest');
    expect(rules(run(good.replace('commissions-api:1.4.2', 'commissions-api')))).toContain('k8s-image-no-tag');
    expect(rules(run(good.replace('targetPort: 8080', 'targetPort: 9090')))).toContain('k8s-service-port-mismatch');
    expect(rules(run(good.replace('          readinessProbe:\n            httpGet:\n              path: /health\n              port: 8080\n', '')))).toContain('k8s-no-readiness');
    expect(rules(run(good.replace('          ports:', '          env:\n            - name: DB_PASSWORD\n              value: hunter2\n          ports:')))).toContain('k8s-secret-in-env');
    expect(rules(run(good.replace('replicas: 2', 'replicas: 1')))).toContain('k8s-single-replica');
    expect(rules(run(good.replace('apiVersion: apps/v1', 'apiVersion: extensions/v1beta1')))).toContain('k8s-deprecated-api');
    expect(rules(run('apiVersion: v1\nkind: Pod\nmetadata:\n  name: Bad_Name\nspec:\n  containers: []\n'))).toContain('k8s-bad-name');
    expect(run('kind: [oops\n').parsed).toBe(false);
  });
  it('checks rbac', () => {
    const rbac = SCENARIOS.find((s) => s.id === 'cloud-k8s-rbac')?.setup.files[0]?.content as string;
    expect(run(rbac).findings.filter((f) => f.severity !== 'info' && f.severity !== 'low')).toEqual([]);
    expect(rules(run(rbac.replace('["create", "get", "list"]', '["*"]')))).toContain('k8s-rbac-wildcard');
    expect(rules(run(rbac.replace('name: job-runner\nrules', 'name: other\nrules').replace('roleRef:\n  kind: Role\n  name: other', 'roleRef:\n  kind: Role\n  name: other')))).not.toContain('k8s-rbac-missing-role');
    expect(rules(run(rbac.replace('kind: Role\n  name: job-runner\n  apiGroup', 'kind: ClusterRole\n  name: cluster-admin\n  apiGroup')))).toContain('k8s-rbac-cluster-admin');
  });
});

describe('ci', () => {
  const run = (y: string, extra: Partial<CloudSetup> = {}) => analyze(createSession('ci', { files: [{ name: 'w.yml', content: y }], ...extra }));
  const good = SCENARIOS.find((s) => s.id === 'cloud-ci')?.setup.files[0]?.content as string;
  const risky = SCENARIOS.find((s) => s.id === 'cloud-ci-security')?.setup.files[0]?.content as string;
  it('builds the job graph', () => {
    const a = run(good);
    expect(a.facts.order).toEqual(['test', 'deploy']);
    expect(a.findings.filter((f) => ['error', 'critical', 'high'].includes(f.severity))).toEqual([]);
  });
  it('finds the classic mistakes', () => {
    const r = rules(run(risky));
    expect(r).toEqual(expect.arrayContaining(['ci-script-injection', 'ci-action-branch-ref', 'ci-no-permissions']));
    expect(rules(run(good.replace('needs: test', 'needs: nope')))).toContain('ci-needs-unknown');
    expect(rules(run(good.replace('needs: test', 'needs: [test, test]')))).not.toContain('ci-needs-cycle');
    const fallback = "on: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo \"${{ github.event.issue.title || 'none' }}\"\n";
    expect(rules(run(fallback))).toContain('ci-script-injection');
    expect(rules(run(good.replace('  test:\n', '  test:\n    needs: deploy\n')))).toContain('ci-needs-cycle');
    expect(rules(run(good.replace('${{ secrets.DATABRICKS_TOKEN }}', 'dapi123456')))).toContain('ci-hardcoded-secret');
    expect(rules(run(good.replace('contents: read', 'write-all')))).toContain('ci-write-all');
    expect(rules(run(good.replace('actions/checkout@v4', 'actions/checkout@main')))).toContain('ci-action-branch-ref');
    expect(rules(run(good, { require_sha_pinning: true }))).toContain('ci-action-not-sha');
    expect(rules(run(good.replace('    environment: dev\n', '')))).toContain('ci-deploy-no-environment');
    expect(rules(run('name: x\njobs: {}\n'))).toEqual(expect.arrayContaining(['ci-no-trigger']));
  });
});

describe('grading and solutions', () => {
  it('grades the final state of the files', () => {
    const s = createSession('iam', {
      files: [{ name: 'policy.json', content: j({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 's3:*', Resource: '*' }] }) }],
      requests: [{ id: 'del', label_he: 'x', action: 's3:DeleteObject', resource: 'arn:aws:s3:::b/k' }],
    });
    const checks = [{ type: 'decision', request: 'del', expect: 'deny' }, { type: 'no_finding', min_severity: 'medium' }] as const;
    expect(grade(s, [...checks]).passed).toBe(false);
    const fixed = applySolution(s, j({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: 's3:GetObject', Resource: 'arn:aws:s3:::b/*' }] }));
    expect(grade(fixed, [...checks]).passed).toBe(true);
    expect(setFile(s, 'policy.json', 'x').files['policy.json']).toBe('x');
  });
  it('treats unreadable files as a failure of every problem', () => {
    const s = createSession('iam', { files: [{ name: 'policy.json', content: '{' }] });
    expect(grade(s, [{ type: 'no_finding' }]).passed).toBe(false);
  });
  it('applies multi-file solutions and refuses read-only files', () => {
    const s = createSession('iac', { files: [{ name: 'main.tf', content: '' }, { name: 'state.json', content: '{}', readonly: true }] });
    const t = applySolution(s, '=== main.tf\nresource "a_b" "c" {\n}\n');
    expect(t.files['main.tf']).toContain('a_b');
    expect(setFile(s, 'state.json', 'x').files['state.json']).toBe('{}');
    expect(() => applySolution(s, '=== nope.tf\nx')).toThrow(/לא קיים/);
  });
});

describe('lesson scenarios', () => {
  for (const sc of SCENARIOS) {
    it(`${sc.id} opens without errors`, () => {
      const a = analyze(createSession(sc.kind, sc.setup));
      expect(a.parsed, a.findings.map((f) => f.message_he).join('; ')).toBe(true);
      expect(sc.try_he.length).toBeGreaterThan(0);
    });
  }
  it('has unique ids', () => expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length));
});
