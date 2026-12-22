import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { AppLink, IsoNode } from '@/ui';
import { LessonHtml } from '@/content/LessonHtml';
import { backlinks, buildMatcher, findLinks, splitByLinks, type Matcher } from './autolink';
import { loadGlossary } from './data';
import { FloatingCard, type AnchorRect } from './FloatingCard';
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

const PopoverBody = lazy(() => import('./TermPopover').then((m) => ({ default: m.TermPopoverBody })));

interface Shown {
  term: GlossaryTerm;
  anchor: AnchorRect;
  /** a tap on a touch screen: the card is a dialog with the lessons and the link to the entry, not a hover preview */
  touch: boolean;
}

/**
 * The card of a term link in the text. A mouse hover or keyboard focus shows the short preview (names and one line); a tap on a
 * touch screen opens the same card as a lesson does (the entry, its lessons, a link to the full page) instead of leaving the
 * page. The card is drawn through a portal (FloatingCard), so nothing on the page can hide it.
 */
export function usePreview(byId: Map<string, GlossaryTerm> | undefined) {
  const [shown, setShown] = useState<Shown | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const cardRef = useRef<HTMLDivElement>(null);
  const lastPointer = useRef('mouse');
  const hide = () => {
    window.clearTimeout(timer.current);
    setShown(null);
  };
  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    const onScroll = (e: Event) => {
      if (!cardRef.current?.contains(e.target as Node)) hide();
    };
    const away = (e: globalThis.PointerEvent) => {
      const t = e.target as Element | null;
      if (!cardRef.current?.contains(t) && !t?.closest?.('a[data-term]')) hide();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    if (shown.touch) document.addEventListener('pointerdown', away);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('pointerdown', away);
    };
  }, [shown]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function open(target: EventTarget | null, delay: number, touch = false) {
    const a = (target as HTMLElement | null)?.closest?.('a[data-term]') as HTMLAnchorElement | null;
    const term = a && byId?.get(a.dataset.term ?? '');
    if (!a || !term) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = a.getBoundingClientRect();
      setShown({ term, anchor: { top: r.top, bottom: r.bottom, left: r.left, right: r.right }, touch });
    }, delay);
  }
  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      lastPointer.current = e.pointerType;
    },
    onPointerOver: (e: PointerEvent) => e.pointerType !== 'touch' && open(e.target, 250),
    onPointerOut: (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && (e.target as HTMLElement).closest?.('a[data-term]')) hide();
    },
    onFocus: (e: FocusEvent) => lastPointer.current !== 'touch' && open(e.target, 0),
    onBlur: () => {
      if (!shown?.touch) hide();
    },
    // capture, so the router's own link handler never sees the tap that only opens the card
    onClickCapture: (e: MouseEvent) => {
      if (lastPointer.current !== 'touch') return;
      const a = (e.target as HTMLElement).closest?.('a[data-term]') as HTMLAnchorElement | null;
      if (!a || !byId?.has(a.dataset.term ?? '')) return;
      e.preventDefault();
      e.stopPropagation();
      open(a, 0, true);
    },
  };
  const card = shown && (
    shown.touch ? (
      <FloatingCard role="dialog" label="הגדרת מונח" anchor={shown.anchor} width={360} interactive cardRef={cardRef} className="rounded-xl">
        <div className="overflow-hidden rounded-xl">
          <Suspense fallback={<div className="p-4 text-sm text-t2">טוען הגדרה…</div>}>
            <PopoverBody id={shown.term.id} onClose={hide} />
          </Suspense>
        </div>
      </FloatingCard>
    ) : (
      <FloatingCard role="tooltip" anchor={shown.anchor} cardRef={cardRef} className="p-3">
        <div className="font-semibold"><IsoNode>{shown.term.he}</IsoNode></div>
        <div dir="ltr" className="font-latin text-xs text-t2">{shown.term.en}</div>
        <p className="m-0 mt-1 text-t1"><IsoNode>{shown.term.short}</IsoNode></p>
      </FloatingCard>
    )
  );
  return { handlers, card, hide };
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
