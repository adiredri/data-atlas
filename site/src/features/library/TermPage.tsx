import { useState } from 'react';
import { BookOpen, Bookmark, Clock3, Code2, Gauge, Layers, Lightbulb, MapPin, Shuffle, TriangleAlert, Users } from 'lucide-react';
import { type TileTone } from '@/ui/kit';
import { AppLink, Button, Chip, EmptyState, IconBack, IconEnter, IsoNode, Ltr, SkeletonBlock } from '@/ui';
import { cn } from '@/ui/cn';
import { flowColumns } from '@/ui/BoxGrid';
import { EntryHeader } from '@/ui/EntryHeader';
import '@/features/lesson/prose.css';
import './library.css';
import { loadDomains, loadEntry, loadGlossary, loadLessonTitles, loadTerm } from './data';
import { EntryMark } from './EntryMark';
import { TermMap } from './TermMap';
import { PronounceButtons } from './PronounceButtons';
import { Box } from './LibraryParts';
import { toggleSaved, useSaved } from './saved';
import { useIcons } from './icons';
import { libraryHref } from './memory';
import { hasLogo, KIND_LABEL, sameName, splitTitle, TIER_LABEL } from './model';
import { useAsync } from './useAsync';
import { LinkedHtml, LinkedText, useBacklinks } from './linked';
import type { GlossaryTerm } from './types';

export function BackToLibrary() {
  return (
    <AppLink to={libraryHref()} className="inline-flex items-center gap-1 font-semibold">
      <IconBack className="size-4" />
      חזרה למילון
    </AppLink>
  );
}

/** A tag in the header: grey for the kind, navy tint for the domain. */
export function Tag({ children, to, navy }: { children: React.ReactNode; to?: string; navy?: boolean }) {
  const chip = <Chip tone={navy ? 'level' : 'neutral'}>{children}</Chip>;
  return to ? (
    <AppLink to={to} className="no-underline">
      {chip}
    </AppLink>
  ) : (
    chip
  );
}

const ALIASES_SHOWN = 5;

/**
 * "Also called": each alias is its own small tag (isolated, so a Latin alias never reorders its neighbours), the first few at once
 * and the rest behind a "+N" button, so a term with eleven aliases does not push the header over the page.
 */
export function Aliases({ aliases }: { aliases: string[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? aliases : aliases.slice(0, ALIASES_SHOWN);
  const more = aliases.length - shown.length;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-1">
      <span className="text-xs font-semibold text-t2">נקרא גם:</span>
      {shown.map((a) => (
        <span key={a} data-alias="" className="max-w-full rounded-sm bg-fill px-1.5 py-px text-xs text-t1 [overflow-wrap:anywhere]">
          <IsoNode>{a}</IsoNode>
        </span>
      ))}
      {(more > 0 || (all && aliases.length > ALIASES_SHOWN)) && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="motion-state hit-area inline-flex h-5 items-center rounded-sm border-0 bg-pri-s px-1.5 text-xs font-semibold text-pri-ink hover:bg-fill-2"
        >
          {all ? 'פחות' : `עוד ${more}`}
        </button>
      )}
    </span>
  );
}

/** The bookmark of an entry: saved ids live in this browser (see saved.ts). */
export function SaveButton({ id, className }: { id: string; className?: string }) {
  const saved = useSaved().includes(id);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? 'הסרה מהשמורים' : 'שמירה'}
      title={saved ? 'הסרה מהשמורים' : 'שמירה'}
      onClick={() => toggleSaved(id)}
      className={cn(
        'motion-state grid size-8 shrink-0 place-items-center rounded-sm border-0 transition-colors',
        saved ? 'bg-pri-s text-pri-ink' : 'bg-transparent text-t2 hover:bg-fill-2 hover:text-t1',
        className,
      )}
    >
      <Bookmark aria-hidden="true" className={cn('size-4.5', saved && 'fill-current')} />
    </button>
  );
}

/**
 * The entry itself, used by the term page, the sheet and the library pane (round 8). A header container (mark, names, tags, the
 * bookmark), then boxes in two columns from 48rem of its own width: the text on the start side, the links on the other. Every box
 * is only as tall as its content.
 */
