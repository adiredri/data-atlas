import { useCallback } from 'react';
import { useLocation, useNavigate, type NavigateOptions, type To } from 'react-router';
import { PHONE_QUERY } from '@/ui/device';

/*
  Route-change motion (ADR 0026, U4; content2 UI4). The View Transitions API snapshots the page before and after a
  navigation and animates between the two; the CSS is in src/ui/tokens.css (html[data-vt]). Browsers without it, and
  people who asked for reduced motion, get the instant swap they had before. Only navigations the site starts animate
  (a link click, a menu item, a "go to the exercise" button); the browser's own back and forward buttons already animate
  on phones, and a second animation on top would be noise.

  Two rules keep it from feeling slow or stuck:
  1. Before the old page is frozen, the next page's code (and the data it names) is fetched, for at most WAIT_MS. The
     new snapshot is then the real page instead of a skeleton that pops into content a moment later.
  2. Nothing waits forever and nothing blocks: the page stays clickable while the code loads, a newer navigation
     replaces an older one, and the markers on <html> are always cleared.
*/

export type TransitionKind = 'forward' | 'back' | 'fade' | 'area';

const segments = (p: string) => p.split(/[?#]/)[0]!.split('/').filter(Boolean);

/**
 * Deeper pushes in, shallower slides back, a sibling page only fades, and a move between two top-level areas (path to
 * arena) rises a little. A link marked `go=` (the arena opens the first exercise by itself) counts one level deeper,
 * so the path to the exercise reads as one forward step.
 */
export function transitionKind(from: string, to: string): TransitionKind {
  const a = segments(from);
  const b = segments(to);
  const da = a.length;
  const db = b.length + (/[?&]go=/.test(to) ? 1 : 0);
  if (da <= 1 && db <= 1 && a[0] !== b[0]) return 'area';
  if (db > da) return 'forward';
  if (db < da) return 'back';
  return a[0] === b[0] ? 'fade' : 'area';
}

export function canTransition(): boolean {
  if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function') return false;
  // the device's setting, and the site's own "reduce motion" switch (html[data-motion=reduce], features/prefs)
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.motion !== 'reduce';
}

/**
 * The router renders a navigation as a React transition (a low priority update), so the new page is not in the DOM when
 * `update` returns. The shell calls this from an effect after every location change; a view transition waits for it
 * before it takes the "after" picture, or it would animate from the old page to the old page.
 */
let committed: (() => void) | undefined;
export function announceCommit(): void {
  const done = committed;
  committed = undefined;
  done?.();
}

/** Runs `update` (the router call) inside a view transition when the browser supports one. */
export function withTransition(kind: TransitionKind, update: () => void): void {
  if (!canTransition()) {
    update();
    return;
  }
  const root = document.documentElement;
  root.dataset.vt = kind;
  const done = () => {
    if (root.dataset.vt === kind) delete root.dataset.vt;
  };
  try {
    const t = document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          committed = resolve;
          window.setTimeout(resolve, 800); // the new page is slow to render: show it as it is rather than hold the old one
          update();
        }),
    );
    t.ready.catch(() => undefined); // a skipped transition (hidden tab, a newer one) rejects `ready`; the update still ran
    t.finished.then(done, done);
    window.setTimeout(done, 1500); // never leave the marker behind
  } catch {
    done();
    update();
  }
}

/**
 * Set by the app: fetches the code (and the data) of the page at this address and resolves to the address the click should
 * really go to (a link that says "the first exercise" becomes that exercise once the list is in memory).
 */
type Preparer = (to: string) => Promise<string>;
let preparer: Preparer | undefined;
export function setRoutePreparer(fn: Preparer): void {
  preparer = fn;
}

/** The pages of the phone's tab bar. Moving between two of them is a swap, not a journey: no wait and no animation (ADR 0038). */
export const TAB_ROOTS: ReadonlySet<string> = new Set(['/', '/path', '/arena', '/library', '/more']);
const isTabSwap = (from: string, to: string) => {
  const target = to.split(/[?#]/)[0] || '/';
  return TAB_ROOTS.has(from) && TAB_ROOTS.has(target) && !/[?&]go=/.test(to) && window.matchMedia(PHONE_QUERY).matches;
};

const WAIT_MS = 300;
const SLOW_MS = 120;
let ticket = 0;

/**
 * An animated navigation from `from` to `to`. `update` is the router call and gets the address to go to. A second navigation
 * started while the first still waits for its code wins, and so does the browser's own back button.
 */
export function navigateWithTransition(from: string, to: string, update: (target: string) => void): void {
  if (!canTransition() || isTabSwap(from, to)) {
    ticket++;
    update(to);
    return;
  }
  const mine = ++ticket;
  const here = segments(from).join('/');
  let target = to;
  const run = () => {
    if (mine !== ticket || segments(window.location.pathname).join('/') !== here) return;
    withTransition(transitionKind(from, target), () => update(target));
  };
  const ready = preparer?.(to);
  if (!ready) {
    run();
    return;
  }
  const root = document.documentElement;
  // a thin bar says "working" only when the wait is long enough to notice; it is cleared on every path out
  const slow = window.setTimeout(() => {
    if (mine === ticket) root.dataset.nav = 'pending';
  }, SLOW_MS);
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(slow);
    window.clearTimeout(cap);
    delete root.dataset.nav;
    run();
  };
  const cap = window.setTimeout(settle, WAIT_MS);
  void ready.then(
    (t) => {
      target = t;
      settle();
    },
    settle,
  );
}

/**
 * `useNavigate` for the site's own moves: a new page animates, while a replace (a filter in the address), a number
 * (back) and the same page do not.
 */
export function useAnimatedNavigate(): (to: To, options?: NavigateOptions) => void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useCallback(
    (to, options) => {
      const target = typeof to === 'string' ? to : `${to.pathname ?? pathname}${to.search ?? ''}${to.hash ?? ''}`;
      if (options?.replace || (target.split(/[?#]/)[0] || pathname) === pathname) {
        void navigate(to, options);
        return;
      }
      navigateWithTransition(pathname, target, (t) => void navigate(t === target ? to : t, options));
    },
    [navigate, pathname],
  );
}
