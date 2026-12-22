import { useId, useState } from 'react';
import { Button, Chip, Ltr, type Tone } from '@/ui';
import { EMPTY, EXAMPLES, FIELDS, FIELD_HINT, FIELD_LABEL, checkBrief, type Brief, type Level } from './brief';

/* Widget `ai-task-brief`: build a brief from its parts, or repair a bad one. The check is local rules only. */

const TONE: Record<Level, Tone> = { ok: 'ok', weak: 'warn', missing: 'bad' };

export default function TaskBrief() {
  const id = useId();
  const [brief, setBrief] = useState<Brief>(EMPTY);
  const [exampleId, setExampleId] = useState<string | null>(null);
  const example = EXAMPLES.find((e) => e.id === exampleId);
  const findings = checkBrief(brief);
  const good = findings.filter((f) => f.level === 'ok').length;
  const load = (next: Brief, from: string | null) => {
    setBrief(next);
    setExampleId(from);
  };
  return (
    <div className="grid gap-3.5 rounded-lg border border-bd bg-s1 p-3.5" data-testid="ai-task-brief">
      <div className="grid gap-1.5">
        <span className="font-semibold">תקנו תדריך גרוע:</span>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <Button key={e.id} size="sm" variant="outline" aria-pressed={exampleId === e.id} onClick={() => load(e.bad, e.id)}>
              {e.title}
            </Button>
          ))}
          <Button size="sm" variant="quiet" onClick={() => load(EMPTY, null)}>
            תדריך ריק
          </Button>
        </div>
      </div>
      {FIELDS.map((field) => {
        const f = findings.find((x) => x.field === field)!;
        return (
          <div key={field} className="grid gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={`${id}-${field}`} className="font-semibold">
                {FIELD_LABEL[field]}
              </label>
              <Chip mark tone={TONE[f.level]}>
                {f.note}
              </Chip>
            </div>
            <textarea
              id={`${id}-${field}`}
              rows={2}
              dir="auto"
              placeholder={FIELD_HINT[field]}
              value={brief[field]}
              onChange={(e) => setBrief((prev) => ({ ...prev, [field]: e.target.value }))}
              className="w-full rounded-sm border border-bd bg-bg p-2.5 text-base"
            />
          </div>
        );
      })}
      <p className="m-0 font-semibold" role="status" aria-live="polite">
        <Ltr>
          {good}/{FIELDS.length}
        </Ltr>{' '}
        חלקים מוכנים
      </p>
      {example && (
        <details className="rounded-md border border-bd p-2.5">
          <summary className="cursor-pointer font-semibold text-pri-ink">תשובה לדוגמה</summary>
          <dl className="m-0 mt-2 grid gap-2">
            {FIELDS.map((field) => (
              <div key={field}>
                <dt className="text-sm font-semibold text-t2">{FIELD_LABEL[field]}</dt>
                <dd className="m-0" dir="auto">
                  {example.good[field]}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <p className="m-0 text-sm text-t2">הבדיקה פועלת במכשיר לפי כללים פשוטים. היא מוצאת חלקים חסרים, ולא יודעת אם מה שכתבתם נכון.</p>
    </div>
  );
}
