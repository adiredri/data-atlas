/** Where the learner was inside a lesson on this phone: the open part and how far down it. Kept for the last 30 lessons. */
export interface Place {
  part: number;
  y: number;
}

const KEY = 'atlas:lesson-place';
const KEEP = 30;

function read(): Array<[string, Place]> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as Array<[string, Place]>) : [];
  } catch {
    return [];
  }
}

export function placeOf(id: string): Place | null {
  return read().find(([k]) => k === id)?.[1] ?? null;
}

export function savePlace(id: string, place: Place): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([[id, place], ...read().filter(([k]) => k !== id)].slice(0, KEEP)));
  } catch {
    /* private mode: the place lasts only as long as the page */
  }
}
