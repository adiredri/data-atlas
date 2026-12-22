import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/*
  The browser's back and forward buttons return to where the reader was. The browser cannot do it alone here: a page is
  drawn after its data arrives, and on a wide screen it scrolls inside panes rather than in the window. So every scroll is
  noted under the history entry it happened on, and a return to that entry puts the window and the panes back once their
  content is tall enough.
*/

interface Spot {
  top: number;
  left: number;
}
/** history entry → element address ('' is the window) → position. An entry is its key and path: entries the router did not make (a raw #anchor) share one key. */
const saved = new Map<string, Map<string, Spot>>();
const WINDOW = '';
/** how long to wait for a page to be tall enough, and how long to hold the position once it is (a page may reset itself) */
const WAIT_MS = 3000;
const HOLD_MS = 300;
const USER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** An element's address inside <main>: child indexes, which are the same when the same page is drawn again. */
function addressOf(el: Element, root: Element): string | null {
  const path: number[] = [];
  for (let n = el; n !== root; ) {
    const parent = n.parentElement;
    if (!parent) return null;
    path.push(Array.prototype.indexOf.call(parent.children, n));
    n = parent;
  }
  return path.reverse().join('.');
}

const elementAt = (address: string, root: Element): Element | undefined =>
  address.split('.').reduce<Element | undefined>((el, i) => el?.children[Number(i)], root);

function restore(spots: Map<string, Spot>): () => void {
  const deadline = performance.now() + WAIT_MS;
  let held = 0;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const type of USER_INPUT) window.removeEventListener(type, stop, true);
  };
  const tick = () => {
    const root = document.getElementById('main-content');
    let all = true;
    for (const [address, { top, left }] of spots) {
      const el = address === WINDOW ? document.documentElement : root && elementAt(address, root);
      if (!el) {
        all = false;
        continue;
      }
      if (Math.abs(el.scrollTop - top) > 1 || Math.abs(el.scrollLeft - left) > 1) {
        el.scrollTo?.({ top, left, behavior: 'instant' });
        if (Math.abs(el.scrollTop - top) > 1) all = false;
      }
    }
    const now = performance.now();
    held = all ? held || now : 0;
    if (now >= deadline || (held && now - held >= HOLD_MS)) stop();
    else frame = requestAnimationFrame(tick);
  };
  for (const type of USER_INPUT) window.addEventListener(type, stop, { capture: true, passive: true });
  frame = requestAnimationFrame(tick);
  return stop;
}

/** Mounted once, by the shell. */
export function useScrollMemory(): void {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const entry = `${key} ${pathname}`;
  const at = useRef({ entry, pathname });

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    const onScroll = (e: Event) => {
      const root = document.getElementById('main-content');
      let address: string | null = null;
      let el: Element | null = null;
      if (e.target === document) {
        address = WINDOW;
        el = document.documentElement;
      } else if (e.target instanceof Element && root?.contains(e.target)) {
        el = e.target;
        address = addressOf(el, root);
      }
      if (address === null || !el) return;
      let spots = saved.get(at.current.entry);
      if (!spots) saved.set(at.current.entry, (spots = new Map()));
      spots.set(address, { top: el.scrollTop, left: el.scrollLeft });
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, []);

  useLayoutEffect(() => {
    const from = at.current;
    if (from.entry === entry) return;
    at.current = { entry, pathname };
    // a filter or a lesson part rewrites the address: the entry changes its key but the reader has not moved
    if (type === 'REPLACE' && from.pathname === pathname) {
      const spots = saved.get(from.entry);
      if (spots) saved.set(entry, new Map(spots));
    }
    const back = type === 'POP' ? saved.get(entry) : undefined;
    if (back) return restore(new Map(back));
  }, [entry, pathname, type]);
}
