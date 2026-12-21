import { finding, isObject, type Analysis, type CloudSession, type Finding } from './types';

/**
 * A monthly cost estimator over an ILLUSTRATIVE price table. The numbers are round, made-up figures in the range of public list
 * prices so that the arithmetic and the trade-offs (on-demand vs reserved vs spot, egress, always-on dev) are realistic.
 * They are not any vendor's real prices, and the UI says so.
 */

type Unit = 'hour' | 'gb-month' | 'gb' | 'million' | 'month';

export interface Sku {
  label: string;
  unit: Unit;
  /** USD per unit */
  price: number;
  category: 'compute' | 'storage' | 'network' | 'data' | 'ops';
  /** can take a reserved / spot price */
  discountable?: boolean;
  /** GB per month that are free */
  free?: number;
  stateful?: boolean;
}

export const PRICE_TABLE: Record<string, Sku> = {
  'vm.small': { label: 'מכונה וירטואלית קטנה (2 vCPU, 8 GB)', unit: 'hour', price: 0.05, category: 'compute', discountable: true },
  'vm.medium': { label: 'מכונה וירטואלית בינונית (4 vCPU, 16 GB)', unit: 'hour', price: 0.1, category: 'compute', discountable: true },
  'vm.large': { label: 'מכונה וירטואלית גדולה (16 vCPU, 64 GB)', unit: 'hour', price: 0.4, category: 'compute', discountable: true },
  'k8s.control-plane': { label: 'מישור בקרה של Kubernetes מנוהל', unit: 'hour', price: 0.1, category: 'compute' },
  'db.medium': { label: 'מסד נתונים מנוהל (4 vCPU)', unit: 'hour', price: 0.2, category: 'data', discountable: true, stateful: true },
  'dbu.jobs': { label: 'יחידת חישוב של פלטפורמת נתונים (jobs)', unit: 'hour', price: 0.15, category: 'data' },
  'dbu.sql': { label: 'יחידת חישוב של פלטפורמת נתונים (SQL)', unit: 'hour', price: 0.55, category: 'data' },
  'storage.hot': { label: 'אחסון אובייקטים חם', unit: 'gb-month', price: 0.02, category: 'storage', stateful: true },
  'storage.cool': { label: 'אחסון אובייקטים קר', unit: 'gb-month', price: 0.01, category: 'storage', stateful: true },
  'storage.archive': { label: 'אחסון ארכיון', unit: 'gb-month', price: 0.002, category: 'storage', stateful: true },
  'disk.ssd': { label: 'דיסק SSD מחובר למכונה', unit: 'gb-month', price: 0.1, category: 'storage', stateful: true },
  egress: { label: 'תעבורה יוצאת לאינטרנט', unit: 'gb', price: 0.09, category: 'network', free: 100 },
  'nat.gateway': { label: 'שער NAT', unit: 'hour', price: 0.045, category: 'network' },
  'nat.data': { label: 'עיבוד נתונים בשער NAT', unit: 'gb', price: 0.045, category: 'network' },
  'lb.standard': { label: 'מאזן עומסים', unit: 'hour', price: 0.025, category: 'network' },
  'functions.requests': { label: 'הרצות של פונקציות ללא שרת (מיליון)', unit: 'million', price: 0.2, category: 'compute', free: 1 },
  'logs.ingest': { label: 'קליטת לוגים', unit: 'gb', price: 0.5, category: 'ops', free: 5 },
  'monitor.metrics': { label: 'מדדי ניטור מותאמים', unit: 'million', price: 0.3, category: 'ops' },
};

export type Pricing = 'on-demand' | 'reserved-1y' | 'reserved-3y' | 'spot';
export const PRICING_FACTOR: Record<Pricing, number> = { 'on-demand': 1, 'reserved-1y': 0.65, 'reserved-3y': 0.5, spot: 0.3 };
export const HOURS_PER_MONTH = 730;

const round = (n: number) => Math.round(n * 100) / 100;

