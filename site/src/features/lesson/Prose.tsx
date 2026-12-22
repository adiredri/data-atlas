import { useEffect, useMemo, useRef, useState } from 'react';
import { highlight, Sheet, usePhone, type CodeLang } from '@/ui';
import { TOKEN_CLASS } from '@/ui/highlight';
import { autolinkHtml, usePreview, useTermLinks } from '@/features/library/linked';
import { usePrefs } from '@/features/prefs/store';
import { TermPopoverBody } from '@/features/library/TermPopover';
import './prose.css';

const LANGS: Record<string, CodeLang> = { sql: 'sql', python: 'python', py: 'python' };

/**
 * After the HTML is in the page: colour the code, make tables scroll inside a frame instead of
 * widening the page, and open GitHub links in a new tab. Pure DOM work on already-sanitised HTML.
 */
export function enhance(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('pre').forEach((pre) => {
    // a code block that can scroll sideways must be reachable from the keyboard
    pre.tabIndex = 0;
    pre.setAttribute('role', 'region');
    pre.setAttribute('aria-label', 'קטע קוד');
  });
  root.querySelectorAll<HTMLElement>('pre > code').forEach((code) => {
    if (code.dataset.hl) return;
    const lang = LANGS[(/language-([a-z0-9+-]+)/.exec(code.className) ?? [])[1] ?? ''] ?? 'text';
    const text = code.textContent ?? '';
    code.dataset.hl = '1';
    if (lang === 'text') return;
    code.textContent = '';
    for (const t of highlight(text, lang)) {
      if (t.kind === 'plain') code.append(t.text);
      else {
        const s = document.createElement('span');
        s.className = TOKEN_CLASS[t.kind];
        s.textContent = t.text;
        code.append(s);
      }
    }
  });
  root.querySelectorAll<HTMLElement>('table').forEach((tb) => {
    if (tb.parentElement?.classList.contains('table-wrap')) return;
    const w = document.createElement('div');
    w.className = 'table-wrap';
    w.tabIndex = 0;
    tb.replaceWith(w);
    w.append(tb);
  });
  root.querySelectorAll<HTMLAnchorElement>('a[href^="https://"]').forEach((a) => {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  });
}

interface Open {
  id: string;
  top: number;
  start: number;
  width: number;
}

/** The definition card of a term link in the text (round 8, "termpop"): its body is the library's `TermPopoverBody`. */
function TermPopup({ open, onClose }: { open: Open; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const away = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!ref.current?.contains(t) && !t?.closest('a.term, a.term-link')) onClose();
    };
    const scroll = () => onClose();
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', away);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('scroll', scroll);
    };
  }, [onClose]);
  // wider than the bare placement (300px) so the card has room for its lessons and buttons; kept inside the window
  const width = Math.min(420, window.innerWidth - 24);
  const start = Math.max(12, Math.min(open.start, window.innerWidth - width - 12));
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="הגדרת מונח"
      className="fixed z-30 animate-pop overflow-hidden rounded-xl border border-bd bg-s1 text-sm shadow-2"
      style={{ top: open.top, insetInlineStart: start, width }}
    >
      <TermPopoverBody id={open.id} onClose={onClose} />
    </div>
  );
}

/** Where to put the card: under the link, kept inside the viewport (start = the side reading begins from). */
export function placeCard(rect: { top: number; bottom: number; left: number; right: number }, vw: number, vh: number, rtl = true) {
  const margin = 12;
  const width = Math.min(300, vw - 2 * margin);
  const edge = rtl ? vw - rect.right : rect.left;
  const start = Math.max(margin, Math.min(edge, vw - width - margin));
  const top = Math.min(rect.bottom + 8, Math.max(margin, vh - 200));
  return { top, start, width };
}

export function Prose({ html, className }: { html: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // Wikipedia-style: the first mention of every other glossary entry in this block links to it (plain text until the glossary has loaded)
  const links = useTermLinks();
  const linked = useMemo(() => (links ? autolinkHtml(html, links, '') : html), [html, links]);
  const markup = useMemo(() => ({ __html: linked }), [linked]);
  const [open, setOpen] = useState<Open | null>(null);

  // hover and keyboard focus show the short card, as on an entry page; a click or tap opens the full card below
  const preview = usePreview(links?.byId);
  // a phone has no hover: a tap on a term opens its short card in a bottom sheet
  const phone = usePhone();
  const hover = usePrefs().termHover && !phone ? preview.handlers : undefined;

  useEffect(() => {
    if (ref.current) enhance(ref.current);
  }, [linked]);

  const show = (a: HTMLAnchorElement) => {
    const id = a.dataset.term;
    if (!id) return;
    preview.hide();
    const r = a.getBoundingClientRect();
    setOpen({ id, ...placeCard(r, window.innerWidth, window.innerHeight, document.dir !== 'ltr') });
  };

  return (
    <>
      <div
        ref={ref}
        className={`atlas-prose ${className ?? ''}`}
        dangerouslySetInnerHTML={markup}
        onPointerDown={hover?.onPointerDown}
        onPointerOver={(e) => {
          if (!open) hover?.onPointerOver(e);
        }}
        onPointerOut={hover?.onPointerOut}
        onFocus={(e) => {
          // a focus that follows a mouse click is not a request for the preview
          if (!open && e.target.matches(':focus-visible')) hover?.onFocus(e);
        }}
        onBlur={hover?.onBlur}
        onClick={(e) => {
          const a = (e.target as Element).closest<HTMLAnchorElement>('a.term, a.term-link');
          if (!a) return;
          e.preventDefault();
          show(a);
        }}
        onKeyDown={(e) => {
          const a = (e.target as Element).closest<HTMLAnchorElement>('a.term, a.term-link');
          if (a && e.key === ' ') {
            e.preventDefault();
            show(a);
          }
        }}
      />
      {preview.card}
      {open && !phone && <TermPopup open={open} onClose={() => setOpen(null)} />}
      {phone && (
        <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)} title="הגדרת מונח" hideTitle hideClose fit>
          {open && (
            <div className="-mx-4">
              <TermPopoverBody id={open.id} onClose={() => setOpen(null)} />
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}

/** Splits a section's HTML into the paragraphs of the "explain simpler" layer and the rest (see AUTHORING.md section 2). */
export function splitSimpler(html: string): { before: string; simpler: string | null; after: string } {
  const re = /<p><strong>תסביר יותר פשוט\.<\/strong>[\s\S]*?<\/p>/;
  const m = re.exec(html);
  if (!m) return { before: html, simpler: null, after: '' };
  return { before: html.slice(0, m.index), simpler: m[0], after: html.slice(m.index + m[0].length) };
}
