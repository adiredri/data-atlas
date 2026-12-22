import { useState } from 'react';
import { BookOpen, Code2, Layers, Shuffle, TriangleAlert, Users } from 'lucide-react';
import { AppLink, Button, EmptyState, IconEnter, IsoNode, Ltr, PhoneNavBar, SkeletonBlock } from '@/ui';
import { MapPanel } from '@/ui/MapPanel';
import '@/features/lesson/prose.css';
import './library.css';
import { findLinks } from './autolink';
import { loadDomains, loadEntry, loadGlossary, loadLessonTitles, loadTerm } from './data';
import { EntryMark } from './EntryMark';
import { Fold } from './Fold';
import { useIcons } from './icons';
import { LinkedHtml, LinkedText, useBacklinks, useTermLinks } from './linked';
import { libraryHref } from './memory';
import { hasLogo, KIND_LABEL, sameName, splitTitle, TIER_LABEL } from './model';
import { PronounceButtons } from './PronounceButtons';
import { neighboursOf } from './TermMap';
import { Aliases, BackToLibrary, ExampleBox, SaveButton, SECTION, sections, Tag } from './TermPage';
import type { GlossaryTerm } from './types';
import { useAsync } from './useAsync';

const pill = 'inline-flex min-h-touch items-center rounded-md border border-bd bg-s1 px-3 text-sm font-semibold text-t1 no-underline';

