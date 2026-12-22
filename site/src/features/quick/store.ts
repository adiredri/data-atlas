/* The round in progress, kept on this device so it can be stopped and picked up again. */
import type { Item, Minutes, Game } from './round';

export interface Round {
  /** the account the round was built for, or null when signed out */
  owner: string | null;
  minutes: Minutes;
  game: Game | null;
  items: Item[];
  /** the next item to answer */
  at: number;
  /** by item index: true right, false wrong, null not scored */
  results: Array<boolean | null>;
}

const KEY = 'atlas.quick.v1';

export function loadRound(owner: string | null): Round | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Round | null;
    return r && r.owner === owner && Array.isArray(r.items) && r.items.length > 0 ? r : null;
  } catch {
    return null;
  }
}

export function saveRound(r: Round | null): void {
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode or full: the round lasts for this visit */
  }
}

export const unfinished = (r: Round | null): r is Round => !!r && r.at < r.items.length;
