import { supabase } from '@/platform/client';
import { getAuth } from '@/platform/auth/store';
import { notifyProgress, queue } from '@/platform/progress/store';
import { SERVER_CHANGED } from './events';

/**
 * (This file is loaded on demand: manifest.ts waits for the first reset, or for a retry list left in storage.)
 * Takes back lesson completions in the account (content2 UI3). The lesson store announces `atlas:progress-reset` with the lessons that
 * were completed. Here: (1) the completion events still waiting in this browser are dropped, so they are never sent, and (2) the
 * account is asked to take back what it already has (rpc `unmark_lessons`, backend migration 11). Lessons whose call failed (offline)
 * are remembered and tried again when the tab is visible, online, or signed in.
 */

const KEY = 'atlas.progress.unmark.v1';
const BATCH = 200;

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function write(ids: string[]) {
  try {
    if (ids.length) localStorage.setItem(KEY, JSON.stringify(ids));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the retry list lives for this visit only */
  }
}

const pending = new Set<string>(read());
let running = false;

/** A lesson completed again after the reset (undo, or marked once more) must not be taken back by a late retry. */
export function forget(ids: readonly string[]) {
  let changed = false;
  for (const id of ids) changed = pending.delete(id) || changed;
  if (changed) write([...pending]);
}

export async function flushUnmarks(): Promise<void> {
  if (running || pending.size === 0 || !getAuth().userId) return;
  running = true;
  try {
    while (pending.size > 0) {
      const batch = [...pending].slice(0, BATCH);
      const { error } = await supabase.rpc('unmark_lessons', { p_lessons: batch });
      if (error) return;
      for (const id of batch) pending.delete(id);
      write([...pending]);
      window.dispatchEvent(new Event(SERVER_CHANGED));
    }
  } catch {
    /* offline: the ids stay in the list */
  } finally {
    running = false;
  }
}

export function onReset(e: Event) {
  const lessons = (e as CustomEvent<{ lessons?: string[] }>).detail?.lessons ?? [];
  if (lessons.length === 0) return;
  const set = new Set(lessons);
  const waiting = queue.all().filter((ev) => ev.kind === 'lesson_completed' && ev.ref_id !== null && set.has(ev.ref_id));
  if (waiting.length) {
    queue.ack(waiting.map((ev) => ev.client_event_id));
    notifyProgress();
  }
  for (const id of lessons) pending.add(id);
  write([...pending]);
  void flushUnmarks();
}

/** A lesson marked done again (or restored by undo): it is no longer waiting to be taken back. */
function onCompleted(e: Event) {
  const d = (e as CustomEvent<{ type?: string; lesson?: string }>).detail;
  if (d?.type === 'lesson_completed' && d.lesson) forget([d.lesson]);
}

let started = false;
export function startResetSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('atlas:progress', onCompleted);
  window.addEventListener('online', () => void flushUnmarks());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void flushUnmarks());
  supabase.auth.onAuthStateChange(() => setTimeout(() => void flushUnmarks(), 500));
  setTimeout(() => void flushUnmarks(), 2000);
}
