import { normalizeName, termAt, type Matcher } from '@/features/library/autolink';

/*
  From a point on the screen to the glossary term written there. Nothing in the page is changed: the browser says which
  character is under the pointer, the matcher reads the words around it, and a Range marks where they are.
*/

/** Where no card opens: typing places, code blocks, places with a card or a title of their own, and opted-out regions. */
const SKIP =
  'input,textarea,select,option,[contenteditable]:not([contenteditable="false"]),[role="textbox"],pre,kbd,.cm-editor,.xterm,a[data-term],[title],[data-no-terms],[data-floating-card],[role="tooltip"]';
/** inline code and table headers name a thing only when the whole of them is that name (`MERGE`, `VACUUM`) */
const WHOLE = 'code,th';

/** Names of entries that in running text are almost always just a word. Normalised form (see normalizeName). */
export const ORDINARY: ReadonlySet<string> = new Set<string>([]);

export interface Hit {
  id: string;
  range: Range;
}

type CaretDocument = Document & {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

function caretAt(x: number, y: number): { node: Node; offset: number } | undefined {
  const d = document as CaretDocument;
  if (d.caretPositionFromPoint) {
    const p = d.caretPositionFromPoint(x, y);
    return p ? { node: p.offsetNode, offset: p.offset } : undefined;
  }
  const r = d.caretRangeFromPoint?.(x, y);
  return r ? { node: r.startContainer, offset: r.startOffset } : undefined;
}

export const inRects = (rects: Iterable<DOMRect>, x: number, y: number, slack = 1) =>
  [...rects].some((r) => x >= r.left - slack && x <= r.right + slack && y >= r.top - slack && y <= r.bottom + slack);

/** May a card open for text inside this element at all? (Checked before the glossary is downloaded.) */
export const allowed = (el: Element) => !el.closest(SKIP);

export function pickTerm(el: Element, x: number, y: number, matcher: Matcher, selfId?: string): Hit | undefined {
  if (!allowed(el)) return undefined;
  const caret = caretAt(x, y);
  if (!caret || caret.node.nodeType !== Node.TEXT_NODE || !el.contains(caret.node)) return undefined;
  const text = caret.node.textContent ?? '';
  const found = termAt(text, caret.offset, matcher, ORDINARY);
  if (!found) return undefined;
  if (found.id === selfId || found.id === el.closest('[data-term-self]')?.getAttribute('data-term-self')) return undefined;
  const whole = caret.node.parentElement?.closest(WHOLE);
  if (whole && normalizeName(whole.textContent ?? '') !== normalizeName(text.slice(found.start, found.end))) return undefined;
  const range = document.createRange();
  range.setStart(caret.node, found.start);
  range.setEnd(caret.node, found.end);
  // the caret snaps to the nearest character even over empty space, so the pointer must really be on the word
  return inRects(range.getClientRects(), x, y) ? { id: found.id, range } : undefined;
}
