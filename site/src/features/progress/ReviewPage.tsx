import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Layers, Plus, RefreshCw, Sparkles } from "lucide-react";
import { loadDomains, loadGlossary } from "@/features/library/data";
import { useAsync } from "@/features/library/useAsync";
import { AppLink, Button, EmptyState, SkeletonBlock, usePhone } from "@/ui";
import { Panel as Card } from "@/ui/Panel";
import { track } from "@/platform/progress/store";
import { useAuth } from "@/platform/auth/store";
import { Panel } from "./Frame";
import { ProgressFrame } from "./ProgressFrame";
import { Flashcard } from "./Flashcard";
import { ReviewPhone } from "./ReviewPhone";
import { PagePane } from "@/ui/Panel";
import { useIndex, useQuestions, useRoles, useTermsState } from "./hooks";
import { useProgressData } from "./lib/data";
import { resolveCard, termIdsOf, type ReviewCard } from "./lib/review";
import { pickNewTerms } from "./lib/newTerms";
import { dueCards, termCard } from "./lib/srs";
import { SignInNotice } from "./parts";

const SESSION = 20;
const NEW_BATCH = 10;

export default function ReviewPage() {
  const auth = useAuth();
  const phone = usePhone();
  const data = useProgressData();
  const roles = useRoles();
  const index = useIndex();
  const bank = useQuestions();
  const [session, setSession] = useState<{
    ids: string[];
    i: number;
    right: number;
  } | null>(null);
  const [params] = useSearchParams();
  const addId = params.get("add");
  const [domain, setDomain] = useState("");
  /** set once the learner left the cards: the start screen is then not skipped again */
  const [left, setLeft] = useState(false);
  const glossary = useAsync("review-glossary", loadGlossary);
  const domains = useAsync("review-domains", loadDomains);
  const now = useMemo(() => new Date(), []);
  const due = useMemo(
    () => dueCards(data.srs, now, SESSION).map((c) => c.card_id),
    [data.srs, now],
  );
  const { terms, ready: termsReady } = useTermsState(
    termIdsOf(session?.ids ?? due),
  );

  const ctx = useMemo(
    () =>
      roles.status === "ready" &&
      index.status === "ready" &&
      bank.status === "ready" &&
      termsReady
        ? {
            lessons: new Map(index.data.lessons.map((l) => [l.id, l])),
            skills: roles.data.skills,
            bank: new Map(bank.data.map((q) => [q.id, q])),
            terms,
          }
        : null,
    [roles, index, bank, terms, termsReady],
  );
  // the cards show at once (round 9): with cards due and nothing else asked for, the session starts by itself
  const autoStart = auth.status !== "anon" && data.status !== "loading" && !!ctx && !session && !left && !addId && due.length > 0;
  const live = useMemo(() => session ?? (autoStart ? { ids: due, i: 0, right: 0 } : null), [session, autoStart, due]);

  const cards = useMemo(
    () =>
      ctx && live
        ? live.ids
            .map((id) => resolveCard(id, ctx))
            .filter((c): c is ReviewCard => !!c)
        : [],
    [ctx, live],
  );

  // due cards whose content is gone resolve to nothing: then the start screen shows instead of an empty session
  const active = !session && cards.length === 0 ? null : live;

  const record = (card: ReviewCard, correct: boolean) =>
    track("srs_review", card.id, {
      correct,
      ...(card.skill ? { skill: card.skill } : {}),
      ...(card.term ? { term: card.term } : {}),
    });
  const toStart = () => {
    data.refresh();
    setLeft(true);
    setSession(null);
  };

  // on a phone the session is a screen of its own; it stays up after the last card, so that grade can still be taken back
  const onPhone = phone && auth.status !== "anon" && !!ctx && !!active;
  if (onPhone && active.i < cards.length) {
    const skill = cards[active.i]!.skill;
    return (
      <PagePane>
        <ReviewPhone
          cards={cards}
          at={active.i}
          skill={ctx.skills.find((s) => s.id === skill)?.he}
          onGrade={(correct) => setSession({ ...active, i: active.i + 1, right: active.right + (correct ? 1 : 0) })}
          onUndo={(correct) => setSession({ ...active, i: active.i - 1, right: active.right - (correct ? 1 : 0) })}
          onSend={record}
          onClose={toStart}
        />
      </PagePane>
    );
  }

  let body;
  if (auth.status === "anon") {
    body = (
      <>
        <SignInNotice />
        <EmptyState
          icon={<Layers />}
          title="החזרות המרווחות נשמרות בחשבון"
          hint="אחרי שתתחברו, כל שיעור שתסיימו יוסיף קלפים לחזרה."
        />
      </>
    );
  } else if (data.status === "loading" || !ctx) {
    body = <SkeletonBlock lines={5} />;
  } else if (!active) {
    const known = new Set(data.srs.map((c) => c.card_id));
    const done = new Set(
      Object.entries(data.results)
        .filter(([, r]) => r.completed)
        .map(([id]) => id),
    );
    const pool = glossary.status === "ready" ? glossary.value : [];
    const fresh = pickNewTerms(pool, known, {
      domain: domain || null,
      limit: NEW_BATCH,
      doneLessons: done,
    });
    const addTerm =
      addId && glossary.status === "ready"
        ? glossary.value.find((t) => t.id === addId)
        : undefined;
    body = (
      <div className="grid items-start gap-4 @q-sm:grid-cols-2">
        {addTerm && (
          <Card title={`הוספת מונח לחזרות: ${addTerm.he}`} icon={<Plus />} className="@q-sm:col-span-2" bodyClassName="grid gap-3">
            <p className="text-sm text-t2">
              {known.has(termCard(addTerm.id))
                ? "המונח הזה כבר בחזרות, והוא יחזור כשיגיע זמנו."
                : "תרגלו אותו עכשיו פעם אחת: אם ידעתם הוא חוזר בעוד יום, ואם לא, מחר, ואחר כך במרווחים גדלים."}
            </p>
            {!known.has(termCard(addTerm.id)) && (
              <Button
                onClick={() =>
                  setSession({ ids: [termCard(addTerm.id)], i: 0, right: 0 })
                }
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                הוסף ותרגל
              </Button>
            )}
          </Card>
        )}
        <Card title="חזרה להיום" icon={<RefreshCw />} bodyClassName="grid gap-3">
          <b className="text-md">
            {due.length === 0
              ? "אין חזרות ממתינות עכשיו"
              : `${due.length} חזרות ממתינות`}
          </b>
          <p className="text-sm text-t2">
            {data.srs.length === 0
              ? "עוד אין קלפים. כשתסיימו שיעור, המושגים והשאלה שלו נכנסים לכאן."
              : `בסך הכול ${data.srs.length} קלפים בחשבון. קלף חוזר אחרי יום, יומיים, 4, 8 ו-16 ימים.`}
          </p>
          {due.length > 0 ? (
            <Button onClick={() => setSession({ ids: due, i: 0, right: 0 })}>
              התחל חזרה
            </Button>
          ) : (
            <AppLink to="/path" className="no-underline">
              <Button tabIndex={-1} variant="secondary">
                למסלול
              </Button>
            </AppLink>
          )}
        </Card>
        <Card title="מונחים חדשים מהמילון" icon={<Sparkles />} bodyClassName="grid gap-3">
          <p className="text-sm text-t2">
            כל מונח שתתרגלו פעם אחת נכנס לחזרות המרווחות ומסונכרן בחשבון. קודם
            מגיעים מונחי הליבה, ובראשם אלה משיעורים שסיימתם.
          </p>
          <label className="grid gap-1 text-sm font-semibold">
            תחום
            <select
              className="min-h-touch rounded-md border border-bd bg-s1 px-2 lg:min-h-ctl-sm"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
            >
              <option value="">כל התחומים</option>
              {domains.status === "ready" &&
                domains.value.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.he}
                  </option>
                ))}
            </select>
          </label>
          <Button
            variant="secondary"
            className="justify-self-start"
            disabled={fresh.length === 0}
            onClick={() => setSession({ ids: fresh, i: 0, right: 0 })}
          >
            {fresh.length === 0
              ? glossary.status === "loading"
                ? "טוען מונחים…"
                : "אין מונחים חדשים בתחום הזה"
              : `תרגלו ${fresh.length} מונחים חדשים`}
          </Button>
        </Card>
      </div>
    );
  } else if (active.i >= cards.length) {
    body = (
      <Panel className="mx-auto w-full max-w-xl">
        <h2 className="text-lg font-semibold">סיימתם את החזרה</h2>
        <p className="text-md">
          ידעתם {active.right} מתוך {cards.length}. הקלפים שלא ידעתם חוזרים
          מחר.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={toStart}>
            חזרה לסקירה
          </Button>
          <AppLink to="/progress/weak" className="no-underline">
            <Button tabIndex={-1} variant="secondary">
              נקודות חולשה
            </Button>
          </AppLink>
        </div>
      </Panel>
    );
  } else {
    // cards whose content is gone are left out of `cards`, so they are skipped and nothing is recorded for them
    const card = cards[active.i]!;
    body = (
      <Flashcard
        key={card.id}
        card={card}
        position={active.i + 1}
        total={cards.length}
        onGrade={(correct) => {
          record(card, correct);
          setSession({ ...active, i: active.i + 1, right: active.right + (correct ? 1 : 0) });
        }}
      />
    );
  }

  return (
    <ProgressFrame title="חזרה יומית" lead="שיטת ליטנר: חמש קופסאות, ומה שקשה חוזר בתדירות גבוהה יותר.">
      {body}
    </ProgressFrame>
  );
}