export function analyzeCost(session: CloudSession): Analysis {
  const findings: Finding[] = [];
  const file = session.setup.files.find((f) => !f.readonly) ?? session.setup.files[0];
  const name = file?.name ?? 'estimate.json';
  const rows: Extract<Analysis['view'], { kind: 'cost' }>['rows'] = [];
  const empty = (): Analysis => ({ kind: 'cost', parsed: false, findings, facts: {}, view: { kind: 'cost', rows, total: 0, budget: session.setup.budget_usd ?? null } });
  let doc: unknown;
  try {
    doc = JSON.parse(session.files[name] ?? file?.content ?? '');
  } catch (e) {
    findings.push(finding('cost-invalid-json', 'error', `הקובץ ${name} אינו JSON תקין: ${(e as Error).message}`, { file: name }));
    return empty();
  }
  if (!isObject(doc) || !Array.isArray(doc.items)) {
    findings.push(finding('cost-invalid-json', 'error', 'המבנה צריך להיות {"items": [{"sku": ..., ...}]}', { file: name }));
    return empty();
  }
  const budget = session.setup.budget_usd ?? (typeof doc.budget_usd === 'number' ? doc.budget_usd : null);
  const byCategory: Record<string, number> = {};
  const perSku: Record<string, number> = {};
  const qtyBy: Record<string, number> = {};
  const gbBy: Record<string, number> = {};
  let minHours: number | null = null;
  let total = 0;
  let ok = true;
  (doc.items as unknown[]).forEach((raw, i) => {
    if (!isObject(raw) || typeof raw.sku !== 'string') {
      findings.push(finding('cost-invalid-item', 'error', `פריט #${i + 1} חייב שדה sku`, { file: name }));
      ok = false;
      return;
    }
    const sku = PRICE_TABLE[raw.sku];
    if (!sku) {
      findings.push(finding('cost-unknown-sku', 'error', `ה-SKU "${raw.sku}" לא קיים במחירון. הקיימים: ${Object.keys(PRICE_TABLE).join(', ')}`, { file: name, subject: raw.sku }));
      ok = false;
      return;
    }
    const qty = typeof raw.qty === 'number' ? raw.qty : 1;
    const pricing = (typeof raw.pricing === 'string' ? raw.pricing : 'on-demand') as Pricing;
    if (!(pricing in PRICING_FACTOR)) {
      findings.push(finding('cost-invalid-item', 'error', `מודל תמחור לא מוכר "${pricing}" ב-${raw.sku}. האפשרויות: ${Object.keys(PRICING_FACTOR).join(', ')}`, { file: name, subject: raw.sku }));
      ok = false;
      return;
    }
    if (pricing !== 'on-demand' && !sku.discountable) {
      findings.push(finding('cost-no-discount', 'medium', `ל-${raw.sku} אין תמחור ${pricing} במחירון`, { file: name, subject: raw.sku }));
    }
    const hours = typeof raw.hours === 'number' ? raw.hours : HOURS_PER_MONTH;
    // a commitment is paid for every hour of the month, used or not
    const committed = sku.discountable && (pricing === 'reserved-1y' || pricing === 'reserved-3y');
    const amount = sku.unit === 'hour' ? (committed ? Math.max(hours, HOURS_PER_MONTH) : hours) : sku.unit === 'month' ? 1 : typeof raw.gb === 'number' ? raw.gb : typeof raw.million === 'number' ? raw.million : 0;
    const factor = sku.discountable && pricing !== 'on-demand' ? PRICING_FACTOR[pricing] : 1;
    const billable = Math.max(0, amount - (sku.free ?? 0));
    const monthly = round(billable * sku.price * factor * qty);
    total += monthly;
    byCategory[sku.category] = round((byCategory[sku.category] ?? 0) + monthly);
    perSku[raw.sku] = round((perSku[raw.sku] ?? 0) + monthly);
    qtyBy[raw.sku] = (qtyBy[raw.sku] ?? 0) + qty;
    if (sku.unit === 'hour') minHours = minHours === null ? hours : Math.min(minHours, hours);
    if (sku.unit === 'gb-month') gbBy[raw.sku] = (gbBy[raw.sku] ?? 0) + amount * qty;
    rows.push({ sku: raw.sku, label: sku.label, qty, unit: sku.unit, amount, pricing, monthly });
    const tags = isObject(raw.tags) ? raw.tags : {};
    if (!('owner' in tags) && session.setup.required_tags?.includes('owner')) findings.push(finding('cost-missing-owner-tag', 'medium', `לפריט ${raw.sku} אין תג owner, ואי אפשר לשייך את העלות לצוות`, { file: name, subject: raw.sku }));
    if (raw.env === 'dev' && sku.unit === 'hour' && sku.discountable && hours >= 700) findings.push(finding('cost-always-on-dev', 'medium', `${raw.sku} בסביבת dev רץ ${hours} שעות בחודש. כיבוי בערבים ובסופי שבוע חוסך כ-70%`, { file: name, subject: raw.sku }));
    if (pricing === 'spot' && sku.stateful) findings.push(finding('cost-spot-stateful', 'high', `${raw.sku} שומר מצב ולא מתאים ל-Spot, כי המכונה יכולה להיעלם בכל רגע`, { file: name, subject: raw.sku }));
    if (pricing === 'spot' && raw.workload === 'stateful') findings.push(finding('cost-spot-stateful', 'high', `עומס עבודה עם מצב לא מתאים ל-Spot, כי המכונה יכולה להיעלם בכל רגע`, { file: name, subject: raw.sku }));
    if ((pricing === 'reserved-1y' || pricing === 'reserved-3y') && raw.env === 'dev') findings.push(finding('cost-reserved-dev', 'low', `התחייבות שנתית על ${raw.sku} בסביבת dev: אם הסביבה תיסגר, משלמים על מה שלא משתמשים`, { file: name, subject: raw.sku }));
  });
  total = round(total);
  if (budget !== null && total > budget) findings.push(finding('cost-over-budget', 'high', `העלות החודשית $${total} גבוהה מהתקציב $${budget}`, { file: name }));
  const egress = perSku['egress'] ?? 0;
  if (total > 0 && egress / total > 0.3) findings.push(finding('cost-egress-heavy', 'medium', `תעבורה יוצאת היא ${Math.round((egress / total) * 100)}% מהחשבון. כדאי לקרב את הצרכן לנתונים או להוסיף מטמון`, { file: name }));
  return {
    kind: 'cost',
    parsed: ok,
    findings,
    facts: { total, budget, byCategory, perSku, qty: qtyBy, gb: gbBy, gbTotal: Object.values(gbBy).reduce((a, b) => a + b, 0), minHours, itemCount: rows.length, underBudget: budget === null ? null : total <= budget },
    view: { kind: 'cost', rows, total, budget },
  };
}
