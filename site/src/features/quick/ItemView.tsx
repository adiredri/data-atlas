import { useState } from 'react';
import { AppLink, Button, IsoNode, QuizOption, cn, highlight, type CodeLang, type QuizState } from '@/ui';
import { TOKEN_CLASS } from '@/ui/highlight';
import { Actions } from './Actions';
import { recordBug, recordCard, recordChoice, recordInterview, recordTerm } from './record';
import type { Item, Option } from './round';

const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה'];

interface Props {
  item: Item;
  /** true right, false wrong, null when there is nothing to score */
  onAnswer: (result: boolean | null) => void;
  onNext: () => void;
  last: boolean;
}

export function ItemView({ item, onAnswer, onNext, last }: Props) {
  const next = last ? 'לסיכום' : 'הבאה';
  switch (item.kind) {
    case 'choice':
      return (
        <Choice
          question={item.question}
          options={item.options}
          more={`/lesson/${item.lessonId}`}
          next={next}
          onNext={onNext}
          onPick={(i) => (recordChoice(item, i), onAnswer(item.options[i]!.correct))}
        />
      );
    case 'term':
      return (
        <Choice
          question="איזה מונח זה?"
          text={item.definition}
          options={item.options}
          more={`/term/${item.termId}`}
          next={next}
          onNext={onNext}
          onPick={(i) => {
            const right = item.options[i]!.correct;
            recordTerm(item, right);
            onAnswer(right);
          }}
        />
      );
    case 'card':
      return (
        <Reveal
          front={item.front}
          sub={item.sub}
          back={item.back}
          more={item.link?.to}
          next={next}
          onNext={onNext}
          onGrade={(ok) => (recordCard(item, ok), onAnswer(ok))}
        />
      );
    case 'interview':
      return (
        <Reveal
          front={item.question}
          back={item.answer}
          more={`/interview/q/${item.questionId}`}
          next={next}
          onNext={onNext}
          onGrade={(ok) => (recordInterview(item, ok), onAnswer(ok))}
        />
      );
    case 'bug':
      return <Bug item={item} next={next} onNext={onNext} onAnswer={onAnswer} />;
    case 'exercise':
      return (
        <div className="grid gap-3">
          <h2 className="m-0 text-xl font-bold">
            <IsoNode>{item.title}</IsoNode>
          </h2>
          <p className="m-0 text-t2">תרגיל שעוד לא פתרתם. הוא נפתח בזירה, והסבב ימשיך כשתחזרו.</p>
          <Actions>
            <AppLink to={`/arena/${item.problemId}`} onClick={() => onAnswer(null)} className="grid flex-1 no-underline">
              <Button tabIndex={-1} variant="secondary">
                לפתוח את התרגיל
              </Button>
            </AppLink>
            <Button className="flex-1" onClick={() => (onAnswer(null), onNext())}>
              {next}
            </Button>
          </Actions>
        </div>
      );
  }
}

function More({ to }: { to?: string }) {
  if (!to) return null;
  return (
    <AppLink to={to} className="grid flex-none no-underline">
      <Button tabIndex={-1} variant="secondary">
        להסבר מלא
      </Button>
    </AppLink>
  );
}

function Choice({ question, text, options, more, next, onPick, onNext }: { question: string; text?: string; options: Option[]; more: string; next: string; onPick: (i: number) => void; onNext: () => void }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const state = (i: number): QuizState => {
    if (chosen === null) return 'idle';
    if (options[i]!.correct) return 'correct';
    return i === chosen ? 'wrong' : 'idle';
  };
  return (
    <div className="grid gap-3">
      <h2 className="m-0 text-lg font-bold leading-snug [overflow-wrap:anywhere]">
        <IsoNode>{question}</IsoNode>
      </h2>
      {text && (
        <p data-no-terms={chosen === null ? '' : undefined} className="m-0 rounded-xl border border-bd bg-s1 p-3">
          <IsoNode>{text}</IsoNode>
        </p>
      )}
      <div role="radiogroup" aria-label="התשובות" className="grid gap-2">
        {options.map((o, i) => (
          <QuizOption
            key={i}
            letter={LETTERS[i] ?? String(i + 1)}
            state={state(i)}
            disabled={chosen !== null}
            explanation={chosen !== null && (i === chosen || o.correct) ? o.explain : undefined}
            onSelect={() => (setChosen(i), onPick(i))}
          >
            {o.text}
          </QuizOption>
        ))}
      </div>
      {chosen !== null && (
        <Actions>
          <More to={more} />
          <Button className="flex-1" onClick={onNext}>
            {next}
          </Button>
        </Actions>
      )}
    </div>
  );
}

