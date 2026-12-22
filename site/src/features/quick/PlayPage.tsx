import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useAuth } from '@/platform/auth/store';
import { AppLink, Button, IsoNode, PhoneNavBar } from '@/ui';
import { Segs } from '@/ui/kit';
import { PagePane } from '@/ui/Panel';
import { Actions } from './Actions';
import { ItemView } from './ItemView';
import { loadRound, saveRound, type Round } from './store';

const TITLE = { card: 'כרטיסייה לחזרה', choice: 'שאלה מהירה', term: 'מונח ופירוש', bug: 'איפה הבאג?', interview: 'שאלת ראיון', exercise: 'תרגיל פתוח' } as const;

/** One item at a time. Every answer is saved at once, so the round can be left and picked up at the next item. */
export default function PlayPage() {
  const auth = useAuth();
  if (auth.status === 'loading') return null;
  return <Play owner={auth.status === 'authed' ? auth.userId : null} />;
}

function Play({ owner }: { owner: string | null }) {
  const navigate = useNavigate();
  const [round, setRound] = useState<Round | null>(() => loadRound(owner));
  /** the item on screen; storage is already one ahead once it was answered */
  const [at, setAt] = useState(() => round?.at ?? 0);
  if (!round) return <Navigate to="/quick" replace />;

  const total = round.items.length;
  const item = round.items[at];
  const answered = round.at > at;
  const answer = (result: boolean | null) => {
    if (answered) return;
    const results = [...round.results];
    results[at] = result;
    const next = { ...round, at: at + 1, results };
    saveRound(next);
    setRound(next);
  };
  const count = item ? `${at + 1}/${total}` : `${total}/${total}`;
  const title = item ? TITLE[item.kind] : 'סיכום הסבב';

  return (
    <PagePane contentClassName="lg:mx-auto lg:w-full lg:max-w-form">
      <PhoneNavBar
        title={title}
        heading
        close
        to="/quick"
        backLabel="לעצור ולחזור אחר כך"
        end={
          <bdi dir="ltr" className="self-center text-sm text-t2">
            {count}
          </bdi>
        }
        below={<Segs total={total} done={at} current={!!item} className="px-2 pb-1.5" />}
      />
      <div className="mb-3 hidden items-center justify-between gap-3 lg:flex">
        <h1 className="m-0 text-2xl font-bold">{title}</h1>
        <AppLink to="/quick" className="text-sm font-semibold text-pri-ink">
          לעצור ולחזור אחר כך
        </AppLink>
      </div>
      <p className="sr-only" aria-live="polite">
        {item ? `${at + 1} מתוך ${total}` : title}
      </p>
      {item ? (
        <ItemView key={`${at}:${item.id}`} item={item} onAnswer={answer} onNext={() => setAt(at + 1)} last={at === total - 1} />
      ) : (
        <Summary round={round} onDone={() => (saveRound(null), void navigate('/', { replace: true }))} onAgain={() => (saveRound(null), void navigate('/quick', { replace: true }))} />
      )}
    </PagePane>
  );
}

function Summary({ round, onDone, onAgain }: { round: Round; onDone: () => void; onAgain: () => void }) {
  const scored = round.results.filter((r) => r === true || r === false);
  const right = scored.filter(Boolean).length;
  return (
    <div className="grid justify-items-center gap-2 py-8 text-center">
      <h2 className="m-0 text-xl font-bold">סיימתם את הסבב</h2>
      <p className="m-0">
        <IsoNode>{scored.length ? `ידעתם ${right} מתוך ${scored.length}.` : `עברתם על ${round.items.length} פריטים.`}</IsoNode>
      </p>
      {right < scored.length && <p className="m-0 text-t2">מה שלא ידעתם יחזור בתרגול הבא.</p>}
      <Actions>
        <Button variant="secondary" className="flex-1" onClick={onAgain}>
          סבב נוסף
        </Button>
        <Button className="flex-1" onClick={onDone}>
          לדף הבית
        </Button>
      </Actions>
    </div>
  );
}
