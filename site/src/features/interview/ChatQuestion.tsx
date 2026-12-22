import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Eye, Lightbulb, Send, Timer } from 'lucide-react';
import { AppLink, Avatar, Button, Chip, IsoNode, Ltr, PhoneActionBar, usePhone } from '@/ui';
import { cn } from '@/ui/cn';
import { useAuth } from '@/platform/auth/store';
import { ProfileAvatar } from '@/features/profile/ProfileAvatar';
import type { BankQuestion, Round } from '@/features/progress/lib/types';
import { scoreAnswer } from '@/features/progress/lib/mock';
import { AnswerRecorder } from './AnswerRecorder';
import { Interviewer } from './Interviewer';
import { LEVEL_LABEL, readDraft, writeDraft } from './questionShared';

/** the person's own picture on their bubbles: the profile photo or preset when signed in, otherwise their initial */
function Me() {
  const auth = useAuth();
  if (auth.status === 'authed' && auth.profile) return <ProfileAvatar preset={auth.profile.avatar ?? 'a01'} path={auth.profile.avatar_path} size="sm" />;
  return <Avatar name="אני" size="sm" />;
}

/** one message in the chat: the interviewer's on the start side (right), mine on the other, WhatsApp-style tails */
function Bubble({ from, at, children, className }: { from: 'them' | 'me'; at?: Date; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-end gap-2', from === 'me' && 'flex-row-reverse')}>
      {from === 'them' ? <Interviewer size={34} /> : <Me />}
      <div
        className={cn(
          'min-w-0 max-w-[85%] rounded-2xl px-3.5 py-2.5 text-base leading-relaxed shadow-1',
          from === 'them' ? 'rounded-es-sm bg-s1 text-t1' : 'rounded-ee-sm bg-pri-s text-t1',
          className,
        )}
      >
        {children}
        {at && (
          <time dateTime={at.toISOString()} className="mt-1 block text-xs text-t3 tabular-nums [direction:ltr] text-end">
            {clock(at)}
          </time>
        )}
      </div>
    </div>
  );
}

const clock = (d: Date) => d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', hour12: false });

/** how long this question has been open, as 04:12; it writes to its own text node, so a tick does not re-render the chat */
function Elapsed() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const t0 = Date.now();
    const draw = () => {
      const s = Math.floor((Date.now() - t0) / 1000);
      if (ref.current) ref.current.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    };
    draw();
    const t = setInterval(draw, 1000);
    return () => clearInterval(t);
  }, []);
  return <span ref={ref} className="tabular-nums [direction:ltr]">00:00</span>;
}

/** a soft dotted wallpaper behind the bubbles, like a chat app */
const WALLPAPER = {
  backgroundImage: 'radial-gradient(color-mix(in oklab, var(--t3) 22%, transparent) 0.07rem, transparent 0.1rem)',
  backgroundSize: '1.25rem 1.25rem',
} as const;

/**
 * One interview question as a chat (round 8, T3), like WhatsApp Web: the interviewer's picture and name on top, the question
 * and my answer as bubbles, a composer at the bottom with "answer by voice", "model answer" and send. Opening the model answer
 * adds it as the interviewer's reply, followed by the self-check against the rubric and the save, so the learning steps are the
 * same as before: answer, compare, tick honestly, save. The draft is kept, so a refresh loses nothing.
 */
