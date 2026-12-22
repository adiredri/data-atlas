import { afterEach, describe, expect, it, vi } from 'vitest';
import { sharedFetch } from './sharedFetch';

const answer = (ok: boolean, value: unknown) => ({ ok, status: ok ? 200 : 503, json: async () => value });

describe('sharedFetch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('downloads an address once, and every reader can read the body', async () => {
    const f = vi.fn(async () => answer(true, { n: 1 }));
    vi.stubGlobal('fetch', f);
    const [a, b] = await Promise.all([sharedFetch('/content/a.json'), sharedFetch('/content/a.json')]);
    expect(await a.json()).toEqual({ n: 1 });
    expect(await b.json()).toEqual({ n: 1 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('asks again after an error answer and after a lost connection', async () => {
    const f = vi.fn().mockResolvedValueOnce(answer(false, null)).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(answer(true, 'ok'));
    vi.stubGlobal('fetch', f);
    expect((await sharedFetch('/content/b.json')).ok).toBe(false);
    await expect(sharedFetch('/content/b.json')).rejects.toThrow('offline');
    expect(await (await sharedFetch('/content/b.json')).json()).toBe('ok');
  });
});
