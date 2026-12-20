import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/platform/client';
import { useAuth } from '@/platform/auth/store';
import { queue, usePendingCount } from '@/platform/progress/store';
import { mistakesFrom } from './journal';

type Row = Parameters<typeof mistakesFrom>[0][number];

/** How far back the learning journal reads: the longest range (12 weeks) plus the days of the current week. */
const LOOKBACK_DAYS = 12 * 7 + 7;

/** The progress log of this learner (server rows when signed in, this device's queue otherwise): their wrong answers and a count of what they did each day. */
export function useLearningLog() {
  const auth = useAuth();
  const pending = usePendingCount();
  const [rows, setRows] = useState<{ user: string; list: Row[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const userId = auth.status === 'authed' ? auth.userId : null;
  useEffect(() => {
    if (!userId) return;
    let live = true;
    const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
    void Promise.resolve(
      supabase
        .from('progress_events')
        .select('kind, ref_id, payload, occurred_at')
        .eq('user_id', userId)
        .gte('occurred_at', since)
        .order('occurred_at', { ascending: false })
        .limit(3000),
    ).then((r) => {
      if (!live) return;
      if (r.error) setFailed(userId);
      else setRows({ user: userId, list: (r.data ?? []) as unknown as Row[] });
    });
    return () => {
      live = false;
    };
  }, [userId, pending]);
  // signed out: the events of this device, read on every render of a change in the queue (no effect needed)
  const local = useMemo(() => (userId || auth.status === 'loading' ? [] : [...queue.all()]), [userId, auth.status, pending]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = userId ? rows?.user === userId : auth.status !== 'loading';
  const status = userId && failed === userId ? ('error' as const) : ready ? ('ready' as const) : ('loading' as const);
  const events = useMemo(() => (ready ? (userId ? (rows?.user === userId ? rows.list : []) : local) : []), [ready, userId, rows, local]);
  const mistakes = useMemo(() => mistakesFrom(events), [events]);
  return { status, mistakes, events };
}

