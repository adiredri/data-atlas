import { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { AppLink, Avatar, Button, Chip, IsoNode, Ltr } from '@/ui';
import { cn } from '@/ui/cn';
import { AnswerRecorder } from './AnswerRecorder';
import { Panel } from '@/features/progress/Frame';
import type { BankQuestion, Round } from '@/features/progress/lib/types';
import { scoreAnswer } from '@/features/progress/lib/mock';

const DRAFT_KEY = 'atlas.iqdraft.v1';
const readDraft = (id: string): string => {
  try {
    return (JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Record<string, string>)[id] ?? '';
  } catch {
    return '';
  }
};
const writeDraft = (id: string, text: string) => {
  try {
    const all = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Record<string, string>;
    if (text) all[id] = text.slice(0, 4000);
    else delete all[id];
    localStorage.setItem(DRAFT_KEY, JSON.stringify(all));
  } catch {
    /* private mode: the draft lives for this visit */
  }
};

export const LEVEL_LABEL = ['', 'בסיסי', 'בינוני', 'מתקדם', 'בכיר', 'ארכיטקט'] as const;

/**
 * One interview question to practise: write the answer (the draft is kept, so a refresh loses nothing), open the model
 * answer, tick the rubric lines that the answer covered, and finish with the score. The caller decides what finishing does.
 */
export function QuestionView({
  q,
  round,
  doneLabel,
  onDone,
  extra,
  desktop = false,
}: {
  q: BankQuestion;
  round?: Round;
  doneLabel: string;
  onDone: (result: { percent: number; ticked: number }) => void;
  /** rendered after the rubric, given the answer text (the mock interview adds the tutor here) */
  extra?: (answer: string) => React.ReactNode;
  /** inside the interview window (round 4): no card of its own, the interviewer asks, and the answer can be spoken */
  desktop?: boolean;
}) {
  const [text, setText] = useState(() => readDraft(q.id));
  const [shown, setShown] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  useEffect(() => writeDraft(q.id, text), [q.id, text]);
  const percent = scoreAnswer(ticked.length, q.rubric.length);
  const Wrap = desktop ? 'div' : Panel;
  return (
    // a reading-width column (72ch) in the middle of the card, and three clearly separate zones once the answer is open:
    // my answer, the self-check (model answer and checklist), and the save (round 3, Z3)
    <Wrap className={cn('mx-auto grid w-full max-w-prose gap-4', desktop && 'content-start p-1')}>
      {desktop ? (
        <div className="flex items-start gap-3">
          <Avatar name="מראיין" size="lg" />
          <div className="grid min-w-0 flex-1 gap-1.5">
            <span className="text-sm text-t2">המראיין שואל</span>
            <div className="grid gap-2 rounded-xl rounded-ss-sm bg-fill-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                {round && <Chip>{round.he}</Chip>}
                <Chip tone="level">{LEVEL_LABEL[q.level]}</Chip>
              </div>
              <h2 className="m-0 text-lg font-semibold leading-snug">
                <IsoNode>{q.q}</IsoNode>
              </h2>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {round && <Chip>{round.he}</Chip>}
            <Chip tone="level">{LEVEL_LABEL[q.level]}</Chip>
          </div>
          <h2 className="text-lg font-semibold leading-snug">
            <IsoNode>{q.q}</IsoNode>
          </h2>
        </>
      )}
      <div className="grid gap-1.5">
        <label htmlFor={`ans-${q.id}`} className="text-sm font-semibold">
          התשובה שלי
        </label>
        <textarea
          id={`ans-${q.id}`}
          value={text}
          rows={6}
          maxLength={4000}
          onChange={(e) => setText(e.target.value)}
          placeholder="כתבו את התשובה כמו שהייתם עונים בראיון, או ענו בקול ופתחו את התשובה לדוגמה."
          className="min-h-32 w-full rounded-md border border-bd bg-s2 p-3 text-base leading-relaxed text-t1 placeholder:text-t3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pri"
        />
        {desktop && <AnswerRecorder key={q.id} />}
      </div>
      {!shown ? (
        <div>
          <Button variant="secondary" onClick={() => setShown(true)} icon={<Eye className="size-4" aria-hidden="true" />}>
            הצג תשובה לדוגמה
          </Button>
        </div>
      ) : (
        <>
          <section aria-label="תשובה לדוגמה" className="grid gap-1.5 border-t border-bd pt-4">
            <h3 className="text-sm font-semibold">תשובה לדוגמה</h3>
            <p className="whitespace-pre-line rounded-md bg-s2 p-3.5 text-base leading-relaxed">
              <IsoNode>{q.model_answer}</IsoNode>
            </p>
          </section>
          <section aria-label="בדיקה עצמית" className="grid gap-2 border-t border-bd pt-4">
            <fieldset className="grid gap-1 border-0 p-0">
              <legend className="mb-1.5 text-sm font-semibold">מה כיסיתי בתשובה? סמנו בכנות</legend>
              {q.rubric.map((r, i) => (
                <label key={i} className="flex min-h-touch items-start gap-2.5 rounded-md px-1 py-1.5 text-base leading-snug lg:min-h-0">
                  <input type="checkbox" className="mt-1 size-4.5 shrink-0" checked={ticked.includes(i)} onChange={() => setTicked((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]))} />
                  <span>
                    <IsoNode>{r}</IsoNode>
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="text-sm font-semibold" aria-live="polite">
              כיסיתם {ticked.length} מתוך {q.rubric.length} ({percent}%)
            </p>
            {q.follow_ups && q.follow_ups.length > 0 && (
              <div className="grid gap-1">
                <h3 className="text-sm font-semibold">שאלות המשך שהמראיין עשוי לשאול</h3>
                <ul className="m-0 grid gap-1 ps-5 text-base">
                  {q.follow_ups.map((f, i) => (
                    <li key={i}>
                      <IsoNode>{f}</IsoNode>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {(q.terms ?? []).map((t) => (
                <AppLink key={t} to={`/term/${t}`} className="font-semibold text-pri-ink">
                  <Ltr>{t}</Ltr>
                </AppLink>
              ))}
              {(q.code_refs ?? []).map((c) => (
                <a key={`${c.path}:${c.symbol}`} href={c.url} target="_blank" rel="noreferrer" className="font-semibold text-pri-ink">
                  <Ltr>{c.path.split('/').pop()}</Ltr>
                </a>
              ))}
            </div>
          </section>
          <section aria-label="שמירה" className="grid gap-3 border-t border-bd pt-4">
            {extra?.(text)}
            <div>
              <Button onClick={() => onDone({ percent, ticked: ticked.length })}>{doneLabel}</Button>
            </div>
          </section>
        </>
      )}
    </Wrap>
  );
}
