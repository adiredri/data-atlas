import { beforeEach, describe, expect, it } from 'vitest';
import { progress, percentOf, statusOf, type ProgressEventDetail } from './progress';
import { mergeLessonState } from '@/features/progress/lib/resume';

function record() {
  const events: ProgressEventDetail[] = [];
  const resets: string[][] = [];
  const onP = (e: Event) => events.push((e as CustomEvent<ProgressEventDetail>).detail);
  const onR = (e: Event) => resets.push((e as CustomEvent<{ lessons: string[] }>).detail.lessons);
  window.addEventListener('atlas:progress', onP);
  window.addEventListener('atlas:progress-reset', onR);
  return { events, resets, stop: () => (window.removeEventListener('atlas:progress', onP), window.removeEventListener('atlas:progress-reset', onR)) };
}

beforeEach(() => {
  localStorage.clear();
  progress.reset();
});

describe('completion needs an explicit "mark as done"', () => {
  it('opening, reading to the end, answering and moving between parts never complete a lesson', () => {
    const rec = record();
    // what the lesson page does: reach every part in turn, then back, answer the quiz, solve the bug hunt, reveal the architect answer
    for (let part = 1; part <= 10; part++) progress.reach('m05-l3', part);
    for (let part = 10; part >= 1; part--) progress.reach('m05-l3', part);
    progress.answer('m05-l3', 'q1', 1, true);
    progress.bug('m05-l3', [2], true);
    progress.reveal('m05-l3');
    progress.patch('m05-l3', { answer: 'my answer', rubric: [0, 1] });
    progress.setBeginner(true);
    rec.stop();
    expect(progress.lesson('m05-l3').completed).toBeUndefined();
    expect(statusOf(progress.lesson('m05-l3'))).toBe('inprogress');
    expect(percentOf(progress.lesson('m05-l3'))).toBe(100); // the ring shows how far you read, the mark shows done
    expect(rec.events.some((e) => e.type === 'lesson_completed')).toBe(false);
    expect(JSON.parse(localStorage.getItem('atlas.lessons.v1')!).lessons['m05-l3'].completed).toBeUndefined();
  });

  it('opening many lessons one after another marks none of them', () => {
    const rec = record();
    for (let i = 1; i <= 40; i++) progress.reach(`m0${i % 9}-l${i}`, 1);
    rec.stop();
    expect(Object.values(progress.get().lessons).some((l) => l.completed)).toBe(false);
    expect(rec.events.every((e) => e.type === 'section_seen')).toBe(true);
  });

  it('complete() is the only writer, and it announces exactly one event', () => {
    const rec = record();
    progress.reach('a', 3);
    progress.complete('a');
    progress.complete('a');
    rec.stop();
    expect(progress.lesson('a').completed).toBeTruthy();
    expect(rec.events.filter((e) => e.type === 'lesson_completed')).toHaveLength(1);
    expect(statusOf(progress.lesson('b'))).toBe('new');
  });
});

describe('resets', () => {
  it('uncomplete removes only the mark and can be undone', () => {
    progress.reach('a', 4);
    progress.answer('a', 'q1', 0, true);
    progress.complete('a');
    const rec = record();
    const snap = progress.uncomplete('a');
    expect(progress.lesson('a').completed).toBeUndefined();
    expect(progress.lesson('a').reached).toBe(4);
    expect(progress.lesson('a').quiz).toEqual({ q1: 0 });
    expect(rec.resets).toEqual([['a']]);
    progress.restore(snap);
    rec.stop();
    expect(progress.lesson('a').completed).toBeTruthy();
    expect(rec.events.filter((e) => e.type === 'lesson_completed').map((e) => e.lesson)).toEqual(['a']);
  });

  it('resetLessons starts the lessons over and skips untouched ones', () => {
    progress.reach('a', 5);
    progress.complete('a');
    progress.reach('b', 2);
    const rec = record();
    const snap = progress.resetLessons(['a', 'b', 'c']);
    rec.stop();
    expect(Object.keys(snap.before).sort()).toEqual(['a', 'b']);
    expect(progress.lesson('a')).toMatchObject({ reached: 0 });
    expect(progress.lesson('a').completed).toBeUndefined();
    expect(statusOf(progress.lesson('b'))).toBe('new');
    expect(rec.resets).toEqual([['a']]); // only completed lessons need the account to take anything back
    expect(progress.lesson('c')).toEqual({ reached: 0 });
  });

  it('resetting every lesson starts everything over but keeps the reading level and the role', () => {
    progress.setBeginner(true);
    progress.setTrack('engineer');
    progress.reach('a', 5);
    progress.complete('a');
    progress.complete('b');
    progress.resetLessons(Object.keys(progress.get().lessons));
    expect(Object.values(progress.get().lessons).every((l) => !l.completed && l.reached === 0)).toBe(true);
    expect(progress.get().beginner).toBe(true);
    expect(progress.get().track).toBe('engineer');
  });

  it('restore brings the position and answers back', () => {
    progress.reach('a', 6);
    progress.answer('a', 'q2', 3, false);
    const snap = progress.resetLessons(['a']);
    expect(progress.lesson('a').quiz).toBeUndefined();
    progress.restore(snap);
    expect(progress.lesson('a').reached).toBe(6);
    expect(progress.lesson('a').quiz).toEqual({ q2: 3 });
    expect(progress.lesson('a').completed).toBeUndefined();
  });

  it('does nothing when there is nothing to reset', () => {
    const rec = record();
    const snap = progress.resetLessons(['nope']);
    rec.stop();
    expect(snap.before).toEqual({});
    expect(rec.resets).toEqual([]);
  });
});

describe('merging devices after a reset', () => {
  const old = { reached: 9, completed: '2026-12-20T10:00:00.000Z', quiz: { q1: 1 } };
  const reset = { reached: 0, resetAt: '2026-12-21T10:00:00.000Z' };

  it('an old copy cannot bring a completion back', () => {
    const m = mergeLessonState(reset, old);
    expect(m.completed).toBeUndefined();
    expect(m.reached).toBe(0);
    expect(m.quiz).toBeUndefined();
    expect(mergeLessonState(old, reset)).toEqual(m);
  });

  it('a completion made after the reset survives, on either side', () => {
    const after = { ...reset, reached: 3, completed: '2026-12-21T11:00:00.000Z' };
    expect(mergeLessonState(reset, after).completed).toBe(after.completed);
    expect(mergeLessonState(after, old).completed).toBe(after.completed);
  });

  it('without a reset it is still a union', () => {
    const m = mergeLessonState({ reached: 2, completed: '2026-12-15T00:00:00Z' }, { reached: 5, quiz: { q1: 1 } });
    expect(m).toMatchObject({ reached: 5, completed: '2026-12-15T00:00:00Z', quiz: { q1: 1 } });
  });
});