function Pills({ items }: { items: GlossaryTerm[] }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
      {items.map((x) => (
        <li key={x.id}>
          <AppLink to={`/term/${x.id}`} className={pill}>
            <span><IsoNode>{splitTitle(x.he, x.en).main}</IsoNode></span>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

/** The term map of a phone: what to know first and what the term opens, as two groups of tags. */
function Neighbours({ term }: { term: GlossaryTerm }) {
  const links = useTermLinks();
  const back = useBacklinks(term.id);
  if (!links || !back) return null;
  const mentioned = [...new Set(findLinks(term.short, links.matcher, new Set([term.id])).map((r) => r.id))];
  const { before, after } = neighboursOf(term, mentioned, back, links.byId);
  if (before.length + after.length === 0) return null;
  return (
    <MapPanel label="מפת הקשרים של המושג">
      <div className="grid gap-2.5 p-3">
        {[
          { title: 'כדאי להכיר קודם', items: before },
          { title: 'מה זה פותח', items: after },
        ].map(
          (g) =>
            g.items.length > 0 && (
              <div key={g.title} className="grid gap-1.5">
                <b className="text-xs">{g.title}</b>
                <Pills items={g.items} />
              </div>
            ),
        )}
      </div>
    </MapPanel>
  );
}

/** Everything under the header, folded: the long sections, the organisation's example, related terms, lessons and back-links. */
function Parts({ term }: { term: GlossaryTerm }) {
  const id = term.id;
  const wantsLong = Boolean(term.has_long || term.long);
  const entry = useAsync(`entry:${id}`, () => (wantsLong ? loadEntry(id) : Promise.resolve(undefined)));
  const glossary = useAsync('glossary', loadGlossary);
  const titles = useAsync('lesson-titles', loadLessonTitles);
  const back = useBacklinks(id);
  const secs = entry.status === 'ready' && entry.value ? sections(entry.value.html) : [];
  const see = glossary.status === 'ready' ? (term.see ?? []).flatMap((s) => glossary.value.find((x) => x.id === s) ?? []) : [];
  const lessons = term.lessons ?? [];
  const people = term.example_people ?? [];
  return (
    <>
      {wantsLong && entry.status === 'loading' && <SkeletonBlock lines={5} />}
      {wantsLong && entry.status === 'failed' && <p className="m-0 text-t2">לא הצלחנו לטעון את הערך המורחב.</p>}
      {secs.map((sec, i) => (
        <Fold key={i} title={sec.title || 'הערך המורחב'} icon={SECTION[sec.title]?.icon ?? (sec.title ? <Code2 /> : <BookOpen />)} open={i === 0}>
          <LinkedHtml html={sec.html} selfId={id} className="atlas-prose library-entry min-w-0" />
        </Fold>
      ))}
      {term.example && (
        <Fold title="דוגמה מהארגון" hint={people.length ? <IsoNode>{people.map((p) => p.name).join(', ')}</IsoNode> : undefined} icon={<Users />} open={!wantsLong}>
          <ExampleBox term={term} />
        </Fold>
      )}
      {see.length > 0 && (
        <Fold title="מונחים קשורים" hint={`${see.length} מונחים`} icon={<Layers />}>
          <Pills items={see} />
        </Fold>
      )}
      {lessons.length > 0 && (
        <Fold title="מופיע בשיעורים" hint={lessons.length === 1 ? 'שיעור אחד' : `${lessons.length} שיעורים`} icon={<BookOpen />}>
          <ul className="m-0 grid list-none gap-2 p-0">
            {lessons.map((l) => (
              <li key={l}>
                <AppLink to={`/lesson/${l}`} className="flex min-h-touch items-center gap-3 rounded-md border border-bd px-3 py-1.5 text-sm font-semibold text-t1 no-underline">
                  <span className="min-w-0 flex-1">
                    <IsoNode>{(titles.status === 'ready' && titles.value.get(l)) || l}</IsoNode>
                  </span>
                  <IconEnter className="size-4 shrink-0 text-t3" />
                </AppLink>
              </li>
            ))}
          </ul>
        </Fold>
      )}
      {back && back.length > 0 && (
        <Fold title="מופיע גם ב" hint={`${Math.min(back.length, 40)} ערכים`} icon={<Shuffle />}>
          <Pills items={back.slice(0, 40)} />
        </Fold>
      )}
    </>
  );
}

/**
 * One entry on a phone (ADR 0038): a bar with the name and the bookmark, the short meaning, two pronunciation buttons, the map of
 * neighbours, and then folded parts.
 */
export function PhoneTerm({ id }: { id: string }) {
  const [tick, setTick] = useState(0);
  const load = useAsync(`term:${id}:${tick}`, async () => {
    const term = (await loadTerm(id)) ?? null;
    return { term, domains: await loadDomains() };
  });
  const icons = useIcons();
  const t = load.status === 'ready' ? load.value.term : null;
  const name = t ? (hasLogo(t) ? t.en : splitTitle(t.he, t.en).main) : 'ערך במילון';
  const title = t ? splitTitle(t.he, t.en) : null;
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 pb-2">
      <PhoneNavBar
        heading
        title={<IsoNode>{name}</IsoNode>}
        to={libraryHref()}
        backLabel="חזרה למילון"
        end={t ? <SaveButton id={t.id} className="size-touch [&_svg]:size-5" /> : undefined}
      />
      {load.status === 'loading' && <SkeletonBlock lines={6} className="py-6" onRetry={() => setTick((n) => n + 1)} />}
      {load.status === 'failed' && (
        <EmptyState icon={<TriangleAlert />} title="לא הצלחנו לטעון את הערך" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>} />
      )}
      {load.status === 'ready' && !t && (
        <EmptyState icon={<BookOpen />} title="הערך הזה לא נמצא במילון" hint="אולי הוא עדיין לא נכתב. אפשר לרשום אותו במחברת הפערים." action={<BackToLibrary />} />
      )}
      {load.status === 'ready' && t && title && (
        <article className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
          <div data-term-head="" className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
            <div className="flex items-start gap-2.5">
              <EntryMark term={t} icon={t.icon ? icons[t.icon] : undefined} size="md" solid />
              <div className="grid min-w-0 flex-1 gap-0.5 text-md leading-relaxed">
                <p className="m-0">
                  <LinkedText text={t.short} selfId={t.id} />
                </p>
                {title.note && (
                  <span className="text-sm text-t2">
                    <IsoNode>{title.note}</IsoNode>
                  </span>
                )}
                {!sameName(t) && <span className="text-sm text-t2">{hasLogo(t) ? <IsoNode>{t.he}</IsoNode> : <Ltr mono>{t.en}</Ltr>}</span>}
                {t.aliases.length > 0 && <Aliases aliases={t.aliases} />}
              </div>
            </div>
            <PronounceButtons term={t} wide className="flex gap-2" />
            <div className="flex flex-wrap items-center gap-1.5">
              {t.domains.map((d) => {
                const dom = load.value.domains.find((x) => x.id === d);
                return (
                  dom && (
                    <Tag key={d} navy to={`/library?d=${d}`}>
                      {dom.he}
                    </Tag>
                  )
                );
              })}
              <Tag>{TIER_LABEL[t.tier]}</Tag>
              <Tag>{KIND_LABEL[t.kind]}</Tag>
              {t.in_project && <Tag navy>בפרויקט</Tag>}
              {t.used_by_site && <Tag>באתר</Tag>}
            </div>
          </div>
          <Neighbours term={t} />
          <Parts term={t} />
          <AppLink to={`/progress/review?add=${encodeURIComponent(t.id)}`} className="grid no-underline">
            <Button tabIndex={-1} variant="outline" icon={<Layers className="size-4" aria-hidden="true" />}>
              הוסף לחזרות מרווחות
            </Button>
          </AppLink>
        </article>
      )}
    </div>
  );
}
