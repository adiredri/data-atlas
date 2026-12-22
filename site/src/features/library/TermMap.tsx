import { AppLink, IsoNode, cn } from '@/ui';
import { MapPanel } from '@/ui/MapPanel';
import { findLinks } from './autolink';
import { useBacklinks, useTermLinks } from './linked';
import { splitTitle } from './model';
import type { GlossaryTerm } from './types';

const SHOWN = 4;
const byTier = (a: GlossaryTerm, b: GlossaryTerm) => a.tier - b.tier || a.en.length - b.en.length || a.id.localeCompare(b.id);

/**
 * The neighbours of a term. "Before" are the terms its own definition uses (and the ones it lists under "see also" that do not lean on
 * it); "after" are the terms whose definition uses it. Pure, so the rule is tested without a screen.
 */
export function neighboursOf(term: GlossaryTerm, mentioned: string[], back: GlossaryTerm[], byId: Map<string, GlossaryTerm>): { before: GlossaryTerm[]; after: GlossaryTerm[] } {
  const backIds = new Set(back.map((t) => t.id));
  const first = mentioned.filter((id) => id !== term.id);
  const more = (term.see ?? []).filter((id) => !backIds.has(id) && !first.includes(id));
  const before = [...first, ...more].flatMap((id) => byId.get(id) ?? []).slice(0, SHOWN);
  const taken = new Set(before.map((t) => t.id));
  return { before, after: back.filter((t) => !taken.has(t.id)).sort(byTier).slice(0, SHOWN) };
}

/** The lines between a column of stops and the term in the middle; rows are equally tall, so the ends are known without measuring. */
function Links({ n, side }: { n: number; side: 'before' | 'after' }) {
  if (n === 0) return <span className="term-map-links" />;
  // physical: "before" is drawn on the right of the term, "after" on its left, the way the page is read
  const d = Array.from({ length: n }, (_, i) => {
    const y = ((i + 0.5) / n) * 100;
    return side === 'before' ? `M100 ${y}C50 ${y} 50 50 0 50` : `M100 50C50 50 50 ${y} 0 ${y}`;
  }).join('');
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className={cn('term-map-links', side === 'before' ? 'text-line-cloud' : 'text-line-core')}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="5" opacity=".5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Stops({ title, terms, side }: { title: string; terms: GlossaryTerm[]; side: 'before' | 'after' }) {
  const color = side === 'before' ? 'text-line-cloud' : 'text-line-core';
  return (
    <div className="term-map-side">
      <b className={cn('text-sm', color)}>{title}</b>
      <ul className="term-map-stops">
        {terms.map((t) => (
          <li key={t.id}>
            <AppLink to={`/term/${t.id}`} title={t.short} className={cn('tile-line grid min-h-touch content-center rounded-md bg-s1 px-3 py-1 no-underline motion-state transition-colors hover:bg-fill-2 lg:min-h-ctl', color)}>
              <span className="line-clamp-1 text-sm leading-tight font-semibold text-t1">
                <IsoNode>{splitTitle(t.he, t.en).main}</IsoNode>
              </span>
              {t.en !== t.he && (
                <span className="line-clamp-1 text-xs text-t2 max-sm:hidden">
                  <IsoNode>{t.en}</IsoNode>
                </span>
              )}
            </AppLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The term as a junction on the map: what is worth knowing before it, and what it opens. Nothing is drawn for a term without neighbours. */
export function TermMap({ term }: { term: GlossaryTerm }) {
  const links = useTermLinks();
  const back = useBacklinks(term.id);
  if (!links || !back) return null;
  const mentioned = [...new Set(findLinks(term.short, links.matcher, new Set([term.id])).map((r) => r.id))];
  const { before, after } = neighboursOf(term, mentioned, back, links.byId);
  if (before.length + after.length === 0) return null;
  return (
    <MapPanel label="מפת הקשרים של המושג">
      <div className="term-map">
        {before.length > 0 ? <Stops title="כדאי להכיר קודם" terms={before} side="before" /> : <span />}
        <Links n={before.length} side="before" />
        <div className="term-map-center">
          <div className="grid justify-items-center gap-0.5 rounded-lg bg-line-core px-4 py-3.5 text-center text-on-sys">
            <b className="text-lg leading-tight [overflow-wrap:anywhere]">
              <IsoNode>{term.en}</IsoNode>
            </b>
            {term.en !== term.he && (
              <span className="line-clamp-2 text-sm">
                <IsoNode>{term.he}</IsoNode>
              </span>
            )}
          </div>
        </div>
        <Links n={after.length} side="after" />
        {after.length > 0 ? <Stops title="מה זה פותח" terms={after} side="after" /> : <span />}
      </div>
    </MapPanel>
  );
}
