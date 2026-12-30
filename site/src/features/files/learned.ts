/**
 * "למדתי": the files and folders the reader marked. The browser keeps a copy, so marking works signed out and offline,
 * and when someone is signed in the marks follow their account (table learned_files).
 */
import { useSyncExternalStore } from 'react';
import { supabase } from '@/platform/client';

const KEY = 'atlas.files.learned.v1';
/** whose marks these are, and the changes the server has not confirmed yet (true = marked, false = taken back) */
const SYNC_KEY = 'atlas.files.learned.sync.v1';
interface Meta {
  owner: string | null;
  pending: Record<string, boolean>;
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // blocked storage: the mark lasts for this visit
  }
}

function readMarks(): ReadonlySet<string> {
  const v = readJson(KEY);
  return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
}
function readMeta(): Meta {
  const v = readJson(SYNC_KEY) as Partial<Meta> | null;
  return { owner: typeof v?.owner === 'string' ? v.owner : null, pending: { ...v?.pending } };
}

let current: ReadonlySet<string> | undefined;
let meta: Meta | undefined;
const get = () => (current ??= readMarks());
const getMeta = () => (meta ??= readMeta());

function commit(next: ReadonlySet<string>) {
  const old = get();
  if (old.size === next.size && [...next].every((p) => old.has(p))) return;
  current = next;
  write(KEY, [...next]);
  emit();
}

export function toggleLearned(path: string) {
  const next = new Set(get());
  if (!next.delete(path)) next.add(path);
  getMeta().pending[path] = next.has(path);
  write(SYNC_KEY, getMeta());
  commit(next);
  void syncLearned();
}

let running: Promise<void> | null = null;
let again = false;

/** Sends what this browser changed, then takes the account's list. Safe to call at any time. */
export function syncLearned(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await round();
      } while (again);
    } catch {
      // no connection: the pending changes stay for the next round
    } finally {
      running = null;
    }
  })();
  return running;
}

async function round(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const me = data.session?.user.id;
  if (!me) return;
  const m = getMeta();
  if (m.owner !== me) {
    // marks made before any sign-in join this account; marks of another account are not carried over
    if (m.owner === null) for (const path of get()) m.pending[path] ??= true;
    else {
      m.pending = {};
      commit(new Set());
    }
    m.owner = me;
    write(SYNC_KEY, m);
  }

  const sent = { ...m.pending };
  const add = Object.keys(sent).filter((p) => sent[p]);
  const remove = Object.keys(sent).filter((p) => !sent[p]);
  const results = [];
  if (add.length) {
    results.push(await supabase.from('learned_files').upsert(add.map((path) => ({ path })), { onConflict: 'user_id,path', ignoreDuplicates: true }));
  }
  if (remove.length) results.push(await supabase.from('learned_files').delete().in('path', remove));
  if (results.some((r) => r.error)) return;

  const { data: rows, error } = await supabase.from('learned_files').select('path');
  if (error || !rows) return;
  // a mark changed while we were talking to the server stays pending and wins over the list we got
  for (const [path, on] of Object.entries(sent)) if (m.pending[path] === on) delete m.pending[path];
  const next = new Set((rows as { path: string }[]).map((r) => r.path));
  for (const [path, on] of Object.entries(m.pending)) {
    if (on) next.add(path);
    else next.delete(path);
  }
  write(SYNC_KEY, m);
  commit(next);
}

let watching = false;
/** Sync when the screen opens, when the person signs in, and when they come back to the tab or the connection returns. */
function watch() {
  if (watching) return;
  watching = true;
  supabase.auth.onAuthStateChange(() => queueMicrotask(() => void syncLearned()));
  window.addEventListener('online', () => void syncLearned());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void syncLearned());
}

/** one function for every render, so a screen subscribes (and syncs) once when it opens */
function subscribe(l: () => void) {
  listeners.add(l);
  watch();
  void syncLearned();
  return () => listeners.delete(l);
}

export function useLearned(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, get, get);
}
