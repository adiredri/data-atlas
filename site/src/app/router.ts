import { matchPath } from 'react-router';
import type { PreloadableRoute } from './lazyRoute';
import type { Crumb } from '@/ui';

/*
  Path routes (`/lesson/m05-l3`, `/term/orchestration`, `/ui`). Vercel rewrites every path to
  index.html (see vercel.json) and React Router takes over in the browser.
  Each feature folder declares its routes in its manifest; there is no central routes file.
*/

export type Params = Record<string, string | undefined>;

export interface RouteDef {
  /** a React Router path pattern, e.g. `/ui` or `/lesson/:id` */
  path: string;
  /** the nav area that should look active on this page (null for none) */
  area: string | null;
  title: string | ((params: Params) => string);
  /** the title in the desktop top bar (round 4, R1) when it should differ from the page title: a page that is one entry of a list shows the list's name. Defaults to `title`. */
  barTitle?: string | ((params: Params) => string);
  crumbs?: (params: Params) => Crumb[];
  /**
   * Routes that share a stable key stay one mounted page when you move between them (the library and its entry sheet), so the
   * list keeps its scroll and state instead of being rebuilt. They must also share one `component`.
   */
  stableKey?: string;
  /** below this window width (px) the desktop sidebar starts as a rail on this page, for pages that need the room */
  railBelow?: number;
  component: PreloadableRoute<{ params: Params }>;
  /** data the page needs at once (the arena's list): started with the code when a link to the page is hovered, focused or tapped */
  warm?: (to: string) => Promise<unknown> | void;
  /**
   * A link that names a page by intent (`/arena?go=1`) can say which page it really means, once `warm` has finished and
   * the data is in memory: the click then goes straight there, so the animation ends on the destination.
   */
  resolve?: (to: string) => string | undefined;
}

export interface Matched {
  def: RouteDef;
  params: Params;
}

/** Strips a trailing slash (except for "/") so `/ui/` and `/ui` are the same page. */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

/** Static routes win over parameterised ones, so `/lesson/new` beats `/lesson/:id`. */
export function matchRoute(pathname: string, defs: RouteDef[]): Matched | null {
  const p = normalizePath(pathname);
  const sorted = [...defs].sort((a, b) => Number(a.path.includes(':') || a.path.includes('*')) - Number(b.path.includes(':') || b.path.includes('*')));
  for (const def of sorted) {
    const m = matchPath({ path: def.path, end: true }, p);
    if (m) return { def, params: m.params as Params };
  }
  return null;
}

export function resolveTitle(m: Matched): string {
  return typeof m.def.title === 'function' ? m.def.title(m.params) : m.def.title;
}

/** The title shown in the desktop top bar: the route's `barTitle`, else its page title. */
export function resolveBarTitle(m: Matched): string {
  const t = m.def.barTitle ?? m.def.title;
  return typeof t === 'function' ? t(m.params) : t;
}
