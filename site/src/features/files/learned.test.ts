import { beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({ user: null as string | null, rows: new Map<string, Set<string>>(), offline: false }));
vi.mock('@/platform/client', () => {
  const mine = () => server.rows.get(server.user!) ?? server.rows.set(server.user!, new Set()).get(server.user!)!;
  const reply = <T>(f: () => T) => Promise.resolve(server.offline ? { data: null, error: { message: 'offline' } } : { data: f(), error: null });
  return {
    supabase: {
      auth: { getSession: () => Promise.resolve({ data: { session: server.user ? { user: { id: server.user } } : null } }), onAuthStateChange: () => ({}) },
      from: () => ({
        select: () => reply(() => [...mine()].map((path) => ({ path }))),
        upsert: (rows: { path: string }[]) => reply(() => rows.forEach((r) => mine().add(r.path))),
        delete: () => ({ in: (_c: string, paths: string[]) => reply(() => paths.forEach((p) => mine().delete(p))) }),
      }),
    },
  };
});

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

/** a fresh page load in the same browser */
async function open() {
  vi.resetModules();
  return import('./learned');
}
const marks = () => (JSON.parse(store.get('atlas.files.learned.v1') ?? '[]') as string[]).sort();

beforeEach(() => {
  store.clear();
  server.rows.clear();
  server.user = null;
  server.offline = false;
});

describe('learned marks', () => {
  it('uploads the marks made before signing in, and brings the account list to a new browser', async () => {
    let m = await open();
    m.toggleLearned('src');
    server.user = 'dana';
    await m.syncLearned();
    expect([...server.rows.get('dana')!]).toEqual(['src']);

    store.clear();
    m = await open();
    await m.syncLearned();
    expect(marks()).toEqual(['src']);
  });

  it('a mark taken back on another device disappears here and is not uploaded again', async () => {
    server.user = 'dana';
    const m = await open();
    m.toggleLearned('a');
    await m.syncLearned();
    server.rows.get('dana')!.delete('a');
    await m.syncLearned();
    expect(marks()).toEqual([]);
    expect(server.rows.get('dana')!.size).toBe(0);
  });

  it('keeps a change made offline and sends it later', async () => {
    server.user = 'dana';
    let m = await open();
    m.toggleLearned('a');
    await m.syncLearned();
    server.offline = true;
    m.toggleLearned('a');
    m.toggleLearned('b');
    await m.syncLearned();
    server.offline = false;
    m = await open();
    await m.syncLearned();
    expect([...server.rows.get('dana')!]).toEqual(['b']);
    expect(marks()).toEqual(['b']);
  });

  it('does not give one account the marks of another', async () => {
    server.user = 'dana';
    const m = await open();
    m.toggleLearned('a');
    await m.syncLearned();
    server.user = 'omer';
    await m.syncLearned();
    expect(marks()).toEqual([]);
    expect(server.rows.get('omer')!.size).toBe(0);
  });
});
