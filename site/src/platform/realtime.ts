import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { loadSupabase } from './client';

export type ChangeEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

/**
 * Subscribes to row changes of one table (RLS applies: you only receive rows you may read).
 * Tables published to realtime: messages, notifications, challenge_entries, friendships, thread_members.
 * Returns an unsubscribe function; call it from an effect cleanup.
 */
export function subscribeChanges<T extends Record<string, unknown>>(
  table: string,
  onChange: (payload: { event: Exclude<ChangeEvent, '*'>; row: T; old: Partial<T> }) => void,
  opts: { event?: ChangeEvent; filter?: string; channel?: string } = {},
): () => void {
  const name = opts.channel ?? `atlas:${table}:${opts.filter ?? 'all'}:${Math.random().toString(36).slice(2, 8)}`;
  // realtime needs the real client, so it is loaded here (the first realtime subscription is the first need)
  let cancelled = false;
  let channel: RealtimeChannel | null = null;
  let client: SupabaseClient | null = null;
  void loadSupabase().then((c) => {
    if (cancelled) return;
    client = c;
    channel = c
      .channel(name)
      .on(
        'postgres_changes' as never,
        { event: opts.event ?? '*', schema: 'public', table, ...(opts.filter ? { filter: opts.filter } : {}) } as never,
        ((p: { eventType: Exclude<ChangeEvent, '*'>; new: T; old: Partial<T> }) => onChange({ event: p.eventType, row: p.new, old: p.old })) as never,
      )
      .subscribe();
  });
  return () => {
    cancelled = true;
    if (client && channel) void client.removeChannel(channel);
  };
}
