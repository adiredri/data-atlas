import { useEffect, useState } from 'react';
import { formatInviteCode } from '@/platform/validators';

const KEY = 'atlas:invite';

/**
 * The invite code travels in the invitation link (`/signup?invite=ABCD-EFGH-JKMN`), never in a field the visitor types:
 * the page keeps it for the tab's lifetime and strips it from the address bar. Returns the grouped code or null.
 */
export function useInviteCode(): string | null {
  const [code] = useState<string | null>(() => read());
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('invite');
    const f = fromUrl ? formatInviteCode(fromUrl) : null;
    if (f) {
      try {
        sessionStorage.setItem(KEY, f);
      } catch {
        // storage blocked: the code then only lives in this component
      }
      const url = new URL(window.location.href);
      url.searchParams.delete('invite');
      window.history.replaceState(window.history.state, '', url);
    }
  }, []);
  return code;
}

function read(): string | null {
  try {
    const v = sessionStorage.getItem(KEY);
    if (v) return v;
  } catch {
    // ignore
  }
  const f = new URLSearchParams(window.location.search).get('invite');
  return f ? formatInviteCode(f) : null;
}