export function ChatQuestion({
  q,
  round,
  doneLabel,
  onDone,
  extra,
  position,
}: {
  q: BankQuestion;
  round?: Round | undefined;
  doneLabel: string;
  onDone: (result: { percent: number; ticked: number }) => void;
  extra?: ((answer: string) => ReactNode) | undefined;
  position?: { n: number; of: number };
}) {
  const [sent, setSent] = useState(() => readDraft(q.id));
  // the time each message appeared, for the small clock under the bubble
  const [opened] = useState(() => new Date());
  const [sentAt, setSentAt] = useState(() => new Date());
  const [shownAt, setShownAt] = useState<Date | null>(null);
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  useEffect(() => writeDraft(q.id, text.trim() ? text : sent), [q.id, text, sent]);
  const percent = scoreAnswer(ticked.length, q.rubric.length);
  const feed = useRef<HTMLDivElement>(null);
  const handset = usePhone();
  const end = useRef<HTMLSpanElement>(null);
  const answer = useRef<HTMLElement>(null);
  const untouched = ticked.length === 0;
  useEffect(() => {
    if (!handset) {
      feed.current?.scrollTo?.({
        top: feed.current.scrollHeight,
        behavior: 'smooth',
      });
      return;
    }
    // on a phone the page scrolls: to the model answer when it opens, else to the last message (never on arrival)
    if (shown && untouched) answer.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    else if (!shown && sent !== readDraft(q.id)) end.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [sent, shown, untouched, handset, q.id]);

  const send = () => {
    const t = text.trim();
    if (!t) return;
    setSent((prev) => (prev ? `${prev}\n${t}` : t));
    setSentAt(new Date());
    setText('');
  };
  const topic = round?.he ?? 'צינורות נתונים';

  const show = () => {
    setShown(true);
    setShownAt(new Date());
  };
  const field = (
    <textarea
      aria-label="התשובה שלי"
      value={text}
      rows={1}
      maxLength={4000}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          send();
        }
      }}
      placeholder={sent ? 'הוסיפו או תקנו את התשובה...' : 'כתבו את התשובה שלכם...'}
      className="max-h-32 min-h-9 min-w-0 flex-1 resize-none rounded-md border border-bd bg-fill px-3 py-1.5 text-base leading-snug text-t1 placeholder:text-t3 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-pri phone:min-h-touch phone:py-2.5"
    />
  );
  const model = (
    <Button
      variant="secondary"
      size="sm"
      onClick={show}
      disabled={shown}
      className="phone:h-touch"
      icon={shown ? <Lightbulb className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
    >
      תשובה לדוגמה
    </Button>
  );
  const sendButton = <Button size="sm" onClick={send} aria-label="שליחה" className="phone:size-touch" icon={<Send className="size-4 rtl:-scale-x-100" aria-hidden="true" />} />;

  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] phone:-mx-4 phone:block phone:min-h-dvh phone:bg-fill-2 phone:pb-24">
      <header className="flex items-center gap-3 border-b border-bd bg-fill-2 px-4 py-2.5 phone:flex-wrap phone:gap-y-1.5">
        <Interviewer size={handset ? 34 : 44} />
        <div className="grid min-w-0 flex-1 gap-0.5 phone:min-w-48">
          <b className="text-base font-semibold text-t1">אבי לוי · ראש צוות דאטה</b>
          <span className="truncate text-sm text-t2">ראיון {topic}</span>
        </div>
        <span className="flex shrink-0 items-center gap-1.5">
          {round && <Chip>{round.he}</Chip>}
          <Chip tone="level">{LEVEL_LABEL[q.level]}</Chip>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 border-s border-bd ps-3 text-sm text-t2 phone:border-0 phone:ps-0">
          <Timer className="size-4" aria-hidden="true" />
          {position && !handset && <span className="whitespace-nowrap">{`שאלה ${position.n} מתוך ${position.of}`}</span>}
          <Elapsed />
        </span>
      </header>

      <div
        ref={feed}
        role="log"
        aria-label="השיחה עם המראיין"
        tabIndex={0}
        style={WALLPAPER}
        className="grid min-h-0 content-start gap-3 overflow-y-auto bg-fill-2 px-5 py-4 scroll-start phone:overflow-visible phone:px-3"
      >
        <span className="justify-self-center rounded-md border border-bd bg-s1 px-2.5 py-0.5 text-xs font-medium text-t2 shadow-1">היום</span>
        <Bubble from="them" at={opened}>נעים מאוד. בואו נדבר על {topic}.</Bubble>
        <Bubble from="them" at={opened}>
          <h2 className="m-0 text-base font-semibold leading-snug">
            <IsoNode>{q.q}</IsoNode>
          </h2>
        </Bubble>
        {sent && (
          <Bubble from="me" at={sentAt}>
            <p className="m-0 whitespace-pre-line">
              <IsoNode>{sent}</IsoNode>
            </p>
          </Bubble>
        )}
        {shown && (
          <>
            <Bubble from="them" {...(shownAt ? { at: shownAt } : {})}>
              <section ref={answer} aria-label="תשובה לדוגמה" className="grid scroll-mt-20 gap-1">
                <h3 className="m-0 text-sm font-semibold text-t2">תשובה לדוגמה</h3>
                <p className="m-0 whitespace-pre-line">
                  <IsoNode>{q.model_answer}</IsoNode>
                </p>
              </section>
            </Bubble>
            <Bubble from="them" className="w-full max-w-prose">
              <section aria-label="בדיקה עצמית" className="grid gap-2">
                <fieldset className="grid gap-0.5 border-0 p-0">
                  <legend className="mb-1.5 text-sm font-semibold">מה כיסיתי בתשובה? סמנו בכנות</legend>
                  {q.rubric.map((r, i) => (
                    <label key={i} className="flex items-start gap-2.5 rounded-sm px-1 py-1 text-base leading-snug">
                      <input
                        type="checkbox"
                        className="mt-1 size-4.5 shrink-0"
                        checked={ticked.includes(i)}
                        onChange={() => setTicked((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]))}
                      />
                      <span>
                        <IsoNode>{r}</IsoNode>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <p className="m-0 text-sm font-semibold" aria-live="polite">
                  כיסיתם {ticked.length} מתוך {q.rubric.length} ({percent}%)
                </p>
                {q.follow_ups && q.follow_ups.length > 0 && (
                  <div className="grid gap-1">
                    <h3 className="m-0 text-sm font-semibold">שאלות המשך שהמראיין עשוי לשאול</h3>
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
                {extra?.(sent || text)}
                <div>
                  <Button size="sm" onClick={() => onDone({ percent, ticked: ticked.length })}>
                    {doneLabel}
                  </Button>
                </div>
              </section>
            </Bubble>
          </>
        )}
      </div>

      <span ref={end} aria-hidden="true" className="block scroll-mb-40" />
      {handset ? (
        // the composer takes the tab bar's place and rides above the keyboard
        <PhoneActionBar label="כתיבת תשובה">
          <div className="grid w-full min-w-0 gap-2">
            <div className="flex items-end gap-2">
              {field}
              {sendButton}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AnswerRecorder key={q.id} />
              {model}
            </div>
          </div>
        </PhoneActionBar>
      ) : (
        <div data-fab-avoid className="flex items-end gap-2 border-t border-bd bg-s1 px-3 py-2.5">
          <AnswerRecorder key={q.id} />
          {field}
          {model}
          {sendButton}
        </div>
      )}
    </div>
  );
}
