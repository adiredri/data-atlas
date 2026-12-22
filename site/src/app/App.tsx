import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Direction } from 'radix-ui';
import { BrowserRouter, HashRouter, Link, Navigate, useLocation, useNavigate } from 'react-router';
import type { MouseEvent } from 'react';
import { LogIn } from 'lucide-react';
import {
  AppShell,
  BrandMark,
  DeviceProvider,
  IconButton,
  LinkProvider,
  SkeletonBlock,
  ToastProvider,
  isInternalPath,
  usePhone,
  type LinkProps,
  type SearchResult,
} from '@/ui';
import { useAuth } from '@/platform/auth/store';
import { isGateOpen, welcomeUrl } from '@/platform/auth/gate';
import { AREA_BY_ID, AREA_BY_PATH, PHONE_TAB_ITEMS, RESERVED_PAGES, SIDEBAR_ITEMS, TAB_ITEMS, phoneTabOf } from './areas';
import { registry } from './features';
import { navProvider } from './navSearch';
import { AreaPlaceholder, NotFound } from './pages/Placeholders';
import { PageErrorBoundary } from './PageErrorBoundary';
import { matchRoute, normalizePath, resolveBarTitle, resolveTitle } from './router';
import { useBarTitleOverride } from './barTitle';
import { useScrollMemory } from './scrollMemory';
import { TAB_ROOTS, announceCommit, navigateWithTransition, setRoutePreparer, useAnimatedNavigate } from './transition';
import { KeptPages } from './KeptPages';
import { OPEN_SEARCH } from '@/ui/openSearch';
import { PHONE_QUERY } from '@/ui/device';

const SITE = 'אטלס הדאטה';

// the term card on hover, over every page; fetched once the browser is idle
const TermHover = lazy(() => import('@/features/termhover/TermHover'));

// the palette opens on a key or a click, so its code is fetched then (or when the pointer nears the search button)
const loadPalette = () => import('@/ui/CommandPalette');
const CommandPalette = lazy(() => loadPalette().then((m) => ({ default: m.CommandPalette })));

/**
 * Fetches a page's code and the data it names ahead of the click, so the click renders at once instead of showing the
 * skeleton, and resolves to the address the click should really go to (see RouteDef.resolve).
 */
