import { useSyncExternalStore } from 'react';

/*
  Lesson progress, kept in localStorage so it works for anonymous visitors. The accounts workstream
  (WS-M) merges this into the account on signup and syncs it: every change is also announced as a
  window event ("atlas:progress") shaped like a row of `progress_events`, so the sync layer can
  listen without importing this file.
*/

export type ProgressEventType = 'lesson_completed' | 'quiz_answer' | 'section_seen' | 'bug_hunt' | 'architect_revealed';

export interface ProgressEventDetail {
  type: ProgressEventType;
  lesson: string;
  at: string;
  data?: Record<string, unknown>;
}

export interface LessonState {
  /** highest section index (1-10) the learner reached */
  reached: number;
  completed?: string;
  /** quiz: question id -> chosen option index */
  quiz?: Record<string, number>;
  bug?: { picked: number[]; solved: boolean };
  /** the learner's own answer to the architect question */
  answer?: string;
  revealed?: boolean;
  /** rubric items the learner ticked */
  rubric?: number[];
  /**
   * When the learner last reset this lesson or took back its completion. Devices merge by union, so this is the tombstone that stops an
   * older copy (another device, the account) from bringing a completion back: see mergeLessonState.
   */
  resetAt?: string;
}

export interface ProgressState {
  v: 1;
  beginner: boolean;
  /** the role track chosen on the path page */
  track?: string;
  lessons: Record<string, LessonState>;
}

const KEY = 'atlas.lessons.v1';
const empty = (): ProgressState => ({ v: 1, beginner: false, lessons: {} });

let state: ProgressState = load();
const listeners = new Set<() => void>();

function load(): ProgressState {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    if (!raw) return empty();
    const p = JSON.parse(raw) as ProgressState;
    return p && p.v === 1 && typeof p.lessons === 'object' ? { ...empty(), ...p } : empty();
  } catch {
    return empty();
  }
}

function commit(next: ProgressState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode or full: progress still works for this visit */
  }
  listeners.forEach((l) => l());
}

function announce(type: ProgressEventType, lesson: string, data?: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  const detail: ProgressEventDetail = { type, lesson, at: new Date().toISOString(), data };
  window.dispatchEvent(new CustomEvent('atlas:progress', { detail }));
}

export interface ResetSnapshot {
  at: string;
  before: Record<string, LessonState>;
}

/** Tells the account layer which completed lessons were taken back (it removes them from the queue and from the server). */
function announceReset(lessons: string[]) {
  if (typeof window === 'undefined' || lessons.length === 0) return;
  window.dispatchEvent(new CustomEvent('atlas:progress-reset', { detail: { lessons } }));
}

export const progress = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  lesson(id: string): LessonState {
    return state.lessons[id] ?? { reached: 0 };
  },
  patch(id: string, p: Partial<LessonState>) {
    commit({ ...state, lessons: { ...state.lessons, [id]: { ...this.lesson(id), ...p } } });
  },
  setBeginner(beginner: boolean) {
    commit({ ...state, beginner });
  },
  setTrack(track: string) {
    commit({ ...state, track });
  },
  reach(id: string, section: number) {
    const cur = this.lesson(id);
    if (section > cur.reached) {
      this.patch(id, { reached: section });
      announce('section_seen', id, { section });
    }
  },
  answer(id: string, questionId: string, option: number, correct: boolean) {
    const cur = this.lesson(id);
    if (cur.quiz && questionId in cur.quiz) return; // first answer counts
    this.patch(id, { quiz: { ...cur.quiz, [questionId]: option } });
    announce('quiz_answer', id, { question: questionId, option, correct });
  },
  complete(id: string) {
    if (this.lesson(id).completed) return;
    this.patch(id, { completed: new Date().toISOString() });
    announce('lesson_completed', id);
  },
  /** Takes back the "completed" mark of one lesson; the position and the answers stay. */
  uncomplete(id: string): ResetSnapshot {
    return this.resetLessons([id], 'completion');
  },
  /**
   * The ONLY ways a lesson becomes completed are `complete()` (the learner pressed "mark as done") and `restore()` (the learner pressed
   * undo after a reset). Opening a lesson, scrolling, answering, or moving between parts never calls either.
   *
   * Resets: `mode 'all'` starts the lessons over (position, answers, mark), `'completion'` only removes the mark. Returns what was
   * there, so the caller can offer undo. Lessons that had nothing are skipped. The account is told through `atlas:progress-reset`.
   */
  resetLessons(ids: readonly string[], mode: 'all' | 'completion' = 'all'): ResetSnapshot {
    const at = new Date().toISOString();
    const before: Record<string, LessonState> = {};
    const lessons = { ...state.lessons };
    for (const id of new Set(ids)) {
      const cur = lessons[id];
      if (!cur) continue;
      if (mode === 'completion' && !cur.completed) continue;
      before[id] = cur;
      if (mode === 'all') lessons[id] = { reached: 0, resetAt: at };
      else {
        const rest = { ...cur, resetAt: at };
        delete rest.completed;
        lessons[id] = rest;
      }
    }
    const touched = Object.keys(before);
    if (touched.length === 0) return { at, before };
    commit({ ...state, lessons });
    announceReset(touched.filter((id) => before[id]?.completed));
    return { at, before };
  },
  /** Everything: every lesson the learner has touched starts over. The reading level and the chosen role stay. */
  resetAll(): ResetSnapshot {
    return this.resetLessons(Object.keys(state.lessons), 'all');
  },
  /** Undo of a reset: the lessons come back as they were. Completed ones count as completed now, and the account hears about it. */
  restore(snap: ResetSnapshot) {
    const now = new Date().toISOString();
    const lessons = { ...state.lessons };
    const back: string[] = [];
    for (const [id, was] of Object.entries(snap.before)) {
      const next: LessonState = { ...was, resetAt: snap.at };
      if (was.completed) {
        next.completed = now;
        back.push(id);
      }
      lessons[id] = next;
    }
    commit({ ...state, lessons });
    for (const id of back) announce('lesson_completed', id);
  },
  bug(id: string, picked: number[], solved: boolean) {
    this.patch(id, { bug: { picked, solved } });
    announce('bug_hunt', id, { solved });
  },
  reveal(id: string) {
    if (this.lesson(id).revealed) return;
    this.patch(id, { revealed: true });
    announce('architect_revealed', id);
  },
  /** test helper */
  reset() {
    commit(empty());
  },
};

export function useProgress(): ProgressState {
  return useSyncExternalStore(progress.subscribe, progress.get, progress.get);
}

export type CardStatus = 'new' | 'inprogress' | 'done';
export function statusOf(s: LessonState | undefined): CardStatus {
  if (s?.completed) return 'done';
  return s && s.reached > 0 ? 'inprogress' : 'new';
}
export const percentOf = (s: LessonState | undefined) => (s?.completed ? 100 : Math.round(((s?.reached ?? 0) / 10) * 100));
