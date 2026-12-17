import { flushSync } from 'react-dom';

/*
  Route-change motion (ADR 0026, U4). The View Transitions API snapshots the page before and after a navigation and
  animates between the two; the CSS is in src/ui/tokens.css (html[data-vt]). Browsers without it, and people who
  asked for reduced motion, get the instant swap they had before. Only clicks on links animate: the browser's own
  back and forward buttons already animate on phones, and a second animation on top would be noise.
*/

export type TransitionKind = 'forward' | 'back' | 'fade';

const depth = (p: string) => p.split(/[?#]/)[0]!.split('/').filter(Boolean).length;

/** List to detail pushes in, detail to list slides back, a sibling page (tab to tab) only fades. */
export function transitionKind(from: string, to: string): TransitionKind {
  const a = depth(from);
  const b = depth(to);
  return b > a ? 'forward' : b < a ? 'back' : 'fade';
}

export function canTransition(): boolean {
  if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Runs `update` (a synchronous navigation) inside a view transition when the browser supports one. */
export function withTransition(kind: TransitionKind, update: () => void): void {
  if (!canTransition()) {
    update();
    return;
  }
  const root = document.documentElement;
  root.dataset.vt = kind;
  const t = document.startViewTransition(() => flushSync(update));
  const done = () => {
    if (root.dataset.vt === kind) delete root.dataset.vt;
  };
  t.finished.then(done, done);
}
