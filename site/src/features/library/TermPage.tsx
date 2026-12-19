import { useState } from 'react';
import { BookOpen, Clock3, Code2, Gauge, Layers, Lightbulb, MapPin, Shuffle, TriangleAlert } from 'lucide-react';
import { Tile, type TileTone } from '@/ui/kit';
import { AppLink, Button, EmptyState, IconBack, IconEnter, IsoNode, Ltr, SkeletonBlock } from '@/ui';
import { cn } from '@/ui/cn';
import '@/features/lesson/prose.css';
import './library.css';
import { loadDomains, loadEntry, loadGlossary, loadLessonTitles, loadTerm } from './data';
import { EntryMark } from './EntryMark';
import { useIcons } from './icons';
import { libraryHref } from './memory';
import { hasLogo, KIND_LABEL, sameName, TIER_LABEL } from './model';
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

/** A soft card with a small grey label above its content (board P-18). */
function Block({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <section aria-label={label} className={cn('overflow-hidden rounded-lg border border-bd bg-s1 shadow-1', className)}>
      <h2 className="m-0 flex min-h-10 items-center border-b border-bd bg-fill-2 px-4 py-1.5 text-sm font-semibold text-t2">{label}</h2>
      <div className="grid gap-1.5 p-4">{children}</div>
    </section>
  );
}

/** A tag in the header: grey for the kind, navy tint for the domain. */
function Tag({ children, to, navy }: { children: React.ReactNode; to?: string; navy?: boolean }) {
  const cls = cn('inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold no-underline', navy ? 'bg-pri-s text-pri-ink' : 'bg-fill text-t2');
  return to ? (
    <AppLink to={to} className={cls}>
      {children}
    </AppLink>
  ) : (
    <span className={cls}>{children}</span>
  );
}

/**
 * The entry itself, used by the term page and by the split view of the library. A large mark in the middle, the name, tags,
 * then cards: one sentence, the extended entry, see also, the lessons that teach it, and where else it appears.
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
  return (
    // a container: from 48rem wide (the library pane, or the page) the entry is a text column plus a column of links
    <article className="cq min-w-0">
      <div className="entry-cols mx-auto grid min-w-0 max-w-entry grid-cols-[minmax(0,1fr)] gap-4 @3xl:items-start @3xl:gap-x-6">
        <header className="entry-head grid justify-items-center gap-2 text-center @3xl:col-span-2 @3xl:flex @3xl:items-center @3xl:gap-5 @3xl:text-start">
          <EntryMark term={t} icon={t.icon ? icons[t.icon] : undefined} size="lg" solid />
          <div className="grid min-w-0 justify-items-center gap-2 @3xl:flex-1 @3xl:justify-items-start">
            <div className="grid gap-0.5">
              <h1 className="font-display text-2xl leading-tight font-bold lg:text-3xl">{logo ? <Ltr>{t.en}</Ltr> : <IsoNode>{t.he}</IsoNode>}</h1>
              {!sameName(t) && (logo ? <div className="text-md text-t2"><IsoNode>{t.he}</IsoNode></div> : <Ltr as="div" className="block font-mono text-sm text-t2">{t.en}</Ltr>)}
            </div>
            <div className="grid justify-items-center gap-2 @3xl:flex @3xl:flex-wrap @3xl:items-center @3xl:justify-start @3xl:gap-x-3 @3xl:gap-y-1">
              <div className="flex flex-wrap items-center justify-center gap-1.5 @3xl:justify-start">
                <Tag>{KIND_LABEL[t.kind]}</Tag>
                {doms.map((d) => (
                  <Tag key={d.id} navy to={`/library?d=${d.id}`}>
                    {d.he}
                  </Tag>
                ))}
                <Tag>{TIER_LABEL[t.tier]}</Tag>
                {t.in_project && <Tag navy>בפרויקט</Tag>}
                {t.used_by_site && <Tag>באתר</Tag>}
              </div>
              {t.aliases.length > 0 && (
                <p className="text-sm text-t2">
                  נקרא גם: <IsoNode>{t.aliases.join(' · ')}</IsoNode>
                </p>
              )}
            </div>
          </div>
        </header>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <Block label="במשפט אחד">
            <p className="text-lg leading-relaxed">
              <LinkedText text={t.short} selfId={t.id} />
            </p>
          </Block>

          {(t.has_long || t.long) && <Extended id={t.id} />}
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 empty:hidden">
          <Related term={t} />
          <Lessons term={t} />
          <AlsoIn id={t.id} />
        </div>
        <div className="flex justify-center border-t border-bd pt-4 @3xl:col-span-2">
          <AppLink to={`/progress/review?add=${encodeURIComponent(t.id)}`} className="no-underline">
            <Button tabIndex={-1} variant="secondary" icon={<Layers className="size-4" aria-hidden="true" />}>
              הוסף לחזרות מרווחות
            </Button>
          </AppLink>
        </div>
      </div>
    </article>
  );
}

/** The icon and colour of each fixed section of an extended entry, so "what is it / when to use / example" read as separate cards. */
const SECTION: Record<string, { icon: React.ReactNode; tone: TileTone }> = {
  'מה זה': { icon: <Lightbulb />, tone: 'blue' },
  'מתי משתמשים': { icon: <Clock3 />, tone: 'green' },
  'דוגמה': { icon: <Code2 />, tone: 'orange' },
  'חלופות': { icon: <Shuffle />, tone: 'purple' },
  'עלות ומורכבות': { icon: <Gauge />, tone: 'red' },
  'איפה זה בפרויקט': { icon: <MapPin />, tone: 'teal' },
};

