/*
  "Remember me". The session of the Supabase client lives in one of two places:
  - remembered (default): localStorage, so it survives closing the browser;
  - not remembered: sessionStorage, so it ends with the tab.
  The choice is the flag `atlas:remember` in localStorage ("0" = do not remember). The storage adapter below follows the
  flag on every call, and always clears the other place, so a session is never left behind in the wrong one.
*/

export const REMEMBER_FLAG = 'atlas:remember';

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback; // storage blocked (private mode, strict settings)
  }
}

export function getRemember(): boolean {
  return safe(() => localStorage.getItem(REMEMBER_FLAG) !== '0', true);
}

export function setRemember(remember: boolean): void {
  safe(() => (remember ? localStorage.removeItem(REMEMBER_FLAG) : localStorage.setItem(REMEMBER_FLAG, '0')), undefined);
}

/** The storage object given to supabase-js (`auth.storage`). */
export const sessionStorageAdapter = {
  getItem(key: string): string | null {
    return safe(() => localStorage.getItem(key), null) ?? safe(() => sessionStorage.getItem(key), null);
  },
  setItem(key: string, value: string): void {
    const [keep, drop] = getRemember() ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
    safe(() => keep.setItem(key, value), undefined);
    safe(() => drop.removeItem(key), undefined);
  },
  removeItem(key: string): void {
    safe(() => localStorage.removeItem(key), undefined);
    safe(() => sessionStorage.removeItem(key), undefined);
  },
};

/** True when a stored session exists in either place. */
export function hasStoredSession(key: string): boolean {
  return sessionStorageAdapter.getItem(key) !== null;
}
