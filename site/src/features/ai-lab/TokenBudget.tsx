import { useId, useState } from 'react';
import { Ltr, SegmentedControl, Switch, cn } from '@/ui';
import { MODELS, PRICES, cost, usd, type Usage } from './cost';

/* Widget `ai-token-budget`: what one workload costs, and which part of it is the money. */

const SLIDERS = [
  { key: 'inputTokens', label: 'טוקנים בקלט לקריאה', min: 500, max: 200_000, step: 500 },
  { key: 'outputTokens', label: 'טוקנים בפלט לקריאה', min: 100, max: 32_000, step: 100 },
  { key: 'calls', label: 'מספר קריאות', min: 1, max: 1000, step: 1 },
  { key: 'cacheShare', label: 'אחוז מהקלט שנקרא מהמטמון', min: 0, max: 1, step: 0.05 },
] as const;

export default function TokenBudget() {
  const id = useId();
  const [u, setU] = useState<Usage>({ model: 'claude-sonnet-5-6', inputTokens: 30_000, outputTokens: 2000, calls: 20, cacheShare: 0, batch: false });
  const set = <K extends keyof Usage>(key: K, value: Usage[K]) => setU((prev) => ({ ...prev, [key]: value }));
  const r = cost(u);
  const parts = [
    { label: 'קלט חדש', value: r.input, bar: 'bg-line-core' },
    { label: 'קריאה מהמטמון', value: r.cache, bar: 'bg-line-cloud' },
    { label: 'פלט', value: r.output, bar: 'bg-line-sql' },
  ];
  const show = (key: (typeof SLIDERS)[number]['key']) => (key === 'cacheShare' ? `${Math.round(u.cacheShare * 100)}%` : u[key].toLocaleString('en-US'));
  return (
    <div className="grid gap-3.5 rounded-lg border border-bd bg-s1 p-3.5" data-testid="ai-token-budget">
      <SegmentedControl label="מודל" value={u.model} onValueChange={(v) => set('model', v)} items={MODELS.map((m) => ({ value: m.id, label: <Ltr>{m.name}</Ltr> }))} />
      <div className="grid gap-3 sm:grid-cols-2">
        {SLIDERS.map((s) => (
          <label key={s.key} className="grid gap-1.5">
            <span className="font-semibold">
              {s.label}: <Ltr>{show(s.key)}</Ltr>
            </span>
            <input type="range" min={s.min} max={s.max} step={s.step} value={u[s.key]} onChange={(e) => set(s.key, Number(e.target.value))} className="w-full accent-pri" />
          </label>
        ))}
      </div>
      <div className="flex min-h-touch items-center gap-2.5">
        <Switch checked={u.batch} onCheckedChange={(v) => set('batch', v)} aria-labelledby={`${id}-batch`} />
        <span id={`${id}-batch`}>עבודה באצווה (לא דחוף, חצי מחיר)</span>
      </div>
      <div className="grid gap-2" role="status" aria-live="polite">
        <div>
          <span className="block text-sm text-t2">עלות משוערת</span>
          <b className="text-2xl">
            <Ltr>{usd(r.total)}</Ltr>
          </b>{' '}
          <span className="text-sm text-t2">
            לקריאה: <Ltr>{usd(r.perCall)}</Ltr>
          </span>
        </div>
        <ul className="m-0 grid list-none gap-2 p-0">
          {parts.map((p) => {
            const pct = r.total ? Math.round((p.value / r.total) * 100) : 0;
            return (
              <li key={p.label} className="grid gap-1">
                <span className="flex justify-between gap-2 text-sm">
                  <span>{p.label}</span>
                  <Ltr>
                    {usd(p.value)} · {pct}%
                  </Ltr>
                </span>
                <span className="block h-2 overflow-hidden rounded-full bg-fill" aria-hidden="true">
                  <span className={cn('block h-full', p.bar)} style={{ inlineSize: `${pct}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="m-0 text-sm text-t2">
        מחירוני <Ltr>Claude API</Ltr> לפי תאריך <Ltr>{PRICES.verified}</Ltr>. כתיבה למטמון (פי <Ltr>1.25</Ltr> ממחיר הקלט) לא נכללת. מנוי חודשי נמדד אחרת: במגבלות שימוש ולא בדולרים.
      </p>
    </div>
  );
}
