import type { CloudKind, CloudSetup } from './types';

/**
 * Starting points of the lesson widgets (`widget: cloud-iam`, `cloud-iam-conditions`, ...). Every scenario is the insurance
 * commissions platform (the project of the course): an agents' payments lake, a Databricks workspace, a small API.
 * `try_he` are things to change and watch, not tasks (tasks live in the arena, cloud-001..040).
 */

export interface CloudScenario {
  id: string;
  kind: CloudKind;
  title_he: string;
  hint_he: string;
  try_he: string[];
  setup: CloudSetup;
}

const j = (o: unknown) => JSON.stringify(o, null, 2) + '\n';

const IAM_BASE = {
  Version: '2012-10-17',
  Statement: [
    { Sid: 'ReadRaw', Effect: 'Allow', Action: ['s3:GetObject', 's3:ListBucket'], Resource: ['arn:aws:s3:::commissions-raw', 'arn:aws:s3:::commissions-raw/*'] },
    { Sid: 'WriteCurated', Effect: 'Allow', Action: 's3:PutObject', Resource: 'arn:aws:s3:::commissions-curated/*' },
  ],
};

const IAM_REQUESTS = [
  { id: 'r1', label_he: 'לקרוא קובץ מהדלי הגולמי', action: 's3:GetObject', resource: 'arn:aws:s3:::commissions-raw/2026/12/payments.csv' },
  { id: 'r2', label_he: 'למחוק קובץ מהדלי הגולמי', action: 's3:DeleteObject', resource: 'arn:aws:s3:::commissions-raw/2026/12/payments.csv' },
  { id: 'r3', label_he: 'לכתוב לדלי המעובד', action: 's3:PutObject', resource: 'arn:aws:s3:::commissions-curated/agents/part-0001.parquet' },
  { id: 'r4', label_he: 'לקרוא מדלי של צוות אחר', action: 's3:GetObject', resource: 'arn:aws:s3:::hr-private/salaries.csv' },
];

const CIDR_BASE = { vnet: '10.20.0.0/16', subnets: [{ name: 'ingest', cidr: '10.20.1.0/24' }, { name: 'databricks-host', cidr: '10.20.2.0/24' }] };

const COST_BASE = {
  items: [
    { sku: 'vm.medium', qty: 2, hours: 730, pricing: 'on-demand', env: 'prod', tags: { owner: 'data-platform' } },
    { sku: 'storage.hot', gb: 2000, tags: { owner: 'data-platform' } },
    { sku: 'egress', gb: 400 },
    { sku: 'dbu.jobs', qty: 6, hours: 90 },
  ],
};

const TF = `terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

variable "env" {
  default = "dev"
}

resource "aws_s3_bucket" "raw" {
  bucket = "commissions-raw-\${var.env}"
  acl    = "private"

  tags = {
    owner = "data-platform"
    env   = var.env
  }
}

resource "aws_db_instance" "meta" {
  identifier        = "commissions-meta"
  db_name           = "commissions"
  engine            = "postgres"
  instance_class    = "db.t3.medium"
  storage_encrypted = true
  password          = var.db_password

  tags = {
    owner = "data-platform"
  }
}
`;

const TF_STATE = j({
  resources: [
    { address: 'aws_s3_bucket.raw', type: 'aws_s3_bucket', attrs: { bucket: 'commissions-raw-dev', acl: 'private', 'tags.owner': 'data-platform', 'tags.env': 'dev' } },
    { address: 'aws_db_instance.meta', type: 'aws_db_instance', attrs: { identifier: 'commissions-meta', db_name: 'commissions', engine: 'postgres', instance_class: 'db.t3.small', storage_encrypted: true, 'tags.owner': 'data-platform' } },
  ],
});

const BICEP = `param location string = resourceGroup().location

resource lake 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'stcommissionsdev'
  location: location
  kind: 'StorageV2'
  sku: {
    name: 'Standard_LRS'
  }
  tags: {
    owner: 'data-platform'
    env: 'dev'
  }
  properties: {
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
  }
}
`;

const BICEP_STATE = j({
  resources: [{ address: 'lake', type: 'Microsoft.Storage/storageAccounts', attrs: { name: 'stcommissionsdev', location: 'westeurope', kind: 'StorageV2', 'sku.name': 'Standard_LRS', 'properties.supportsHttpsTrafficOnly': true, 'properties.allowBlobPublicAccess': false, 'properties.minimumTlsVersion': 'TLS1_2', 'tags.owner': 'data-platform', 'tags.env': 'dev' } }],
});

