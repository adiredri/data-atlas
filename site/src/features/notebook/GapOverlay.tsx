import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { NotebookPen, TextQuote } from 'lucide-react';
import { cn, useDevice } from '@/ui';
import { registerShortcuts } from '@/features/prefs/shortcuts';
import { captureContext, type GapContext } from './context';
import { openGapEvent, type OpenGapDetail } from './events';
import { MAX_QUOTE } from './model';

interface Pill {
  top: number;
  /** distance from the inline-start edge (the right edge in Hebrew) */
  start: number;
}

// the composer (form, dialog) loads on first open, not with the shell (initial JS budget)
const GapComposer = lazy(() => import('./GapComposer').then((m) => ({ default: m.GapComposer })));

const SELECTION_ROOT = '#main-content';

/**
 * Mounted on every page:
 *  - the floating "חסר לי כאן" button (the page and the nearest heading are attached automatically),
 *  - a small "הוסף למחברת" action next to selected text in the page,
 *  - the Alt+Shift+G shortcut.
 */
export default function GapOverlay() {
  const device = useDevice();
  // a phone has no floating button (it covered cards and the tab bar): the avatar sheet has "חסר לי כאן"
  const hideFab = device === 'phone';
  const [open, setOpen] = useState(false);
  // stays true after the first open, so closing keeps the composer mounted for its exit animation
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);
  const [context, setContext] = useState<GapContext>(() => captureContext(null));
  const [initial, setInitial] = useState<OpenGapDetail>({});
  const [pill, setPill] = useState<Pill | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const openWith = useCallback((detail: OpenGapDetail = {}, selection?: Selection | null) => {
    setContext(captureContext(selection));
    setInitial(detail);
    setPill(null);
    setOpen(true);
  }, []);

  useEffect(() => registerShortcuts({ id: 'notebook', title: 'מחברת חסרים', items: [{ keys: 'Alt Shift G', label: 'חסר לי כאן' }] }), []);

  useEffect(() => {
    const onOpen = (e: Event) => openWith((e as CustomEvent<OpenGapDetail>).detail ?? {}, window.getSelection());
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === 'KeyG') {
        e.preventDefault();
        openWith({}, window.getSelection());
      }
    };
    window.addEventListener(openGapEvent, onOpen);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(openGapEvent, onOpen);
      window.removeEventListener('keydown', onKey);
    };
  }, [openWith]);

  // the selection action: appears under a short selection inside the page's main area
  useEffect(() => {
    const update = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const sel = window.getSelection();
        const root = document.querySelector(SELECTION_ROOT);
        if (!sel || sel.isCollapsed || !root || !sel.anchorNode || !root.contains(sel.anchorNode)) return setPill(null);
        const len = sel.toString().trim().length;
        if (len < 3 || len > MAX_QUOTE) return setPill(null);
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        const coarse = window.matchMedia('(pointer: coarse)').matches;
        // a phone shows its own handles and menu around the selection, so leave more room there
        const top = Math.min(rect.bottom + (coarse ? 36 : 8), window.innerHeight - 64);
        const start = Math.max(8, document.documentElement.clientWidth - rect.right);
        setPill({ top, start });
      }, 250);
    };
    document.addEventListener('selectionchange', update);
    return () => {
      document.removeEventListener('selectionchange', update);
      clearTimeout(timer.current);
    };
  }, []);

  return (
    <>
      {!hideFab && <div className="pointer-events-none fixed bottom-0 inset-x-0 z-20 flex justify-end px-3 pb-4 safe-ps safe-pe">
        {/* a small round icon in the corner; the label slides out on hover or focus, so it never sits on top of a card */}
        <button
          type="button"
          onClick={() => openWith({}, window.getSelection())}
          aria-keyshortcuts="Alt+Shift+G"
          aria-label="חסר לי כאן"
          title="חסר לי כאן (Alt+Shift+G)"
          className={cn(
            'group motion-press pointer-events-auto inline-flex h-ctl items-center gap-0 overflow-hidden rounded-full border border-bd bg-glass px-2.5 text-sm font-semibold text-t1 shadow-2',
            'backdrop-blur-glass transition-[gap,background-color] hover:gap-2 hover:bg-s2 focus-visible:gap-2 active:scale-(--press-scale)',
          )}
        >
          <NotebookPen className="size-4 shrink-0 text-pri-ink" aria-hidden="true" />
          <span aria-hidden="true" className="max-w-0 whitespace-nowrap opacity-0 transition-[max-width,opacity] group-hover:max-w-32 group-hover:opacity-100 group-focus-visible:max-w-32 group-focus-visible:opacity-100">חסר לי כאן</span>
        </button>
      </div>}

      {pill && !open && (
        <button
          type="button"
          // keep the selection alive while the button is pressed, then open with it
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openWith({}, window.getSelection())}
          style={{ top: pill.top, insetInlineStart: pill.start }}
          className="motion-press fixed z-30 inline-flex min-h-touch items-center gap-2 rounded-full bg-t1 px-4 text-sm font-semibold text-bg shadow-2 lg:min-h-ctl"
        >
          <TextQuote className="size-4" aria-hidden="true" />
          הוסף למחברת
        </button>
      )}

      {(open || opened) && (
        <Suspense fallback={null}>
          <GapComposer open={open} onOpenChange={setOpen} context={context} initial={initial} />
        </Suspense>
      )}
    </>
  );
}
