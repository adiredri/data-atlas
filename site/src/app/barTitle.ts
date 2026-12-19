import { useEffect, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import { normalizePath } from './router';

/*
  A page can replace the top-bar title once its data is loaded (a lesson or a chapter knows its
  name only after the content arrives; route titles come from the URL alone). The override belongs
  to one path, so it vanishes as soon as the route changes, even before the next page renders.
*/

type Override = { path: string; label: string } | null;
let current: Override = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

/** Show `label` as the top-bar title while this page is open (nothing happens while it is undefined). */
export function useBarTitle(label: string | undefined) {
  const { pathname } = useLocation();
  const path = normalizePath(pathname);
  useEffect(() => {
    if (!label) return;
    current = { path, label };
    emit();
    return () => {
      if (current?.path === path && current.label === label) {
        current = null;
        emit();
      }
    };
  }, [label, path]);
}

/** The override for `path`, if the open page set one. */
export function useBarTitleOverride(path: string): string | undefined {
  const v = useSyncExternalStore(subscribe, () => current, () => null);
  return v && v.path === path ? v.label : undefined;
}