const K8S = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: commissions-api
  labels:
    app: commissions-api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: commissions-api
  template:
    metadata:
      labels:
        app: commissions-api
    spec:
      containers:
        - name: api
          image: ghcr.io/example/commissions-api:1.4.2
          ports:
            - containerPort: 8080
          resources:
            requests:
              cpu: 250m
              memory: 256Mi
            limits:
              memory: 512Mi
          readinessProbe:
            httpGet:
              path: /health
              port: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: commissions-api
spec:
  selector:
    app: commissions-api
  ports:
    - port: 80
      targetPort: 8080
`;

const K8S_RBAC = `apiVersion: v1
kind: ServiceAccount
metadata:
  name: pipeline-runner
  namespace: data
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: job-runner
  namespace: data
rules:
  - apiGroups: ["batch"]
    resources: ["jobs"]
    verbs: ["create", "get", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: pipeline-runner-binding
  namespace: data
subjects:
  - kind: ServiceAccount
    name: pipeline-runner
    namespace: data
roleRef:
  kind: Role
  name: job-runner
  apiGroup: rbac.authorization.k8s.io
`;

const CI = `name: pipeline
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r requirements-dev.txt
      - run: pytest tests/unit -q
  deploy:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: dev
    steps:
      - uses: actions/checkout@v4
      - run: databricks bundle deploy -t dev
        env:
          DATABRICKS_TOKEN: \${{ secrets.DATABRICKS_TOKEN }}
`;

const CI_RISKY = `name: label-pr
on:
  pull_request_target:
    types: [opened, edited]

jobs:
  label:
    runs-on: ubuntu-latest
    steps:
      - uses: some-vendor/label-action@main
      - name: Greet
        run: echo "Thanks for \${{ github.event.pull_request.title }}"
`;

export const SCENARIOS: CloudScenario[] = [
  {
    id: 'cloud-iam',
    kind: 'iam',
    title_he: 'מדיניות הרשאות של צינור הנתונים',
    hint_he: 'מדיניות בסגנון AWS IAM, מפושטת. ארבע בקשות נבדקות מול המדיניות, וכל שינוי בקובץ מחשב אותן מחדש.',
    try_he: ['הוסיפו לפעולות את s3:DeleteObject וראו איך הבקשה r2 מתחלפת ל"מותרת". ואז שאלו: האם באמת צריך?', 'החליפו את הפעולה ב-s3:* וראו אילו אזהרות מופיעות.', 'הוסיפו הצהרת Deny על כל המחיקות ובדקו מי מנצח.'],
    setup: { files: [{ name: 'policy.json', content: j(IAM_BASE) }], requests: IAM_REQUESTS },
  },
  {
    id: 'cloud-iam-conditions',
    kind: 'iam',
    title_he: 'תנאים: רק מהרשת של החברה ועם MFA',
    hint_he: 'הקשר הבקשה (context) כולל כתובת מקור ואימות דו-שלבי. תנאים מצמצמים הצהרת Allow.',
    try_he: ['הוסיפו Condition עם IpAddress על aws:SourceIp ובדקו את הבקשה מהבית.', 'דרשו aws:MultiFactorAuthPresent = true ובדקו אילו בקשות נחסמות.'],
    setup: {
      files: [{ name: 'policy.json', content: j({ Version: '2012-10-17', Statement: [{ Sid: 'ReadPayments', Effect: 'Allow', Action: 's3:GetObject', Resource: 'arn:aws:s3:::commissions-raw/*' }] }) }],
      requests: [
        { id: 'office', label_he: 'קריאה מהמשרד, עם MFA', action: 's3:GetObject', resource: 'arn:aws:s3:::commissions-raw/a.csv', context: { 'aws:SourceIp': '203.0.113.15', 'aws:MultiFactorAuthPresent': true } },
        { id: 'home', label_he: 'קריאה מהבית, בלי MFA', action: 's3:GetObject', resource: 'arn:aws:s3:::commissions-raw/a.csv', context: { 'aws:SourceIp': '198.51.100.7', 'aws:MultiFactorAuthPresent': false } },
      ],
    },
  },
  {
    id: 'cloud-iam-boundary',
    kind: 'iam',
    title_he: 'גבול הרשאות מעל מדיניות רחבה',
    hint_he: 'גבול ההרשאות (קובץ קריאה בלבד) חותך את מה שהמדיניות נותנת. כדי שבקשה תעבור היא צריכה Allow בשניהם.',
    try_he: ['המדיניות נותנת s3:*. ראו מה גבול ההרשאות עדיין חוסם.', 'החליפו את המדיניות להרשאה צרה ובדקו אם הגבול עדיין חשוב.'],
    setup: {
      files: [
        { name: 'policy.json', content: j({ Version: '2012-10-17', Statement: [{ Sid: 'AllS3', Effect: 'Allow', Action: 's3:*', Resource: '*' }] }) },
        { name: 'boundary.json', content: j({ Version: '2012-10-17', Statement: [{ Sid: 'OnlyCommissions', Effect: 'Allow', Action: ['s3:GetObject', 's3:PutObject', 's3:ListBucket'], Resource: ['arn:aws:s3:::commissions-*', 'arn:aws:s3:::commissions-*/*'] }] }), readonly: true, role: 'boundary' },
      ],
      requests: IAM_REQUESTS,
    },
  },
  {
    id: 'cloud-cidr',
    kind: 'cidr',
    title_he: 'תכנון רשת לפלטפורמה',
    hint_he: 'רשת וירטואלית אחת ותתי-רשתות. שימו לב לחפיפות, לגבולות ולכתובות שהספק שומר לעצמו (חמש ב-Azure וב-AWS).',
    try_he: ['שנו את הקידומת של ingest ל-/28 וראו כמה כתובות שמישות נשארות.', 'הוסיפו תת-רשת שחופפת לקיימת וקראו את הממצא.', 'לחצו "הצע חלוקה" ולמדו איך מסדרים מהגדול לקטן.'],
    setup: {
      files: [{ name: 'network.json', content: j(CIDR_BASE) }],
      provider: 'azure',
      requirements: [
        { name: 'ingest', hosts: 120 },
        { name: 'databricks-host', hosts: 200 },
        { name: 'private-endpoints', hosts: 20 },
      ],
    },
  },
  {
    id: 'cloud-cidr-peering',
    kind: 'cidr',
    title_he: 'חיבור (peering) בין רשתות שחופפות',
    hint_he: 'אי אפשר לחבר שתי רשתות שהטווחים שלהן חופפים. הרשת של הצוות צריכה להתחבר לרשת המשרד.',
    try_he: ['שנו את הטווח של הרשת כך שלא יחפוף.', 'בדקו מה קורה אם בוחרים טווח ציבורי במקום פרטי.'],
    setup: {
      files: [{ name: 'network.json', content: j({ vnet: '10.0.0.0/16', subnets: [{ name: 'app', cidr: '10.0.1.0/24' }] }) }],
      provider: 'aws',
      peers: ['10.0.0.0/16', '172.16.0.0/16'],
    },
  },
  {
    id: 'cloud-cost',
    kind: 'cost',
    title_he: 'הערכת עלות חודשית',
    hint_he: 'מחירון להמחשה בלבד (לא מחירי ספק אמיתיים). משנים כמויות ושעות ורואים מיד את העלות החודשית.',
    try_he: ['החליפו pricing ל-reserved-1y במכונות והשוו.', 'הורידו את שעות ה-DBU בהתאם ללוח זמנים אמיתי (שעה ביום ל-30 ימים).', 'הגדילו את ה-egress וראו כמה הוא שוקל בחשבון.'],
    setup: { files: [{ name: 'estimate.json', content: j(COST_BASE) }], budget_usd: 700, required_tags: ['owner'] },
  },
  {
    id: 'cloud-cost-finops',
    kind: 'cost',
    title_he: 'FinOps: לחתוך עלות בלי לפגוע בשירות',
    hint_he: 'סביבת dev שרצה כל הזמן, אחסון חם לנתוני ארכיון ותעבורה יקרה. המטרה: להישאר בתקציב.',
    try_he: ['העבירו נתונים ישנים ל-storage.archive.', 'כבו את ה-dev בלילה (שעות בחודש במקום 730).', 'שקלו Spot לעומס חד-פעמי, ולא למסד נתונים.'],
    setup: {
      files: [
        {
          name: 'estimate.json',
          content: j({
            items: [
              { sku: 'vm.large', qty: 3, hours: 730, pricing: 'on-demand', env: 'dev', tags: { owner: 'data-platform' } },
              { sku: 'storage.hot', gb: 8000, tags: { owner: 'data-platform' } },
              { sku: 'egress', gb: 1500 },
              { sku: 'logs.ingest', gb: 400 },
            ],
          }),
        },
      ],
      budget_usd: 1200,
      required_tags: ['owner'],
    },
  },
  {
    id: 'cloud-iac',
    kind: 'iac',
    title_he: 'Terraform: מה ישתנה אם אריץ apply?',
    hint_he: 'קוד Terraform מול מצב קיים (state.json). בודקים מה ייווצר, ישתנה או יימחק, וסורקים בעיות אבטחה. הקריאה היא סימולציה של תחביר HCL.',
    try_he: ['שנו את acl ל-public-read וראו את הממצא.', 'שנו את db_name של מסד הנתונים וראו שהתוכנית הופכת ל"החלפה" (מחיקה ויצירה מחדש).', 'כתבו סיסמה ישר בקוד וראו את האזהרה.'],
    setup: { files: [{ name: 'main.tf', content: TF }, { name: 'state.json', content: TF_STATE, readonly: true }], required_tags: ['owner', 'env'] },
  },
  {
    id: 'cloud-iac-bicep',
    kind: 'iac',
    title_he: 'Bicep: what-if על חשבון אחסון',
    hint_he: 'אותו רעיון ב-Azure: קובץ Bicep מול המצב הקיים. בניגוד ל-Terraform, Azure לא מוחק ויוצר מחדש: שם חדש יוצר משאב נוסף, ושינוי אזור נדחה.',
    try_he: ['שנו את location ל-northeurope וראו את הממצא: הפריסה תיכשל.', 'שנו את name וראו שנוצר חשבון נוסף והישן נשאר.', 'הפכו את allowBlobPublicAccess ל-true.'],
    setup: { files: [{ name: 'main.bicep', content: BICEP }, { name: 'state.json', content: BICEP_STATE, readonly: true }], required_tags: ['owner', 'env'] },
  },
  {
    id: 'cloud-k8s',
    kind: 'k8s',
    title_he: 'מניפסט של שירות ב-Kubernetes',
    hint_he: 'Deployment ו-Service. הבדיקה סימולציה: היא מוצאת את מה שבודק בעין מנוסה, לא מדברת עם אשכול.',
    try_he: ['שנו את התג של התמונה ל-latest.', 'מחקו את readinessProbe.', 'שנו את targetPort ל-9090 וראו שה-Service מאבד את הפודים.'],
    setup: { files: [{ name: 'manifest.yaml', content: K8S }] },
  },
  {
    id: 'cloud-k8s-rbac',
    kind: 'k8s',
    title_he: 'הרשאות RBAC לחשבון שירות',
    hint_he: 'ServiceAccount, Role ו-RoleBinding. מצמצמים הרשאות לפי עיקרון המינימום.',
    try_he: ['שנו verbs ל-["*"].', 'החליפו את ה-Role ב-ClusterRole ואת הצמדה ל-cluster-admin וראו את החומרה.'],
    setup: { files: [{ name: 'rbac.yaml', content: K8S_RBAC }] },
  },
  {
    id: 'cloud-ci',
    kind: 'ci',
    title_he: 'צינור CI/CD של הפרויקט',
    hint_he: 'קובץ workflow בסגנון GitHub Actions. הבדיקה בונה את גרף ה-jobs ומחפשת הרשאות רחבות מדי וסודות בקוד.',
    try_he: ['מחקו את needs מה-deploy וראו את הסדר.', 'הוסיפו needs מעגלי בין שני jobs.', 'כתבו את הטוקן ישר בקובץ.'],
    setup: { files: [{ name: 'workflow.yml', content: CI }], require_sha_pinning: false },
  },
  {
    id: 'cloud-ci-security',
    kind: 'ci',
    title_he: 'workflow שמריץ קוד של זרים',
    hint_he: 'pull_request_target רץ עם סודות על בקשות ממפתחים חיצוניים. שני דברים כאן מסוכנים, מצאו אותם ותקנו.',
    try_he: ['העבירו את כותרת ה-PR דרך env במקום להזריק אותה ל-run.', 'נעלו את הפעולה של הצד השלישי ל-SHA מלא.'],
    setup: { files: [{ name: 'workflow.yml', content: CI_RISKY }] },
  },
];

export function scenarioFor(widgetId: string): CloudScenario | undefined {
  return SCENARIOS.find((s) => s.id === widgetId);
}