/** Splits the entry's html at its H2 headings: [{ title, html }]. Text before the first heading gets no title. */
function sections(html: string): Array<{ title: string; html: string }> {
  return html
    .split(/(?=<h2[\s>])/)
    .map((part) => {
      const m = /^<h2[^>]*>([\s\S]*?)<\/h2>/.exec(part);
      return m ? { title: m[1]!.replace(/<[^>]+>/g, '').trim(), html: part.slice(m[0].length) } : { title: '', html: part };
    })
    .filter((x) => x.html.trim() !== '' || x.title !== '');
}

function Extended({ id }: { id: string }) {
  const entry = useAsync(`entry:${id}`, () => loadEntry(id));
  if (entry.status === 'loading') return <SkeletonBlock lines={5} />;
  if (entry.status === 'failed' || !entry.value) return <p className="text-t2">לא הצלחנו לטעון את הערך המורחב.</p>;
  return (
    <>
      {sections(entry.value.html).map((sec, i) => {
        const look = SECTION[sec.title];
        return (
          <section key={i} aria-label={sec.title || 'הערך המורחב'} className="overflow-hidden rounded-lg border border-bd bg-s1 shadow-1">
            {sec.title && (
              <header className="flex min-h-12 items-center gap-3 border-b border-bd bg-fill-2 px-4 py-2">
                <Tile icon={look?.icon ?? <BookOpen />} tone={look?.tone ?? 'gray'} size="s" />
                <h2 className="m-0 text-base font-semibold leading-snug text-t1">{sec.title}</h2>
              </header>
            )}
            <div className="p-4">
              <LinkedHtml html={sec.html} selfId={id} className="atlas-prose library-entry" />
            </div>
          </section>
        );
      })}
    </>
  );
}

const pill = 'inline-flex min-h-touch items-center rounded-full bg-fill px-3 text-sm font-semibold text-t1 no-underline lg:min-h-ctl-sm';

function Related({ term }: { term: GlossaryTerm }) {
  const all = useAsync('glossary', loadGlossary);
  const see = term.see ?? [];
  if (see.length === 0 || all.status !== 'ready') return null;
  const byId = new Map(all.value.map((x) => [x.id, x] as const));
  const items = see.map((s) => byId.get(s)).filter((x) => x !== undefined);
  return (
    <Block label="ראו גם">
      <ul className="m-0 flex list-none flex-wrap justify-center gap-2 p-0 @3xl:justify-start">
        {items.map((x) => (
          <li key={x.id}>
            <AppLink to={`/term/${x.id}`} className={pill}>
              <IsoNode>{x.he}</IsoNode>
            </AppLink>
          </li>
        ))}
      </ul>
    </Block>
  );
}

function Lessons({ term }: { term: GlossaryTerm }) {
  const titles = useAsync('lesson-titles', loadLessonTitles);
  const ids = term.lessons ?? [];
  if (ids.length === 0) return null;
  return (
    <section aria-label="מופיע בשיעורים" className="grid gap-1.5">
      <h2 className="px-2 text-sm font-semibold text-t2">מופיע בשיעורים</h2>
      <ul className="m-0 grid list-none overflow-hidden rounded-lg border border-bd bg-s1 p-0 shadow-1">
        {ids.map((l) => (
          <li key={l} className="border-b border-bd last:border-b-0">
            <AppLink to={`/lesson/${l}`} className="flex min-h-touch items-center gap-3 px-3 py-2 font-semibold text-t1 no-underline hover:bg-fill-2 lg:min-h-ctl">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-sm bg-sys-teal text-on-sys">
                <BookOpen className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <IsoNode>{(titles.status === 'ready' && titles.value.get(l)) || l}</IsoNode>
              </span>
              <IconEnter className="size-5 shrink-0 text-t3" />
            </AppLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Back-links, like Wikipedia's "what links here": entries that mention this one in their definition or list it under "see also". */
function AlsoIn({ id }: { id: string }) {
  const items = useBacklinks(id);
  if (!items || items.length === 0) return null;
  return (
    <Block label="מופיע גם ב">
      <ul className="m-0 flex list-none flex-wrap justify-center gap-2 p-0 @3xl:justify-start">
        {items.slice(0, 40).map((x) => (
          <li key={x.id}>
            <AppLink to={`/term/${x.id}`} className={pill}>
              <IsoNode>{x.he}</IsoNode>
            </AppLink>
          </li>
        ))}
      </ul>
    </Block>
  );
}
