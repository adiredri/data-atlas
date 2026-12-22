import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useAnimatedNavigate } from '@/app/transition';
import { buildMatcher } from '@/features/library/autolink';
import { loadGlossary } from '@/features/library/data';
import { FloatingCard, type AnchorRect } from '@/features/library/FloatingCard';
import type { TermLinks } from '@/features/library/linked';
import type { GlossaryTerm } from '@/features/library/types';
import { usePrefs } from '@/features/prefs/store';
import { IsoNode } from '@/ui';
import { allowed, inRects, pickTerm, type Hit } from './pick';
import './termhover.css';

/** how long the pointer has to rest on a word */
const REST_MS = 300;
const HIGHLIGHT = 'term-hover';

interface Shown {
  term: GlossaryTerm;
  anchor: AnchorRect;
}

let built: TermLinks | undefined;
/** as the links in the text, plus the two-letter acronyms (AI, BI, CI) */
function hoverLinks(terms: GlossaryTerm[]): TermLinks {
  if (built?.terms !== terms) built = { terms, matcher: buildMatcher(terms, 2), byId: new Map(terms.map((t) => [t.id, t] as const)) };
  return built;
}

function mark(range: Range | null) {
  if (typeof Highlight === 'undefined' || !CSS.highlights) return;
  if (range) CSS.highlights.set(HIGHLIGHT, new Highlight(range));
  else CSS.highlights.delete(HIGHLIGHT);
}

/**
 * One layer for the whole site: rest the mouse on a glossary term anywhere and its short card opens. It is an extra for
 * mouse and pen only (touch has no hover); the library search stays the way there for keyboard and screen readers.
 * The card does not take the pointer, so a link or button under the word still gets the click. It stays while the
 * pointer is on the word or over the card, and Escape closes it (WCAG 1.4.13).
 */
export default function TermHover() {
  const on = usePrefs().termHover;
  return on ? <Layer /> : null;
}

function Layer() {
  const { pathname } = useLocation();
  const navigate = useAnimatedNavigate();
  const [shown, setShown] = useState<Shown | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const go = useRef(navigate);
  useEffect(() => {
    go.current = navigate;
  }, [navigate]);

  useEffect(() => {
    const selfId = /^\/term\/([^/]+)/.exec(pathname)?.[1];
    let links: TermLinks | undefined;
    let timer: number | undefined;
    let open: Hit | undefined;
    let rects: DOMRect[] = [];
    let box: DOMRect | undefined;
    // closed with Escape: the same word stays closed until the pointer leaves it
    let muted: DOMRect[] = [];
    let turn = 0;

    const stop = () => {
      window.clearTimeout(timer);
      turn++;
    };
    const hide = () => {
      stop();
      if (!open) return;
      open = undefined;
      box = undefined;
      mark(null);
      setShown(null);
    };
    const rest = async (el: Element, x: number, y: number) => {
      const mine = ++turn;
      if (!el.isConnected || !allowed(el)) return;
      // the glossary is downloaded on the first rest over text, not before
      if (!links) {
        if (!el.textContent?.trim()) return;
        try {
          links = hoverLinks(await loadGlossary());
        } catch {
          return;
        }
        if (mine !== turn) return;
      }
      const hit = pickTerm(el, x, y, links.matcher, selfId);
      const term = hit && links.byId.get(hit.id);
      if (!hit || !term) return;
      open = hit;
      rects = [...hit.range.getClientRects()];
      box = undefined;
      const r = hit.range.getBoundingClientRect();
      mark(hit.range);
      setShown({ term, anchor: { top: r.top, bottom: r.bottom, left: r.left, right: r.right } });
    };
    /** on the word, on the card, or in the gap between them */
    const near = (x: number, y: number) => {
      if (inRects(rects, x, y, 2)) return true;
      box ??= card.current?.getBoundingClientRect();
      const word = rects[0];
      if (!box || !word || !box.width) return false;
      const gap = new DOMRect(word.left, Math.min(word.bottom, box.bottom), word.width, Math.max(0, Math.max(word.top, box.top) - Math.min(word.bottom, box.bottom)));
      return inRects([box, gap], x, y, 2);
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const { clientX: x, clientY: y } = e;
      if (open) {
        if (near(x, y)) return;
        hide();
      }
      stop();
      if (muted.length) {
        if (inRects(muted, x, y, 2)) return;
        muted = [];
      }
      // a pressed button means a drag or a text selection
      if (e.buttons || !(e.target instanceof Element)) return;
      const el = e.target;
      timer = window.setTimeout(() => void rest(el, x, y), REST_MS);
    };
    const key = (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === 'Escape') {
        muted = rects;
        e.preventDefault();
        e.stopPropagation();
        hide();
      } else if (e.key === 'Enter' && e.altKey) {
        const { id } = open;
        e.preventDefault();
        hide();
        go.current(`/term/${id}`);
      }
    };
    const passive = { passive: true, capture: true } as const;
    document.addEventListener('pointermove', move, passive);
    document.addEventListener('pointerdown', hide, passive);
    document.addEventListener('scroll', hide, passive);
    document.documentElement.addEventListener('pointerleave', hide);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', hide);
    return () => {
      hide();
      document.removeEventListener('pointermove', move, passive);
      document.removeEventListener('pointerdown', hide, passive);
      document.removeEventListener('scroll', hide, passive);
      document.documentElement.removeEventListener('pointerleave', hide);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', hide);
    };
  }, [pathname]);

  if (!shown) return null;
  const { term } = shown;
  return (
    // data-floating-card is set by FloatingCard, so the layer never explains its own card
    <FloatingCard role="tooltip" anchor={shown.anchor} cardRef={card} className="p-3">
      <div className="font-semibold">
        <IsoNode>{term.he}</IsoNode>
      </div>
      <div dir="ltr" className="font-latin text-xs text-t2">
        {term.en}
      </div>
      <p className="m-0 mt-1 text-t1">
        <IsoNode>{term.short}</IsoNode>
      </p>
      <p className="m-0 mt-2 border-t border-bd pt-1.5 text-xs text-t2">
        לערך המלא: <bdi dir="ltr">Alt+Enter</bdi> · לסגירה: <bdi dir="ltr">Esc</bdi>
      </p>
    </FloatingCard>
  );
}
