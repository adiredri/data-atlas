import { Fragment, useEffect, useMemo, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { AppLink, IsoNode } from '@/ui';
import { LessonHtml } from '@/content/LessonHtml';
import { backlinks, buildMatcher, findLinks, splitByLinks, type Matcher } from './autolink';
import { loadGlossary } from './data';
import { useAsync } from './useAsync';
import type { GlossaryTerm } from './types';

/*
  Wikipedia-style links inside glossary text. The matcher is built once per glossary (lazily, on the first page that needs it);
  until the glossary has loaded the text simply shows without links, so a slow phone never waits on it.
*/

export interface TermLinks {
  matcher: Matcher;
  byId: Map<string, GlossaryTerm>;
  terms: GlossaryTerm[];
}

const cache = new WeakMap<GlossaryTerm[], TermLinks>();

export function termLinksFor(terms: GlossaryTerm[]): TermLinks {
  let v = cache.get(terms);
  if (!v) {
    v = { matcher: buildMatcher(terms), byId: new Map(terms.map((t) => [t.id, t] as const)), terms };
    cache.set(terms, v);
  }
  return v;
}

/** The link tables, or undefined while the glossary is loading or when it failed (the text then stays plain). */
export function useTermLinks(): TermLinks | undefined {
  const all = useAsync('glossary', loadGlossary);
  return all.status === 'ready' ? termLinksFor(all.value) : undefined;
}

const SKIP_TAGS = new Set(['A', 'CODE', 'PRE', 'KBD', 'SCRIPT', 'STYLE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

/**
 * Adds term links to build-sanitised HTML: first mention of each entry per H2 section, never in code, headings or
 * existing links, never to `selfId`. Latin runs inside <bdi> are linked in place, so the bidi isolation stays intact.
 */
export function autolinkHtml(html: string, links: TermLinks, selfId: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  let seen = new Set<string>([selfId]);
  const walk = (node: Node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? '';
        const ranges = findLinks(text, links.matcher, seen);
        if (ranges.length === 0) continue;
        const frag = doc.createDocumentFragment();
        for (const p of splitByLinks(text, ranges)) {
          if (!p.id) frag.append(p.text);
          else {
            const a = doc.createElement('a');
            a.href = `/term/${p.id}`;
            a.className = 'term-link';
            a.dataset.term = p.id;
            a.textContent = p.text;
            frag.append(a);
            seen.add(p.id);
          }
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (el.tagName === 'H2') seen = new Set([selfId]);
        if (el.tagName === 'A') {
          const m = /^\/term\/([^/?#]+)/.exec(el.getAttribute('href') ?? '');
          if (m) seen.add(m[1]!);
        }
        if (!SKIP_TAGS.has(el.tagName)) walk(el);
      }
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

/** Hover and keyboard-focus preview card: the entry's names and one-line definition. Touch just follows the link. */
function usePreview(byId: Map<string, GlossaryTerm> | undefined) {
  const [shown, setShown] = useState<{ term: GlossaryTerm; x: number; y: number; below: boolean; arrow: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const hide = () => {
    window.clearTimeout(timer.current);
    setShown(null);
  };
  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, { passive: true, capture: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide, { capture: true });
    };
  }, [shown]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function open(target: EventTarget | null, delay: number) {
    const a = (target as HTMLElement | null)?.closest?.('a[data-term]') as HTMLAnchorElement | null;
    const term = a && byId?.get(a.dataset.term ?? '');
    if (!a || !term) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = a.getBoundingClientRect();
      const below = r.top < 140;
      const cx = r.left + r.width / 2;
      const x = Math.min(Math.max(cx, 150), window.innerWidth - 150);
      // the arrow's distance from the card's start edge (the right one, in RTL): the card is 288px wide and centred on x
      setShown({ term, x, y: below ? r.bottom + 10 : r.top - 10, below, arrow: x + 144 - cx });
    }, delay);
  }
  const handlers = {
    onPointerOver: (e: PointerEvent) => e.pointerType !== 'touch' && open(e.target, 250),
    onPointerOut: (e: PointerEvent) => (e.target as HTMLElement).closest?.('a[data-term]') && hide(),
    onFocus: (e: FocusEvent) => open(e.target, 0),
    onBlur: () => hide(),
  };
  const card = shown && (
    <div
      role="tooltip"
      data-below={shown.below}
      className="term-pop pointer-events-none fixed z-40 w-72 max-w-full rounded-lg border border-bd bg-s1 p-3 text-sm shadow-2"
      style={{ left: shown.x, top: shown.y, transform: `translate(-50%, ${shown.below ? '0' : '-100%'})`, ['--arrow-x' as string]: `${shown.arrow}px` }}
    >
      <div className="font-semibold"><IsoNode>{shown.term.he}</IsoNode></div>
      <div dir="ltr" className="font-latin text-xs text-t2">{shown.term.en}</div>
      <p className="m-0 mt-1 text-t1"><IsoNode>{shown.term.short}</IsoNode></p>
    </div>
  );
  return { handlers, card };
}

/** Build-sanitised HTML with term links and previews. Falls back to the plain HTML until the glossary is there. */
export function LinkedHtml({ html, selfId, className }: { html: string; selfId: string; className?: string }) {
  const links = useTermLinks();
  const linked = useMemo(() => (links ? autolinkHtml(html, links, selfId) : html), [html, links, selfId]);
  const { handlers, card } = usePreview(links?.byId);
  return (
    <div {...handlers}>
      <LessonHtml html={linked} className={className} />
      {card}
    </div>
  );
}

/** A plain Hebrew string with term links (first mention of each entry only), Latin runs isolated. */
export function LinkedText({ text, selfId, className }: { text: string; selfId: string; className?: string }): ReactNode {
  const links = useTermLinks();
  const { handlers, card } = usePreview(links?.byId);
  if (!links) return <span className={className}><IsoNode>{text}</IsoNode></span>;
  const pieces = splitByLinks(text, findLinks(text, links.matcher, new Set([selfId])));
  return (
    <span className={className} {...handlers}>
      {pieces.map((p, i) => (
        <Fragment key={i}>
          {p.id ? (
            <AppLink to={`/term/${p.id}`} data-term={p.id} className="term-link">
              <IsoNode>{p.text}</IsoNode>
            </AppLink>
          ) : (
            <IsoNode>{p.text}</IsoNode>
          )}
        </Fragment>
      ))}
      {card}
    </span>
  );
}

/** The entries whose definition mentions this one, or list it under "see also". */
export function useBacklinks(id: string): GlossaryTerm[] | undefined {
  const links = useTermLinks();
  return useMemo(() => (links ? backlinks(id, links.terms, links.matcher) : undefined), [id, links]);
}