export function TermView({ id }: { id: string }) {
  const [tick, setTick] = useState(0);
  const load = useAsync(`term:${id}:${tick}`, async () => {
    const term = (await loadTerm(id)) ?? null;
    return { term, domains: await loadDomains() };
  });
  const icons = useIcons();

  if (load.status === 'loading') return <SkeletonBlock lines={6} className="py-6" onRetry={() => setTick((n) => n + 1)} />;
  if (load.status === 'failed')
    return <EmptyState icon={<TriangleAlert />} title="לא הצלחנו לטעון את הערך" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>} />;
  const { term: t, domains } = load.value;
  if (!t)
    return (
      <EmptyState
        icon={<BookOpen />}
        title="הערך הזה לא נמצא במילון"
        hint="אולי הוא עדיין לא נכתב. אפשר לרשום אותו במחברת הפערים."
        action={<BackToLibrary />}
      />
    );

  const doms = t.domains.map((d) => domains.find((x) => x.id === d)).filter((d) => d !== undefined);
  const logo = hasLogo(t);
  const title = splitTitle(t.he, t.en);
  return (
    // a container: from 48rem wide (the library pane, or the page) the boxes are a wide column plus a narrow one
    <article className="cq min-w-0">
      <div className="entry-cols grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
        <div className="entry-head min-w-0">
          <EntryHeader
            logo={<EntryMark term={t} icon={t.icon ? icons[t.icon] : undefined} size="md" solid />}
            title={logo ? <Ltr>{t.en}</Ltr> : title.main}
            subtitle={
              <>
                {title.note && (
                  <span className="block text-t2">
                    <IsoNode>{title.note}</IsoNode>
                  </span>
                )}
                <span className="block">
                  <LinkedText text={t.short} selfId={t.id} />
                </span>
                {!sameName(t) && (
                  <span className="mt-0.5 block">
                    {logo ? (
                      <IsoNode>{t.he}</IsoNode>
                    ) : (
                      <Ltr as="span" mono className="inline">
                        {t.en}
                      </Ltr>
                    )}
                  </span>
                )}
                {t.aliases.length > 0 && <Aliases key={t.id} aliases={t.aliases} />}
              </>
            }
            tags={
              <>
                {doms.map((d) => (
                  <Tag key={d.id} navy to={`/library?d=${d.id}`}>
                    {d.he}
                  </Tag>
                ))}
                <Tag>{TIER_LABEL[t.tier]}</Tag>
                <Tag>{KIND_LABEL[t.kind]}</Tag>
                {t.in_project && <Tag navy>בפרויקט</Tag>}
                {t.used_by_site && <Tag>באתר</Tag>}
              </>
            }
            actions={
              <>
                <PronounceButtons term={t} />
                <SaveButton id={t.id} />
              </>
            }
          />
        </div>

        <TermMap term={t} />

        <div className="entry-body">
          <Extended id={t.id} term={t} />
        </div>
        <div className="flex justify-center pt-1 pb-2">
          <AppLink to={`/progress/review?add=${encodeURIComponent(t.id)}`} className="no-underline">
            <Button tabIndex={-1} variant="outline" icon={<Layers className="size-4" aria-hidden="true" />}>
              הוסף לחזרות מרווחות
            </Button>
          </AppLink>
        </div>
      </div>
    </article>
  );
}

/** The icon and colour of each fixed section of an extended entry, so "what is it / when to use / example" read as separate cards. */
export const SECTION: Record<string, { icon: React.ReactNode; tone: TileTone }> = {
  'מה זה': { icon: <Lightbulb />, tone: 'blue' },
  'מתי משתמשים': { icon: <Clock3 />, tone: 'green' },
  'דוגמה': { icon: <Code2 />, tone: 'orange' },
  'חלופות': { icon: <Shuffle />, tone: 'purple' },
  'עלות ומורכבות': { icon: <Gauge />, tone: 'red' },
  'איפה זה בפרויקט': { icon: <MapPin />, tone: 'teal' },
};

/** Splits the entry's html at its H2 headings: [{ title, html }]. Text before the first heading gets no title. */
export function sections(html: string): Array<{ title: string; html: string }> {
  return html
    .split(/(?=<h2[\s>])/)
    .map((part) => {
      const m = /^<h2[^>]*>([\s\S]*?)<\/h2>/.exec(part);
      return m
        ? {
            title: m[1]!.replace(/<[^>]+>/g, '').trim(),
            html: part.slice(m[0].length),
          }
        : { title: '', html: part };
    })
    .filter((x) => x.html.trim() !== '' || x.title !== '');
}

/** Sections that read as the main text; the rest of the extended entry goes to the narrow column. */
const MAIN = new Set(['', 'מה זה', 'דוגמה', 'איפה זה בפרויקט']);

/**
 * `**bold**` and `code` spans of an example (markdown-lite: the validator allows nothing else). Latin runs stay isolated, code is
 * always LTR monospace.
 */
function exampleParts(text: string): Array<{ kind: 'text' | 'bold' | 'code'; text: string }> {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter((x) => x !== '')
    .map((x) =>
      x.startsWith('**') ? { kind: 'bold' as const, text: x.slice(2, -2) } : x.startsWith('`') ? { kind: 'code' as const, text: x.slice(1, -1) } : { kind: 'text' as const, text: x },
    );
}

/** The labelled example of an entry: one scenario in the org, and who is in it. Nothing is drawn for an entry without one. */
export function ExampleBox({ term }: { term: GlossaryTerm }) {
  if (!term.example) return null;
  const people = term.example_people ?? [];
  return (
    <Box title="דוגמה מהארגון" icon={<Users />}>
      <p className="m-0 text-base leading-relaxed text-t1">
        {exampleParts(term.example).map((p, i) =>
          p.kind === 'code' ? (
            <Ltr key={i} as="code" className="rounded-sm bg-fill-2 px-1 font-mono text-sm">
              {p.text}
            </Ltr>
          ) : p.kind === 'bold' ? (
            <strong key={i} className="font-semibold">
              <IsoNode>{p.text}</IsoNode>
            </strong>
          ) : (
            <IsoNode key={i}>{p.text}</IsoNode>
          ),
        )}
      </p>
      {people.length > 0 && (
        <ul aria-label="מי בדוגמה" className="m-0 mt-3 flex list-none flex-wrap gap-1.5 p-0">
          {people.map((x) => (
            <li key={x.id}>
              <Chip tone="neutral">
                <IsoNode>{`${x.name} · ${x.role}`}</IsoNode>
              </Chip>
            </li>
          ))}
        </ul>
      )}
    </Box>
  );
}

