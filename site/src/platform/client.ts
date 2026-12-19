import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js';
import { hasStoredSession, sessionStorageAdapter } from './auth/remember';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

/**
 * The one Supabase client of the site. Sessions live under `atlas.auth` in localStorage, or in sessionStorage when the person did not tick "remember me" (auth/remember.ts) and refresh themselves.
 * Sign-in goes through the `login` Edge Function (see api.ts), which hands the session to `setSession`.
 *
 * supabase-js is about 40% of the old main bundle, and an anonymous visitor never needs it, so it is loaded on demand:
 * `supabase` is a thin facade that records a call chain (`supabase.from('x').select().eq(...)`) and replays it on the real
 * client when the chain is awaited. The two calls that must work without loading anything are answered locally while
 * nobody is signed in: `auth.getSession()` (no session) and `auth.onAuthStateChange()` (callbacks are kept and fed by the
 * real client once it exists). Code that needs the real client synchronously-shaped (realtime channels) uses `loadSupabase`.
 */

const STORAGE_KEY = 'atlas.auth';

let real: SupabaseClient | null = null;
let loading: Promise<SupabaseClient> | null = null;

export function loadSupabase(): Promise<SupabaseClient> {
  // PROTO builds (design review prototype) run on an in-memory demo learner; the branch is removed from real builds
  if (import.meta.env.VITE_PROTO) {
    loading ??= import('./demo/fakeClient').then(({ createDemoClient }) => {
      const client = createDemoClient();
      client.auth.onAuthStateChange((event, session) => listeners.forEach((l) => l(event, session)));
      real = client;
      return client;
    });
    return loading;
  }
  loading ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, storage: sessionStorageAdapter, autoRefreshToken: true, detectSessionInUrl: false, storageKey: STORAGE_KEY },
      realtime: { params: { eventsPerSecond: 10 } },
    });
    // one real subscription feeds every callback that was registered before the client existed (and after)
    client.auth.onAuthStateChange((event, session) => listeners.forEach((l) => l(event, session)));
    real = client;
    return client;
  });
  return loading;
}

/** True when a session may be stored on this device, so the client must be loaded to read or refresh it. */
function mayHaveSession(): boolean {
  if (import.meta.env.VITE_PROTO) return true;
  return hasStoredSession(STORAGE_KEY);
}

type AuthListener = (event: AuthChangeEvent, session: Session | null) => void;
const listeners = new Set<AuthListener>();

function onAuthStateChange(cb: AuthListener) {
  listeners.add(cb);
  if (real) void real.auth.getSession().then(({ data }) => cb('INITIAL_SESSION', data.session)); // client already running
  else if (mayHaveSession()) void loadSupabase(); // its first event, INITIAL_SESSION, reaches this listener
  else queueMicrotask(() => cb('INITIAL_SESSION', null)); // nobody signed in: the answer is known without the client
  return { data: { subscription: { id: 'lazy', callback: cb, unsubscribe: () => void listeners.delete(cb) } } };
}

/** Replays a recorded call chain on the real client. */
function replay(steps: Step[]): Promise<unknown> {
  const first = steps[0];
  const second = steps[1];
  // a visitor with no stored session has no session: do not download the client to find that out
  if (!real && first?.kind === 'get' && first.prop === 'auth' && second?.kind === 'get' && second.prop === 'getSession' && !mayHaveSession()) {
    return Promise.resolve({ data: { session: null }, error: null });
  }
  return loadSupabase().then((client) => {
    let target: unknown = client;
    let parent: unknown = client;
    for (const s of steps) {
      if (s.kind === 'get') {
        parent = target;
        target = (target as Record<PropertyKey, unknown>)[s.prop];
      } else {
        target = (target as (...a: unknown[]) => unknown).apply(parent, s.args);
      }
    }
    return target;
  });
}

type Step = { kind: 'get'; prop: PropertyKey } | { kind: 'call'; args: unknown[] };

function recorder(steps: Step[]): unknown {
  return new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then' || prop === 'catch' || prop === 'finally') {
        // awaiting (or chaining on) a recorded chain runs it
        return (...cbs: unknown[]) => (replay(steps) as unknown as Record<string, (...a: unknown[]) => unknown>)[prop as string]!(...cbs);
      }
      if (typeof prop === 'symbol') return undefined;
      return recorder([...steps, { kind: 'get', prop }]);
    },
    apply(_t, _this, args) {
      return recorder([...steps, { kind: 'call', args }]);
    },
  });
}

const root = recorder([]) as Record<string, unknown>;

export const supabase = new Proxy(root, {
  get(_t, prop) {
    if (prop === 'then') return undefined; // the facade itself is not a promise
    if (prop === 'removeChannel') return (channel: unknown) => (real ? real.removeChannel(channel as never) : Promise.resolve('ok'));
    if (prop === 'auth') {
      const auth = (root as Record<string, unknown>).auth as Record<string, unknown>;
      return new Proxy(auth, { get: (a, p) => (p === 'onAuthStateChange' ? onAuthStateChange : a[p as string]) });
    }
    return root[prop as string];
  },
}) as unknown as SupabaseClient;
