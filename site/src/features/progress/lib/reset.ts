import { supabase } from '@/platform/client';
import { getAuth } from '@/platform/auth/store';
import { notifyProgress, queue, subscribeProgress } from '@/platform/progress/store';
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

/** A completion to take back. `owner` is the account that reset it, or null while nobody was signed in (the next sign-in takes it over, as in the queue). */
interface Unmark {
  id: string;
  owner: string | null;
}

function read(): Unmark[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x: Partial<Unmark> | null): x is Unmark => typeof x?.id === 'string' && (x.owner === null || typeof x.owner === 'string')) : [];
  } catch {
    return [];
  }
}
function write() {
  try {
    if (pending.length) localStorage.setItem(KEY, JSON.stringify(pending));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the retry list lives for this visit only */
  }
}

let pending = read();
/** Only this account's entries: another person's reset on the same browser waits for them. */
const mine = (x: { owner: string | null }) => x.owner === null || x.owner === getAuth().userId;
/** Lessons reset in this visit and not done again since. */
const taken = new Set<string>();
let running = false;

/** A lesson completed again after the reset (undo, or marked once more) must not be taken back by a late retry. */
export function forget(ids: readonly string[]) {
  const left = pending.filter((x) => !(mine(x) && ids.includes(x.id)));
  if (left.length === pending.length) return;
  pending = left;
  write();
}

export async function flushUnmarks(): Promise<void> {
  const user = getAuth().userId;
  if (running || !user) return;
  running = true;
  try {
    while (getAuth().userId === user) {
      const batch = pending.filter(mine).slice(0, BATCH);
      if (batch.length === 0) return;
      const { error } = await supabase.rpc('unmark_lessons', { p_lessons: [...new Set(batch.map((x) => x.id))] });
      if (error) return;
      pending = pending.filter((x) => !batch.includes(x));
      write();
      window.dispatchEvent(new Event(SERVER_CHANGED));
    }
  } catch {
    /* offline: the ids stay in the list */
  } finally {
    running = false;
  }
}

/** Drops this account's completion events that wait in the browser for one of these lessons. */
function dropWaiting(lessons: ReadonlySet<string>) {
  const waiting = queue.all().filter((ev) => ev.kind === 'lesson_completed' && ev.ref_id !== null && lessons.has(ev.ref_id) && mine(ev));
  if (waiting.length === 0) return;
  queue.ack(waiting.map((ev) => ev.client_event_id));
  notifyProgress();
}

export function onReset(e: Event) {
  const lessons = (e as CustomEvent<{ lessons?: string[] }>).detail?.lessons ?? [];
  if (lessons.length === 0) return;
  for (const id of lessons) taken.add(id);
  dropWaiting(taken);
  const owner = getAuth().userId;
  pending = [...pending.filter((x) => !(x.owner === owner && lessons.includes(x.id))), ...lessons.map((id) => ({ id, owner }))];
  write();
  void flushUnmarks();
}

/** A lesson marked done again (or restored by undo): it is no longer waiting to be taken back. */
function onCompleted(e: Event) {
  const d = (e as CustomEvent<{ type?: string; lesson?: string }>).detail;
  if (d?.type !== 'lesson_completed' || !d.lesson) return;
  taken.delete(d.lesson);
  forget([d.lesson]);
}

let started = false;
export function startResetSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('atlas:progress', onCompleted);
  // the bridge records a completion only after it loaded the lesson index, which can be after the reset
  subscribeProgress(() => taken.size > 0 && dropWaiting(taken));
  window.addEventListener('online', () => void flushUnmarks());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void flushUnmarks());
  supabase.auth.onAuthStateChange(() => setTimeout(() => void flushUnmarks(), 500));
  setTimeout(() => void flushUnmarks(), 2000);
}
