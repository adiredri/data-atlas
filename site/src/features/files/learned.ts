/** "למדתי": the files and folders the reader marked, kept in this browser. */
import { useSyncExternalStore } from 'react';

const KEY = 'atlas.files.learned.v1';
const listeners = new Set<() => void>();

function read(): ReadonlySet<string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

let current: ReadonlySet<string> | undefined;
const get = () => (current ??= read());

export function toggleLearned(path: string) {
  const next = new Set(get());
  if (!next.delete(path)) next.add(path);
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    // blocked storage: the mark lasts for this visit
  }
  listeners.forEach((l) => l());
}

export function useLearned(): ReadonlySet<string> {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), get, get);
}
