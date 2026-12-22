import type { ReactNode } from 'react';
import { Badge, Chip, ProgressBar, type Tone } from '@/ui';
import type { Analysis, Finding, Severity, View } from '@/engines/cloud/types';

const SEVERITY_HE: Record<Severity, string> = {
  error: 'שגיאה',
  critical: 'קריטי',
  high: 'גבוה',
  medium: 'בינוני',
  low: 'נמוך',
  info: 'מידע',
};
const SEVERITY_TONE: Record<Severity, Tone> = {
  error: 'bad',
  critical: 'bad',
  high: 'bad',
  medium: 'warn',
  low: 'neutral',
  info: 'neutral',
};

const DECISION_HE = {
  allow: 'מותר',
  'explicit-deny': 'נדחה במפורש',
  'implicit-deny': 'נדחה כברירת מחדל',
} as const;
const DECISION_TONE: Record<string, Tone> = {
  allow: 'ok',
  'explicit-deny': 'bad',
  'implicit-deny': 'warn',
};
const ACTION_HE = {
  create: 'ייווצר',
  update: 'ישתנה',
  replace: 'יוחלף',
  destroy: 'יימחק',
  none: 'ללא שינוי',
} as const;
const ACTION_TONE: Record<string, Tone> = {
  create: 'ok',
  update: 'warn',
  replace: 'bad',
  destroy: 'bad',
  none: 'neutral',
};
const ACTION_MARK = {
  create: '+',
  update: '~',
  replace: '-/+',
  destroy: '-',
  none: ' ',
} as const;

