import { useEffect, useRef } from 'react';
import { useAuth } from '@/platform/auth/store';
import { SUBMIT_EVENT, type SubmitDetail } from './challenge';

/**
 * Mounted once on every page (a manifest overlay, renders nothing). When the arena reports an answer check, it looks for an open
 * challenge of mine on that problem and records the attempt; the first pass saves the solution and closes my side. Everything
 * after that (who won, the solutions side by side) is computed from the table by the challenge page.
 * Anonymous visitors and problems without a challenge cost nothing: no request is made until a check happens, and only for signed-in people.
 */
export default function ChallengeTracker() {
  const auth = useAuth();
  const me = auth.status === 'authed' ? auth.userId : null;
  const offset = useRef<number | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!me) return;
    const onSubmit = (ev: Event) => {
      const d = (ev as CustomEvent<SubmitDetail>).detail;
      if (!d || busy.current) return;
      busy.current = true;
      // the recording code loads with the first answer check, not with the shell (initial JS budget)
      void import('./recordAttempt')
        .then((m) => m.recordAttempt(d, me, offset))
        .catch(() => undefined /* the challenge page shows the real state; a failed write is retried by the next check */)
        .finally(() => (busy.current = false));
    };
    window.addEventListener(SUBMIT_EVENT, onSubmit);
    return () => window.removeEventListener(SUBMIT_EVENT, onSubmit);
  }, [me]);

  return null;
}
