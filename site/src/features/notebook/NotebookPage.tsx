import { useMemo, useState } from 'react';
import { CloudOff, Inbox, List, NotebookPen, Plus, Search, Send } from 'lucide-react';
import { useBarTitle } from '@/app/barTitle';
import { AppLink, Button, Chip, EmptyState, PhoneNavBar, SegmentedControl, UserText, cn, useDevice, usePhone } from '@/ui';
import { FilterBar } from '@/ui/FilterBar';
import { LibraryFrame } from '@/features/library/LibraryFrame';
import { Box } from '@/features/library/LibraryParts';
import { useAuth } from '@/platform/auth/store';
import { openGap } from './events';
import { KINDS, KIND_LABEL, STATUSES, STATUS_LABEL, filterNotes, textProblem, type GapKind, type GapStatus } from './model';
import { NoteCard } from './NoteCard';
import { addNote, dismissCandidate, promoteCandidate, syncNow, useNotebook, visibleCandidates, visibleNotes } from './store';
import { useIsAdmin } from './useIsAdmin';

/** /me/notebook: the person's own list of what is missing. Works offline; syncs like progress does. */
export default function NotebookPage() {
  const nb = useNotebook();
  const { status: authStatus } = useAuth();
  const isAdmin = useIsAdmin();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<GapStatus | 'all'>('all');
  const [kind, setKind] = useState<GapKind | 'all'>('all');

  const notes = useMemo(() => visibleNotes(nb).sort((a, b) => b.created_at.localeCompare(a.created_at)), [nb]);
  const candidates = visibleCandidates(nb);
  const shown = useMemo(() => filterNotes(notes, { query, status, kind }), [notes, query, status, kind]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: notes.length };
    for (const n of notes) c[n.status] = (c[n.status] ?? 0) + 1;
    return c;
  }, [notes]);
  const pending = notes.filter((n) => n.dirty && !n.error).length;
  const desk = useDevice() !== 'phone';
  const phone = usePhone();
  const syncText = (
    <>
      {pending} פריטים ממתינים לסנכרון
      {nb.problem === 'offline' ? ' (אין חיבור, ננסה שוב)' : nb.problem === 'rate' ? ' (עברת את מגבלת השליחה לשעה, ננסה שוב)' : ''}.
      <button type="button" onClick={() => void syncNow()} className="border-0 bg-transparent p-0 text-sm font-semibold text-pri-ink underline">
        נסה עכשיו
      </button>
    </>
  );
  const syncLine = (
    <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-t2" role="status">
      <CloudOff className="size-4" aria-hidden="true" />
      {syncText}
    </p>
  );
  useBarTitle(desk ? 'פנקס מונחים חסרים' : undefined, [{ label: 'מילון וספרייה', to: '/library' }]);

  const body = (
    <div className={cn('grid gap-3', desk ? 'min-w-0' : 'mx-auto max-w-2xl gap-5 py-6')}>
      {!desk && <PhoneNavBar title="המחברת שלי" heading to={phone ? '/more' : '/me'} />}
      {!desk && (
        <header className="grid gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 hidden items-center gap-2 text-xl lg:flex font-bold text-t1">
              <NotebookPen className="size-6" aria-hidden="true" />
              המחברת שלי
            </h2>
            <div className="flex flex-wrap gap-2">
              {isAdmin && (
                <AppLink to="/admin/gaps">
                  <Button variant="secondary" icon={<Inbox className="size-4" />} tabIndex={-1}>
                    תיבת מנהל
                  </Button>
                </AppLink>
              )}
              <Button icon={<Plus className="size-4" />} onClick={() => openGap()}>
                פריט חדש
              </Button>
            </div>
          </div>
          <p className="m-0 text-t2">
            מה שחסר לך בזמן הלימוד: מונח שלא הוסבר, נושא שלא קיים, הסבר לא ברור או באג. בכל עמוד יש כפתור &quot;חסר לי כאן&quot;, וההקשר מצורף אוטומטית.
          </p>
          {authStatus !== 'authed' && (
            <p className="m-0 flex items-center gap-1.5 text-sm text-t2">
              <CloudOff className="size-4" aria-hidden="true" />
              אתה לא מחובר. הפריטים נשמרים במכשיר הזה, ויישלחו כשתתחבר.
            </p>
          )}
          {pending > 0 && authStatus === 'authed' && syncLine}
        </header>
      )}
      {desk && (
        <>
          <AddTerm isAdmin={isAdmin} />
          {(authStatus !== 'authed' || (pending > 0 && authStatus === 'authed')) && (
            <p role="status" className="m-0 flex flex-wrap items-center gap-2 px-1 text-sm text-t2">
              <CloudOff className="size-4" aria-hidden="true" />
              {authStatus !== 'authed' ? 'אתה לא מחובר. הפריטים נשמרים במכשיר הזה, ויישלחו כשתתחבר.' : null}
              {pending > 0 && authStatus === 'authed' ? syncText : null}
            </p>
          )}
        </>
      )}

      {candidates.length > 0 && (
        <Box title="חיפושים שלא מצאו כלום" icon={<Search />} bodyClassName="grid gap-2">
          <p className="m-0 text-sm text-t2">חיפשת ולא נמצא. אפשר להפוך כל אחד לפריט במחברת, או להתעלם.</p>
          <ul className="m-0 grid list-none gap-1 p-0">
            {candidates.map((c) => (
              <li key={c.q} className="flex flex-wrap items-center gap-2 py-1">
                <span className="min-w-0 flex-1 font-semibold text-t1"><UserText>{c.q}</UserText>{c.n > 1 && <span className="ms-1 text-xs font-normal text-t2">({c.n} פעמים)</span>}</span>
                <Button size="sm" onClick={() => promoteCandidate(c.q)}>הוסף למחברת</Button>
                <Button size="sm" variant="quiet" onClick={() => dismissCandidate(c.q)}>התעלם</Button>
              </li>
            ))}
          </ul>
        </Box>
      )}

      {notes.length > 0 && !desk && (
        <section aria-label="סינון וחיפוש" className="grid gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 my-auto ms-3 size-4 text-t2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="חיפוש במחברת"
              placeholder="חיפוש במחברת"
              className="h-touch w-full rounded-md border border-bd bg-s2 ps-9 pe-3 text-base text-t1 placeholder:text-t2 lg:h-ctl"
            />
          </div>
          <div role="group" aria-label="סטטוס" className="flex flex-wrap gap-2">
            {(['all', ...STATUSES] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => setStatus(s)}
                className={cn(
                  'motion-press min-h-touch rounded-md border px-3.5 text-sm font-semibold transition-colors lg:min-h-ctl',
                  status === s ? 'border-pri bg-pri-s text-pri-ink' : 'border-bd bg-s1 text-t1 hover:bg-s2',
                )}
              >
                {s === 'all' ? 'הכול' : STATUS_LABEL[s]} <span className="text-t2">{counts[s] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="nb-kind" className="text-sm font-semibold text-t1">סוג</label>
            <select
              id="nb-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as GapKind | 'all')}
              className="h-touch rounded-md border border-bd bg-s2 px-3 text-base text-t1 lg:h-ctl"
            >
              <option value="all">הכול</option>
              {KINDS.map((k) => (
                <option key={k} value={k}>{KIND_LABEL[k]}</option>
              ))}
            </select>
            <Chip className="ms-auto" aria-live="polite">{shown.length} מתוך {notes.length}</Chip>
          </div>
        </section>
      )}

      {notes.length === 0 ? (
        <EmptyState
          icon={<NotebookPen />}
          title="המחברת ריקה"
          hint="כשתיתקל במשהו שחסר, לחץ על ״חסר לי כאן״ בכל עמוד, או סמן טקסט והוסף אותו למחברת."
          action={<Button icon={<Plus className="size-4" />} onClick={() => openGap()}>פריט חדש</Button>}
        />
      ) : shown.length === 0 ? (
        <p className="m-0 py-6 text-center text-t2">אין פריטים שמתאימים לסינון.</p>
      ) : desk ? (
        <Box title="הפריטים שלי" icon={<List />} bodyClassName="p-3">
          <ul className="m-0 grid list-none gap-2 p-0">
            {shown.map((n) => (
              <NoteCard key={n.id} note={n} />
            ))}
          </ul>
        </Box>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0">
          {shown.map((n) => (
            <NoteCard key={n.id} note={n} />
          ))}
        </ul>
      )}
    </div>
  );

  if (!desk) return body;
  return (
    <LibraryFrame
      label="פנקס מונחים חסרים"
      filters={
        notes.length > 0 ? (
          <FilterBar
            id="notebook"
            label="סינון המחברת"
            count={(query ? 1 : 0) + (status !== 'all' ? 1 : 0) + (kind !== 'all' ? 1 : 0)}
            onClear={() => (setQuery(''), setStatus('all'), setKind('all'))}
            end={<span className="px-1 text-sm text-t2 tabular-nums" aria-live="polite">{shown.length} מתוך {notes.length}</span>}
          >
            <>
              <div className="shrink-0">
                <SegmentedControl
                  label="מצב"
                  value={status}
                  onValueChange={(v) => setStatus(v as GapStatus | 'all')}
                  items={[
                    { value: 'all', label: 'הכול' },
                    ...STATUSES.map((s) => ({
                      value: s,
                      label: STATUS_LABEL[s],
                    })),
                  ]}
                />
              </div>
              <select
                aria-label="סוג"
                value={kind}
                onChange={(e) => setKind(e.target.value as GapKind | 'all')}
                className="h-7 w-28 shrink-0 rounded-sm border border-bd bg-s1 ps-2 pe-6 text-sm font-medium text-t1"
              >
                <option value="all">כל הסוגים</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
              <label className="focus-ring-within flex h-7 min-w-24 flex-1 items-center gap-1.5 rounded-sm border border-bd bg-s1 px-2 text-sm text-t2">
                <Search aria-hidden="true" className="size-3.5 shrink-0" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="חיפוש במחברת" placeholder="חיפוש במחברת" className="min-w-0 flex-1 border-0 bg-transparent text-sm text-t1 outline-none placeholder:text-t3" />
              </label>
            </>
          </FilterBar>
        ) : undefined
      }
    >
      {body}
    </LibraryFrame>
  );
}

/** The one-line "add a missing term" box of the desktop page (mockup `notebook`): the term, where it came up, send. Other kinds of gap open the full dialog. */
function AddTerm({ isAdmin }: { isAdmin: boolean }) {
  const [term, setTerm] = useState('');
  const [where, setWhere] = useState('');
  const [error, setError] = useState<string | null>(null);
  const send = () => {
    const text = where.trim() ? `${term.trim()}\nנתקלתי בו: ${where.trim()}` : term.trim();
    const problem = textProblem(text);
    if (problem) return setError(problem);
    addNote({
      kind: 'term',
      text,
      priority: 'medium',
      page_ref: null,
      quote: null,
      send: true,
    });
    setTerm('');
    setWhere('');
    setError(null);
  };
  const field =
    'h-9 min-w-0 flex-1 basis-48 rounded-md border border-bd bg-s1 px-3 text-base text-t1 placeholder:text-t3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pri';
  return (
    <Box
      title="להוסיף מונח שחסר"
      icon={<Plus />}
      actions={
        <>
          {isAdmin && (
            <AppLink to="/admin/gaps">
              <Button size="sm" variant="secondary" icon={<Inbox className="size-4" />} tabIndex={-1}>
                תיבת מנהל
              </Button>
            </AppLink>
          )}
          <Button size="sm" variant="secondary" onClick={() => openGap()}>
            פריט אחר
          </Button>
        </>
      }
      bodyClassName="grid gap-1.5 p-3"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input
          value={term}
          onChange={(e) => (setTerm(e.target.value), setError(null))}
          aria-label="איזה מונח חסר לכם"
          placeholder="איזה מונח חסר לכם?"
          maxLength={200}
          className={field}
        />
        <input
          value={where}
          onChange={(e) => setWhere(e.target.value)}
          aria-label="איפה נתקלתם בו"
          placeholder="איפה נתקלתם בו (לא חובה)"
          maxLength={200}
          className={field}
        />
        <Button type="submit" icon={<Send className="size-4" />}>
          לשלוח
        </Button>
      </form>
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-bad-ink">
          {error}
        </p>
      )}
    </Box>
  );
}
