import { afterEach, describe, expect, it, vi } from 'vitest';
import { canTransition, navigateWithTransition, setRoutePreparer, transitionKind } from './transition';

describe('transitionKind', () => {
  it('goes forward into a detail page and back out of it', () => {
    expect(transitionKind('/arena', '/arena/sql-001')).toBe('forward');
    expect(transitionKind('/lesson/m05-l3', '/path')).toBe('back');
    expect(transitionKind('/path', '/lesson/m05-l3')).toBe('forward');
  });
  it('only fades between two pages of one area', () => {
    expect(transitionKind('/path/m05', '/path/m06')).toBe('fade');
    expect(transitionKind('/arena/sql-001', '/arena/sql-002?m=m21')).toBe('fade');
  });
  it('rises between two top-level areas (path to arena)', () => {
    expect(transitionKind('/path', '/arena')).toBe('area');
    expect(transitionKind('/', '/library')).toBe('area');
  });
  it('counts a go link (the arena opens the first exercise) one level deeper, so path to exercise is one forward step', () => {
    expect(transitionKind('/path', '/arena?l=py&go=1')).toBe('forward');
    expect(transitionKind('/path', '/arena/py-001')).toBe('forward');
  });
});

describe('navigateWithTransition', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('updates at once when the browser has no view transitions', () => {
    const update = vi.fn();
    navigateWithTransition('/path', '/arena', update);
    expect(update).toHaveBeenCalledWith('/arena');
    expect(canTransition()).toBe(false);
  });

  it('waits for the next page, then goes to the address the preparer resolved, and never leaves a marker', async () => {
    vi.useFakeTimers();
    const start = vi.fn((cb: () => Promise<void>) => {
      void cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    (document as unknown as { startViewTransition: unknown }).startViewTransition = start;
    window.history.pushState({}, '', '/path');
    setRoutePreparer(() => Promise.resolve('/arena/sql-001'));
    const update = vi.fn();
    navigateWithTransition('/path', '/arena?go=1', update);
    await vi.advanceTimersByTimeAsync(10);
    expect(start).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith('/arena/sql-001');
    await vi.advanceTimersByTimeAsync(2000);
    expect(document.documentElement.dataset.vt).toBeUndefined();
    expect(document.documentElement.dataset.nav).toBeUndefined();
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
  });

  it('gives up waiting after a short while and goes to the address it was given', async () => {
    vi.useFakeTimers();
    (document as unknown as { startViewTransition: unknown }).startViewTransition = (cb: () => Promise<void>) => {
      void cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    };
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    window.history.pushState({}, '', '/path');
    setRoutePreparer(() => new Promise<string>(() => undefined)); // never arrives
    const update = vi.fn();
    navigateWithTransition('/path', '/arena', update);
    await vi.advanceTimersByTimeAsync(150);
    expect(document.documentElement.dataset.nav).toBe('pending');
    await vi.advanceTimersByTimeAsync(400);
    expect(update).toHaveBeenCalledWith('/arena');
    expect(document.documentElement.dataset.nav).toBeUndefined();
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
  });
});
