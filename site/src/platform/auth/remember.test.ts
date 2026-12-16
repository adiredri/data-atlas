import { beforeEach, describe, expect, it } from 'vitest';
import { getRemember, hasStoredSession, sessionStorageAdapter as store, setRemember } from './remember';

describe('remember me storage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('remembers by default and keeps the session in localStorage', () => {
    expect(getRemember()).toBe(true);
    store.setItem('k', 'v');
    expect(localStorage.getItem('k')).toBe('v');
    expect(sessionStorage.getItem('k')).toBeNull();
  });

  it('keeps the session in sessionStorage when not remembered, and clears the other place', () => {
    store.setItem('k', 'old');
    setRemember(false);
    expect(getRemember()).toBe(false);
    store.setItem('k', 'new');
    expect(sessionStorage.getItem('k')).toBe('new');
    expect(localStorage.getItem('k')).toBeNull();
    expect(store.getItem('k')).toBe('new');
    expect(hasStoredSession('k')).toBe(true);
  });

  it('switching back to remember moves the session to localStorage', () => {
    setRemember(false);
    store.setItem('k', 'a');
    setRemember(true);
    store.setItem('k', 'b');
    expect(localStorage.getItem('k')).toBe('b');
    expect(sessionStorage.getItem('k')).toBeNull();
  });

  it('removeItem clears both places', () => {
    localStorage.setItem('k', 'a');
    sessionStorage.setItem('k', 'b');
    store.removeItem('k');
    expect(hasStoredSession('k')).toBe(false);
  });
});