const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Table({ head, children, label }: { head: string[]; children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap border-b border-bd px-2 py-1.5 text-start text-xs font-semibold text-t2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const Td = ({ children, mono, className }: { children: ReactNode; mono?: boolean; className?: string }) => (
  <td className={`border-b border-bd px-2 py-1.5 align-top ${mono ? 'font-mono text-xs' : ''} ${className ?? ''}`}>{children}</td>
);
const Ltr = ({ children }: { children: ReactNode }) => (
  <bdi dir="ltr" className="font-mono text-xs">
    {children}
  </bdi>
);

/** What the learner sees for each kind of simulator: the decision table, subnet table, bill, plan, objects or job graph. */
export function CloudView({ view }: { view: View }) {
  switch (view.kind) {
    case 'iam':
      // a list, not a table: five columns do not fit beside the editor, and the reason is the part that got cut
      return (
        <div role="region" aria-label="החלטות הרשאה">
        <ul className="m-0 grid list-none divide-y divide-bd p-0 text-sm">
          {view.rows.map((r) => (
            <li key={r.id} className="grid min-w-0 gap-1 py-2 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <b>{r.id}</b> {r.label_he}
                </span>
                <Chip tone={DECISION_TONE[r.decision] ?? 'neutral'}>{DECISION_HE[r.decision]}</Chip>
              </div>
              <div className="flex flex-wrap gap-x-3 [overflow-wrap:anywhere]">
                <Ltr>{r.action}</Ltr>
                <Ltr>{r.resource}</Ltr>
              </div>
              <span className="text-t2">{r.why_he}</span>
            </li>
          ))}
        </ul>
        </div>
      );
    case 'cidr':
      return (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>רשת: {view.vnet ? <Ltr>{view.vnet}</Ltr> : '-'}</span>
            <span className="text-t2">· ניצול {view.used_pct}%</span>
          </div>
          <ProgressBar value={Math.min(100, Math.round(view.used_pct))} label="ניצול הרשת" />
          <Table label="תתי-רשתות" head={['שם', 'CIDR', 'טווח', 'כתובות', 'שמישות', 'נדרשות']}>
            {view.rows.map((r, i) => (
              <tr key={`${r.name}-${r.cidr}-${i}`}>
                <Td>
                  {r.name} {!r.ok && <Badge tone="bad">בעיה</Badge>}
                </Td>
                <Td mono>
                  <bdi dir="ltr">{r.cidr}</bdi>
                </Td>
                <Td mono>
                  <bdi dir="ltr">
                    {r.first} - {r.last}
                  </bdi>
                </Td>
                <Td>{r.total}</Td>
                <Td>{r.usable}</Td>
                <Td>{r.needed ?? '-'}</Td>
              </tr>
            ))}
          </Table>
        </div>
      );
    case 'cost':
      return (
        <div className="grid gap-2">
          <p className="m-0 rounded-md border border-bd bg-s2 p-2 text-xs text-t2">המחירים כאן להמחשה בלבד. הם לא מחירון אמיתי של אף ספק, ובמציאות בודקים במחשבון הרשמי.</p>
          <Table label="חישוב עלות חודשית" head={['פריט', 'כמות', 'תמחור', 'לחודש']}>
            {view.rows.map((r, i) => (
              <tr key={`${r.sku}-${i}`}>
                <Td>
                  {r.label}{' '}
                  <span className="text-t2">
                    (<Ltr>{r.sku}</Ltr>)
                  </span>
                </Td>
                <Td>
                  {r.qty} {r.unit}
                </Td>
                <Td>{r.pricing}</Td>
                <Td>{usd(r.monthly)}</Td>
              </tr>
            ))}
          </Table>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <b>סה"כ: {usd(view.total)}</b>
            {view.budget !== null && (
              <Chip tone={view.total <= view.budget ? 'ok' : 'bad'}>{view.total <= view.budget ? `בתוך התקציב (${usd(view.budget)})` : `חורג מהתקציב (${usd(view.budget)})`}</Chip>
            )}
          </div>
        </div>
      );
    case 'iac':
      return view.plan.length === 0 ? (
        <p className="m-0 text-sm text-t2">אין משאבים בקוד, או שהקובץ לא נקרא.</p>
      ) : (
        <div className="grid gap-2">
          <ul className="m-0 grid list-none gap-1.5 p-0" aria-label="תוכנית השינויים">
            {view.plan.map((p) => (
              <li key={p.address} className="flex flex-wrap items-baseline gap-2 text-sm">
                <Chip tone={ACTION_TONE[p.action] ?? 'neutral'}>
                  <bdi dir="ltr">{ACTION_MARK[p.action]}</bdi> {ACTION_HE[p.action]}
                </Chip>
                <Ltr>{p.address}</Ltr>
                {p.changes.length > 0 && <span className="text-t2">{p.changes.join(' · ')}</span>}
              </li>
            ))}
          </ul>
          <p className="m-0 text-sm font-semibold">
            <bdi dir="ltr">{view.summary}</bdi>
          </p>
        </div>
      );
    case 'k8s':
      return view.objects.length === 0 ? (
        <p className="m-0 text-sm text-t2">לא נמצאו אובייקטים.</p>
      ) : (
        <Table label="אובייקטים במניפסט" head={['אובייקט', 'סוג', 'הערות']}>
          {view.objects.map((o, i) => (
            <tr key={`${o.ref}-${i}`}>
              <Td mono>
                <bdi dir="ltr">{o.name}</bdi>
              </Td>
              <Td>{o.kind}</Td>
              <Td className="text-t2">{o.notes.join(' · ') || '-'}</Td>
            </tr>
          ))}
        </Table>
      );
    case 'ci':
      return view.jobs.length === 0 ? (
        <p className="m-0 text-sm text-t2">לא נמצאו jobs.</p>
      ) : (
        <div className="grid gap-2">
          <p className="m-0 text-sm">
            סדר ההרצה:{' '}
            {view.order.length
              ? view.order.map((id, i) => (
                  <span key={id}>
                    {i > 0 && ' ← '}
                    <Ltr>{id}</Ltr>
                  </span>
                ))
              : 'לא ניתן לחשב (מעגל תלויות?)'}
          </p>
          <Table label="jobs בצינור" head={['job', 'תלוי ב-', 'שלבים', 'רץ על']}>
            {view.jobs.map((j) => (
              <tr key={j.id}>
                <Td mono>
                  <bdi dir="ltr">{j.id}</bdi>
                </Td>
                <Td mono>
                  <bdi dir="ltr">{j.needs.join(', ') || '-'}</bdi>
                </Td>
                <Td>{j.steps}</Td>
                <Td mono>
                  <bdi dir="ltr">{j.runsOn}</bdi>
                </Td>
              </tr>
            ))}
          </Table>
        </div>
      );
  }
}

const ORDER: Severity[] = ['error', 'critical', 'high', 'medium', 'low', 'info'];

/** The findings of the simulator's rules, worst first. */
export function FindingsList({ findings }: { findings: Finding[] }) {
  if (findings.length === 0) return <p className="m-0 text-sm text-ok-ink">לא נמצאו ממצאים.</p>;
  const sorted = [...findings].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  return (
    <ul className="m-0 grid list-none gap-2 p-0" aria-label="ממצאים">
      {sorted.map((f, i) => (
        <li key={`${f.rule}-${i}`} className="flex flex-wrap items-start gap-2 text-sm">
          <Chip tone={SEVERITY_TONE[f.severity]}>{SEVERITY_HE[f.severity]}</Chip>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {f.message_he}
            <span className="ms-2 text-xs text-t2">
              <bdi dir="ltr">{f.rule}</bdi>
              {f.file ? (
                <>
                  {' '}
                  ·{' '}
                  <bdi dir="ltr">
                    {f.file}
                    {f.line ? `:${f.line}` : ''}
                  </bdi>
                </>
              ) : null}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export const analysisSummary = (a: Analysis): string => {
  const bad = a.findings.filter((f) => ['error', 'critical', 'high'].includes(f.severity)).length;
  return `${a.findings.length} ממצאים${bad ? `, מהם ${bad} חמורים` : ''}`;
};