async function prepareRoute(to: string, hops = 0): Promise<string> {
  const m = matchRoute(normalizePath(to.split(/[?#]/)[0] ?? ''), registry.routes);
  if (!m) return to;
  await Promise.allSettled([m.def.component.preload(), m.def.warm?.(to)]);
  const next = m.def.resolve?.(to);
  return next && next !== to && hops < 2 ? prepareRoute(next, hops + 1) : to;
}
setRoutePreparer(prepareRoute);

/** Router-aware link for the UI library: client-side navigation, and an external-looking `to` is refused. */
function RouterLink({ to, onClick, onPointerEnter, onFocus, onTouchStart, ...rest }: LinkProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const target = isInternalPath(to) ? to : '/';

  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    const plain = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && (!rest.target || rest.target === '_self') && !rest.download;
    if (e.defaultPrevented || !plain || (target.split(/[?#]/)[0] ?? '') === pathname) return;
    e.preventDefault();
    navigateWithTransition(pathname, target, (t) => void navigate(t));
  };

  return (
    <Link
      to={target}
      {...rest}
      onClick={click}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') void prepareRoute(target);
        onPointerEnter?.(e);
      }}
      onFocus={(e) => {
        void prepareRoute(target);
        onFocus?.(e);
      }}
      onTouchStart={(e) => {
        void prepareRoute(target);
        onTouchStart?.(e);
      }}
    />
  );
}
const renderLink = (props: LinkProps) => <RouterLink {...props} />;

/** Reserved by the shell until the accounts workstream provides the real ones through its manifest. */
function DefaultAccountMenu() {
  const navigate = useAnimatedNavigate();
  return (
    <IconButton label="התחברות" variant="secondary" onClick={() => navigate('/login')}>
      <LogIn />
    </IconButton>
  );
}

function Shell() {
  const { pathname, search } = useLocation();
  useScrollMemory();
  const auth = useAuth();
  const navigate = useAnimatedNavigate();
  const path = normalizePath(pathname);
  const matched = useMemo(() => matchRoute(path, registry.routes), [path]);
  const area = AREA_BY_PATH.get(path);
  const reserved = RESERVED_PAGES[path];
  const [paletteOpen, setPaletteState] = useState(false);
  /** once opened the palette stays mounted (closed), so Radix can play its exit animation */
  const [paletteSeen, setPaletteSeen] = useState(false);
  const setPaletteOpen = useCallback((open: boolean) => {
    if (open) setPaletteSeen(true);
    setPaletteState(open);
  }, []);
  const [scrolled, setScrolled] = useState(false);
  // the phone keeps the pages of its tab bar mounted, each at its own scroll position (KeptPages)
  const phone = usePhone();
  const tabRoot = !phone || !matched ? null : TAB_ROOTS.has(path) ? path : matched.def.stableKey ? (registry.routes.find((r) => r.stableKey === matched.def.stableKey && TAB_ROOTS.has(r.path))?.path ?? null) : null;
  // a tab returns to the filters it was left with
  const [tabSearch, setTabSearch] = useState<Record<string, string>>({});
  if (tabRoot === path && (tabSearch[path] ?? '') !== search) setTabSearch({ ...tabSearch, [path]: search });
  const phoneTabs = useMemo(() => PHONE_TAB_ITEMS.map((t) => ({ ...t, to: t.to + (tabSearch[t.to] ?? '') })), [tabSearch]);
  const tabScroll = useRef(new Map<string, number>());
  const tabShown = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (tabRoot && tabRoot !== tabShown.current) window.scrollTo(0, tabScroll.current.get(tabRoot) ?? 0);
    tabShown.current = tabRoot;
  }, [tabRoot]);
  const first = useRef(true);

  // a view transition takes its "after" picture once the new page is in the DOM (see transition.ts)
  useEffect(() => announceCommit(), [pathname, search]);

  const providers = useMemo(() => [navProvider, ...registry.providers], []);
  const AccountMenu = registry.slots.accountMenu ?? DefaultAccountMenu;
  const Notifications = registry.slots.notifications;
  const SidebarProfile = registry.slots.sidebarProfile;
  const onMiss = useCallback((q: string) => registry.searchMissHandlers.forEach((h) => h(q)), []);

  const [hoverReady, setHoverReady] = useState(false);
  // fetch the palette's code when the browser is idle, so the first "/" or click opens it at once
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2000));
    idle(() => {
      void loadPalette();
      setHoverReady(true);
      // the tabs of the phone bar open at once: their code and first data are fetched while nothing else happens
      const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      if (window.matchMedia(PHONE_QUERY).matches && !saveData) for (const p of TAB_ROOTS) void prepareRoute(p);
    });
  }, []);

  // global shortcuts: "/" and ⌘K / Ctrl+K open the palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    const onOpen = () => setPaletteOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_SEARCH, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_SEARCH, onOpen);
    };
  }, [setPaletteOpen]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 4);
      if (tabShown.current) tabScroll.current.set(tabShown.current, window.scrollY);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const title = matched ? resolveTitle(matched) : (area?.label ?? reserved?.label ?? 'הדף לא נמצא');
  const titleOverride = useBarTitleOverride(path);
  const barTitle = titleOverride?.label ?? (matched ? resolveBarTitle(matched) : title);
  const activeAreaDef = AREA_BY_ID.get(matched ? (matched.def.area ?? '') : (area?.id ?? reserved?.area ?? ''));
  const stableKey = matched?.def.stableKey;
  const lastStable = useRef<string | undefined>(undefined);
  // the one writer of the tab title: a page that knows its entry's name (useBarTitle) beats the route's own
  const tabTitle = titleOverride?.doc ?? titleOverride?.label ?? title;
  useEffect(() => {
    document.title = path === '/' ? SITE : `${tabTitle} · ${SITE}`;
  }, [path, tabTitle]);
  useEffect(() => {
    // moving between routes of one stable page (the library and its entry sheet) is not a page change: stay where you are
    const sameStable = stableKey !== undefined && lastStable.current === stableKey;
    lastStable.current = stableKey;
    // after a route change, start at the top and let keyboard and screen-reader users land on the page
    if (first.current) {
      first.current = false;
      return;
    }
    if (sameStable) return;
    if (!tabRoot) window.scrollTo(0, 0);
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [path, stableKey, tabRoot]);

  // /sql, /python and /git open the path map with a topic filter (/path?t=sql): the sidebar keeps that academy as the current item
  const topic = path === '/path' ? new URLSearchParams(search).get('t') : null;
  const activeArea = topic === 'sql' || topic === 'python' || topic === 'git' ? topic : matched ? matched.def.area : (area?.id ?? reserved?.area ?? null);
  const crumbs = matched?.def.crumbs?.(matched.params);
  // round 9 (G6): the top bar reads "area › sub-area › item". The page's own crumbs win; else the route's (without the last, the
  // title itself); a page below an area's landing page always starts with the area, so the way up is never missing.
  const barCrumbs = useMemo(() => {
    const own = titleOverride?.crumbs ?? (crumbs?.slice(0, -1).filter((c): c is { label: string; to: string } => Boolean(c.to)) ?? []);
    const areaCrumb = activeAreaDef && path !== activeAreaDef.path && path !== '/' ? { label: activeAreaDef.label, to: activeAreaDef.path } : undefined;
    const list = areaCrumb && !own.some((c) => c.to === areaCrumb.to) ? [areaCrumb, ...own] : own;
    return list.filter((c) => c.label !== barTitle).slice(-2);
  }, [titleOverride, crumbs, activeAreaDef, path, barTitle]);
  const onSelect = useCallback((r: SearchResult) => navigate(isInternalPath(r.to) ? r.to : '/'), [navigate]);

  let page;
  if (matched) {
    const Page = matched.def.component;
    page = <Page params={matched.params} />;
  } else if (area) {
    page = <AreaPlaceholder title={area.label} hint={area.blurb} icon={area.icon} />;
  } else if (reserved) {
    page = <AreaPlaceholder title={reserved.label} hint={reserved.blurb} />;
  } else {
    page = <NotFound />;
  }

  // signed-out visitors see only the launch page and the account pages, drawn without the site shell
  const bare = path === '/welcome' || path === '/login' || path === '/signup' || (path === '/recover' && auth.status !== 'authed');
  const open = isGateOpen();
  if (!bare && !open && auth.status === 'loading') {
    return (
      <div role="status" aria-label="טוען" className="grid min-h-dvh place-items-center bg-bg">
        <BrandMark className="size-10 animate-pulse" />
      </div>
    );
  }
  if (!bare && !open && auth.status === 'anon') {
    return <Navigate to={welcomeUrl(pathname, search)} replace />;
  }
  if (bare) {
    return path === '/recover' ? (
      <main id="main-content" tabIndex={-1} className="mx-auto grid min-h-dvh w-full max-w-form content-center gap-6 px-4 py-8 outline-none">
        <Link to="/welcome" className="flex items-center gap-2 text-t1 no-underline">
          <BrandMark className="size-7" />
          <span className="font-display text-lg">אטלס הדאטה</span>
        </Link>
        <Suspense fallback={<SkeletonBlock lines={4} />}>{page}</Suspense>
      </main>
    ) : (
      <Suspense
        fallback={
          <div role="status" aria-label="טוען" className="grid min-h-dvh place-items-center bg-bg">
            <BrandMark className="size-10 animate-pulse" />
          </div>
        }
      >
        {page}
      </Suspense>
    );
  }

  return (
    <>
      <AppShell
        sidebarItems={SIDEBAR_ITEMS}
        tabItems={phone ? phoneTabs : TAB_ITEMS}
        activeId={phone ? phoneTabOf(activeArea) : (activeArea ?? undefined)}
        onSearch={() => setPaletteOpen(true)}
        topActions={
          <>
            {Notifications ? <Notifications /> : null}
            <AccountMenu />
          </>
        }
        sidebarFooter={SidebarProfile ? <SidebarProfile /> : undefined}
        collapsedFooter={SidebarProfile ? <SidebarProfile collapsed /> : undefined}
        scrolled={scrolled}
        railBelow={matched?.def.railBelow}
        pageTitle={{ label: barTitle, icon: activeAreaDef?.icon, tone: activeAreaDef?.tone, crumbs: barCrumbs }}
      >
        {phone && <KeptPages slot={tabRoot} matched={matched} />}
        {!tabRoot && (
          <PageErrorBoundary key={matched?.def.stableKey ?? pathname}>
            <Suspense fallback={<SkeletonBlock lines={4} className="py-6" onRetry={() => window.location.reload()} />}>{page}</Suspense>
          </PageErrorBoundary>
        )}
      </AppShell>
      {paletteSeen && (
        <Suspense fallback={null}>
          <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} providers={providers} onSelect={onSelect} onMiss={onMiss} />
        </Suspense>
      )}
      {hoverReady && (
        <Suspense fallback={null}>
          <TermHover />
        </Suspense>
      )}
      {registry.overlays.map((Overlay, i) => (
        <Overlay key={i} />
      ))}
    </>
  );
}


// the design review board serves a static copy with no server behind it, so it routes by #hash
const Router = import.meta.env.VITE_PROTO ? HashRouter : BrowserRouter;

export function App() {
  return (
    <Router>
      <LinkProvider render={renderLink}>
        <Direction.Provider dir="rtl">
          <DeviceProvider>
            <ToastProvider>
              <Shell />
            </ToastProvider>
          </DeviceProvider>
        </Direction.Provider>
      </LinkProvider>
    </Router>
  );
}
