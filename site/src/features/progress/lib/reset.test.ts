import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, auth } = vi.hoisted(() => ({ rpc: vi.fn(async (_n: string, _a: unknown) => ({ error: null })), auth: { userId: 'u1' as string | null } }));
vi.mock('@/platform/client', () => ({ supabase: { rpc, auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }));
vi.mock('@/platform/auth/store', () => ({ getAuth: () => auth }));

import { queue } from '@/platform/progress/store';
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
    expect(JSON.parse(localStorage.getItem('atlas.progress.unmark.v1')!)).toEqual(['a']);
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
});
