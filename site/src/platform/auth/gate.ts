/*
  The routing gate: a signed-out visitor sees only the launch page (/welcome) and the account pages.
  `atlas:open` = "1" in localStorage lifts the gate. There is no button for it; it exists so the end-to-end tests (which
  drive the public content pages without an account) keep working, and so the gate can become a "guest mode" with one line.
  It is a UX gate, not a security one: the content is static and public, the data behind accounts is protected by Supabase RLS.
*/
export const OPEN_FLAG = 'atlas:open';

export function isGateOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_FLAG) === '1';
  } catch {
    return false;
  }
}

/** `/welcome?next=<where they were going>` */
export function welcomeUrl(pathname: string, search = ''): string {
  const target = pathname + search;
  return target === '/' || target === '' ? '/welcome' : `/welcome?next=${encodeURIComponent(target)}`;
}
