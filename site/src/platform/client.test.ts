import { beforeEach, describe, expect, it, vi } from 'vitest';

const createClient = vi.fn();

async function load() {
  vi.resetModules();
  createClient.mockReset();
  const calls: unknown[] = [];
  createClient.mockImplementation(() => ({
    from: (t: string) => ({ select: (c: string) => ({ eq: async (k: string, v: string) => (calls.push([t, c, k, v]), { data: [{ id: 1 }], error: null }) }) }),
    auth: { onAuthStateChange: vi.fn(), getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) },
    removeChannel: vi.fn(),
  }));
  vi.doMock('@supabase/supabase-js', () => ({ createClient }));
  return { ...(await import('./client')), calls };
}

describe('lazy supabase client', () => {
  beforeEach(() => localStorage.clear());

  it('does not load supabase-js for a visitor who is not signed in', async () => {
    const { supabase } = await load();
    expect((await supabase.auth.getSession()).data.session).toBeNull();
    const cb = vi.fn();
    supabase.auth.onAuthStateChange(cb);
    await Promise.resolve();
    expect(cb).toHaveBeenCalledWith('INITIAL_SESSION', null);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('loads the client when a query chain is awaited and replays the chain on it', async () => {
    const { supabase, calls } = await load();
    const r = await supabase.from('profiles').select('id').eq('id', 'x');
    expect(r).toEqual({ data: [{ id: 1 }], error: null });
    expect(calls).toEqual([['profiles', 'id', 'id', 'x']]);
    expect(createClient).toHaveBeenCalledTimes(1);
  });

  it('loads the client at once when a session is stored, and reads it from the real client afterwards', async () => {
    localStorage.setItem('atlas.auth', '{}');
    const { supabase } = await load();
    expect((await supabase.auth.getSession()).data.session?.user.id).toBe('u');
    expect(createClient).toHaveBeenCalledTimes(1);
  });
});
