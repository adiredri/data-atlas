import { sessionStorageAdapter } from './remember';

/*
  Without a network an expired token cannot be refreshed, and supabase-js then answers "no session" (after about half a
  minute of retries). The person is still signed in: the stored session says who, so the site opens with the progress on
  this device and syncs when the network returns. Nothing is sent to the server with it.
*/
export function storedUserId(storageKey = 'atlas.auth'): string | null {
  try {
    const raw = sessionStorageAdapter.getItem(storageKey);
    const id = raw ? (JSON.parse(raw) as { user?: { id?: unknown } }).user?.id : null;
    return typeof id === 'string' && id ? id : null;
  } catch {
    return null;
  }
}

/** How long a weak signal may keep the start screen waiting before the stored sign-in is used. */
export const WEAK_SIGNAL_MS = 3000;
