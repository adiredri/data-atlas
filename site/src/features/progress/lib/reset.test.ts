import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, auth } = vi.hoisted(() => ({ rpc: vi.fn(async (_n: string, _a: unknown) => ({ error: null })), auth: { userId: 'u1' as string | null } }));
vi.mock('@/platform/client', () => ({ supabase: { rpc, auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }));
vi.mock('@/platform/auth/store', () => ({ getAuth: () => auth }));

import { queue, setProgressOwner, track } from '@/platform/progress/store';
import { progress } from '@/features/lesson/progress';
import { flushUnmarks, onReset, startResetSync } from './reset';

// manifest.ts wires this listener (it loads reset.ts on the first reset); the test does the same
window.addEventListener('atlas:progress-reset', onReset);
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  localStorage.clear();
  progress.reset();
  queue.clear();
  rpc.mockClear();
  auth.userId = 'u1';
  setProgressOwner('u1');
  startResetSync();
});

describe('taking a completion back from the account', () => {
  it('drops the waiting completion event and asks the account to unmark the lesson', async () => {
    queue.add({ kind: 'lesson_completed', ref_id: 'm05-l3', payload: {}, owner: 'u1' });
    queue.add({ kind: 'lesson_completed', ref_id: 'm05-l4', payload: {}, owner: 'u1' });
    queue.add({ kind: 'quiz_answer', ref_id: 'm05-l3:q1', payload: {}, owner: 'u1' });
    progress.complete('m05-l3');
    progress.resetLessons(['m05-l3']);
    await tick();
    expect(queue.all().map((e) => e.ref_id)).toEqual(['m05-l4', 'm05-l3:q1']);
    expect(rpc).toHaveBeenCalledWith('unmark_lessons', { p_lessons: ['m05-l3'] });
  });

  it('an untouched lesson causes no call', async () => {
    progress.reach('x', 2);
    progress.resetLessons(['x']);
    await tick();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('keeps the lesson in a retry list while signed out, and sends it after sign-in', async () => {
    auth.userId = null;
    progress.complete('a');
    progress.resetLessons(['a']);
    await tick();
    expect(rpc).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem('atlas.progress.unmark.v1')!)).toEqual([{ id: 'a', owner: null }]);
    auth.userId = 'u1';
    await flushUnmarks();
    expect(rpc).toHaveBeenCalledWith('unmark_lessons', { p_lessons: ['a'] });
    expect(localStorage.getItem('atlas.progress.unmark.v1')).toBeNull();
  });

  it('a lesson marked done again before the retry is not taken back', async () => {
    auth.userId = null;
    progress.complete('a');
    const snap = progress.resetLessons(['a']);
    await tick();
    progress.restore(snap);
    await tick();
    auth.userId = 'u1';
    await flushUnmarks();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("one person's waiting reset is never sent under another account", async () => {
    rpc.mockResolvedValueOnce({ error: { message: 'offline' } } as never);
    progress.complete('a');
    progress.resetLessons(['a']); // u1, offline: stays in the retry list
    await tick();
    rpc.mockClear();
    auth.userId = 'u2';
    await flushUnmarks();
    expect(rpc).not.toHaveBeenCalled();
    auth.userId = 'u1';
    await flushUnmarks();
    expect(rpc).toHaveBeenCalledWith('unmark_lessons', { p_lessons: ['a'] });
  });

  it("a reset leaves another account's waiting completions in the queue", async () => {
    queue.add({ kind: 'lesson_completed', ref_id: 'a', payload: {}, owner: 'u2' });
    progress.complete('a');
    progress.resetLessons(['a']);
    await tick();
    expect(queue.all().map((e) => e.owner)).toEqual(['u2']);
  });

  it('a completion event that is recorded only after the reset is dropped too', async () => {
    progress.complete('a');
    progress.resetLessons(['a']);
    await tick();
    track('lesson_completed', 'a'); // the bridge was still loading the lesson index when the reset came
    expect(queue.all()).toEqual([]);
    progress.complete('a'); // done again on purpose: this one counts
    track('lesson_completed', 'a');
    expect(queue.all().map((e) => e.ref_id)).toEqual(['a']);
  });
});