function Reveal({ front, sub, back, more, next, onGrade, onNext }: { front: string; sub?: string; back: string; more?: string; next: string; onGrade: (ok: boolean) => void; onNext: () => void }) {
  const [shown, setShown] = useState(false);
  const [graded, setGraded] = useState(false);
  const grade = (ok: boolean) => {
    onGrade(ok);
    setGraded(true);
  };
  return (
    <div className="grid gap-3">
      <div data-no-terms={shown ? undefined : ''} className="grid gap-2 text-center">
        <h2 className="m-0 text-xl font-bold leading-snug">
          <IsoNode>{front}</IsoNode>
        </h2>
        {sub && (
          <p className="m-0 text-t2">
            <IsoNode>{sub}</IsoNode>
          </p>
        )}
      </div>
      {shown ? (
        <p className="m-0 whitespace-pre-line rounded-xl border border-bd bg-s1 p-3">
          <IsoNode>{back}</IsoNode>
        </p>
      ) : (
        <p className="m-0 text-center text-sm text-t2">ענו לעצמכם, ואז פתחו את התשובה.</p>
      )}
      <Actions>
        {!shown ? (
          <Button className="flex-1" onClick={() => setShown(true)}>
            להציג תשובה
          </Button>
        ) : !graded ? (
          <>
            <Button variant="secondary" className="flex-1" onClick={() => grade(false)}>
              לא ידעתי
            </Button>
            <Button className="flex-1" onClick={() => grade(true)}>
              ידעתי
            </Button>
          </>
        ) : (
          <>
            <More to={more} />
            <Button className="flex-1" onClick={onNext}>
              {next}
            </Button>
          </>
        )}
      </Actions>
    </div>
  );
}

function Bug({ item, next, onNext, onAnswer }: { item: Extract<Item, { kind: 'bug' }> } & Pick<Props, 'onNext' | 'onAnswer'> & { next: string }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [done, setDone] = useState<boolean | null>(null);
  const lang: CodeLang = item.language === 'sql' ? 'sql' : item.language === 'python' ? 'python' : 'text';
  const finish = (solved: boolean) => {
    recordBug(item, picked, solved);
    setDone(solved);
    onAnswer(solved);
  };
  const check = () => finish(picked.length === new Set(item.culprits).size && item.culprits.every((n) => picked.includes(n)));
  return (
    <div className="grid gap-3">
      <p className="m-0 text-t2">
        <IsoNode>{`מתוך השיעור "${item.title}". סמנו את השורה הבעייתית.`}</IsoNode>
      </p>
      <div dir="ltr" role="group" aria-label="הקוד השבור. בחרו שורות" className="overflow-x-auto rounded-lg border border-bd bg-code-bg font-mono text-sm leading-[1.6] text-code-t">
        {item.code.split('\n').map((line, i) => {
          const n = i + 1;
          const on = picked.includes(n);
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              disabled={done !== null}
              onClick={() => setPicked((cur) => (on ? cur.filter((x) => x !== n) : [...cur, n]))}
              className={cn('flex min-h-touch w-full min-w-max items-center gap-3 border-0 bg-transparent px-3 text-start font-mono text-code-t', on && 'bg-pri-s', done !== null && item.culprits.includes(n) && 'bg-bad-s')}
            >
              <span aria-hidden="true" className="w-6 shrink-0 select-none text-end text-code-mut">
                {n}
              </span>
              <span className="sr-only">שורה {n}: </span>
              <span className="whitespace-pre">
                {highlight(line || ' ', lang).map((t, k) => (
                  <span key={k} className={TOKEN_CLASS[t.kind]}>
                    {t.text}
                  </span>
                ))}
              </span>
              {done !== null && item.culprits.includes(n) && <span className="sr-only">, כאן הבאג</span>}
            </button>
          );
        })}
      </div>
      {done !== null && (
        <div role="status" className="grid gap-1 rounded-lg border border-bd bg-s1 p-3">
          <b>{done ? 'מצאתם!' : 'הבאג בשורות המסומנות'}</b>
          <p className="m-0">
            <IsoNode>{item.explanation}</IsoNode>
          </p>
        </div>
      )}
      <Actions>
        {done === null ? (
          <>
            <Button variant="secondary" className="flex-none" onClick={() => finish(false)}>
              להראות לי
            </Button>
            <Button className="flex-1" disabled={picked.length === 0} onClick={check}>
              לבדוק
            </Button>
          </>
        ) : (
          <>
            <More to={`/lesson/${item.lessonId}`} />
            <Button className="flex-1" onClick={onNext}>
              {next}
            </Button>
          </>
        )}
      </Actions>
    </div>
  );
}