/** The boxes of an entry, in two columns: the sentence and the long sections on one side, the rest and the links on the other. */
function Extended({ id, term }: { id: string; term: GlossaryTerm }) {
  const wantsLong = Boolean(term.has_long || term.long);
  const entry = useAsync(`entry:${id}`, () => (wantsLong ? loadEntry(id) : Promise.resolve(undefined)));
  const secs = entry.status === 'ready' && entry.value ? sections(entry.value.html) : [];
  const box = (sec: { title: string; html: string }, i: number) => {
    const look = SECTION[sec.title];
    return (
      <Box key={i} title={sec.title || 'הערך המורחב'} icon={look?.icon ?? <BookOpen />}>
        <LinkedHtml html={sec.html} selfId={id} className="atlas-prose library-entry" />
      </Box>
    );
  };
  // a short entry has no sections: its links share the whole row instead of leaving a column empty
  if (!wantsLong)
    return (
      <>
        {term.example && (
          <div className="col-span-full min-w-0">
            <ExampleBox term={term} />
          </div>
        )}
        <div style={flowColumns('16rem', 2)} className="col-span-full grid min-w-0 content-start items-start">
          <Related term={term} />
          <Lessons term={term} />
          <AlsoIn id={id} />
        </div>
      </>
    );
  return (
    <>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
        {wantsLong && entry.status === 'loading' && <SkeletonBlock lines={5} />}
        {wantsLong && entry.status === 'failed' && <p className="m-0 text-t2">לא הצלחנו לטעון את הערך המורחב.</p>}
        <ExampleBox term={term} />
        {secs.map((sec, i) => (MAIN.has(sec.title) ? box(sec, i) : null))}
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
        {secs.map((sec, i) => (MAIN.has(sec.title) ? null : box(sec, i)))}
        <Related term={term} />
        <Lessons term={term} />
        <AlsoIn id={id} />
      </div>
    </>
  );
}

const pill = 'inline-flex min-h-touch items-center rounded-sm border border-bd bg-s1 px-2.5 text-sm font-medium text-t1 no-underline transition-colors hover:bg-fill-2 lg:min-h-ctl-sm';

function Related({ term }: { term: GlossaryTerm }) {
  const all = useAsync('glossary', loadGlossary);
  const see = term.see ?? [];
  if (see.length === 0 || all.status !== 'ready') return null;
  const byId = new Map(all.value.map((x) => [x.id, x] as const));
  const items = see.map((s) => byId.get(s)).filter((x) => x !== undefined);
  return (
    <Box title="מונחים קשורים" icon={<Layers />}>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {items.map((x) => (
          <li key={x.id}>
            <AppLink to={`/term/${x.id}`} className={pill}>
              <IsoNode>{x.he}</IsoNode>
            </AppLink>
          </li>
        ))}
      </ul>
    </Box>
  );
}

function Lessons({ term }: { term: GlossaryTerm }) {
  const titles = useAsync('lesson-titles', loadLessonTitles);
  const ids = term.lessons ?? [];
  if (ids.length === 0) return null;
  return (
    <Box title="מופיע בשיעורים" icon={<BookOpen />} bodyClassName="grid gap-1.5 p-3">
      <ul className="m-0 grid list-none gap-1.5 p-0">
        {ids.map((l) => (
          <li key={l}>
            <AppLink to={`/lesson/${l}`} className="flex min-h-touch items-center gap-3 rounded-md border border-bd bg-s1 px-3 py-1.5 text-sm font-semibold text-t1 no-underline transition-colors hover:bg-fill-2 lg:min-h-ctl">
              <span className="min-w-0 flex-1">
                <IsoNode>{(titles.status === 'ready' && titles.value.get(l)) || l}</IsoNode>
              </span>
              <IconEnter className="size-4 shrink-0 text-t3" />
            </AppLink>
          </li>
        ))}
      </ul>
    </Box>
  );
}

/** Back-links, like Wikipedia's "what links here": entries that mention this one in their definition or list it under "see also". */
function AlsoIn({ id }: { id: string }) {
  const items = useBacklinks(id);
  if (!items || items.length === 0) return null;
  return (
    <Box title="מופיע גם ב" icon={<Shuffle />}>
      <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {items.slice(0, 40).map((x) => (
          <li key={x.id}>
            <AppLink to={`/term/${x.id}`} className={pill}>
              <IsoNode>{x.he}</IsoNode>
            </AppLink>
          </li>
        ))}
      </ul>
    </Box>
  );
}
