import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import { normalizePath } from './router';

/*
  A page can replace the top-bar title once its data is loaded (a lesson or a chapter knows its
  name only after the content arrives; route titles come from the URL alone). The override belongs
  to one path, so it vanishes as soon as the route changes, even before the next page renders.
  Round 9 (G6): it can also carry the way up ("מסלול › SQL"), which then replaces the route's crumbs:
  up to two links before the title, so the bar reads "area › sub-area › item".
*/

export interface BarCrumb {
  label: string;
  to: string;
}
type Override = { path: string; label: string; crumbs?: BarCrumb[]; doc?: string } | null;
let current: Override = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

/**
 * Show `label` as the top-bar title while this page is open (nothing happens while it is undefined); `crumbs` are the links
 * before it. The browser tab shows `label` too, or `doc` when the bar's title is a shortened one.
 */
export function useBarTitle(label: string | undefined, crumbs?: BarCrumb[], doc?: string) {
  const { pathname } = useLocation();
  const path = normalizePath(pathname);
  const key = crumbs?.map((c) => `${c.label}\u0000${c.to}`).join('\u0001') ?? '';
  // the crumbs are compared by value, so a page may build the array inline on every render
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo(() => crumbs, [key]);
  useEffect(() => {
    if (!label) return;
    const mine: Override = { path, label, crumbs: stable, doc };
    current = mine;
    emit();
    return () => {
      if (current === mine) {
        current = null;
        emit();
      }
    };
  }, [label, path, stable, doc]);
}

/** The override for `path`, if the open page set one. */
export function useBarTitleOverride(path: string): { label: string; crumbs?: BarCrumb[]; doc?: string } | undefined {
  const v = useSyncExternalStore(subscribe, () => current, () => null);
  return v && v.path === path ? v : undefined;
}
