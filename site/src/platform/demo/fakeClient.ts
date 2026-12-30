/*
  PROTO-only stand-in for the Supabase client: an in-memory database filled with the demo learner (seed.ts), a query builder
  with the calls the site uses, and a signed-in session. Changes live until the page is reloaded.
*/
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildSeed, DEMO_EMAIL, ME, type Db, type Row } from './seed';

const OUT_KEY = 'atlas.demo.out';
let dbP: Promise<Db> | null = null;
const getDb = () => (dbP ??= buildSeed());
const delay = () => new Promise((r) => setTimeout(r, 25));

type Filter = (r: Row) => boolean;
const NUMERIC_ID = new Set(['messages', 'notifications', 'activity_feed']);
let counter = 1000;
const uuid = () => `d0000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;
const nowIso = () => new Date().toISOString();

/** who owns a new row, by table: the column the real database fills from auth.uid() */
const OWNER: Record<string, string> = { messages: 'sender_id', friendships: 'requester', kudos: 'from_user', challenges: 'created_by', shared_goals: 'created_by', challenge_solutions: 'user_id', challenge_entries: 'user_id', notes: 'user_id', bookmarks: 'user_id', gap_notes: 'user_id' };

class Query implements PromiseLike<{ data: unknown; error: null }> {
  private filters: Filter[] = [];
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private payload: Row | Row[] | null = null;
  private orderBy: Array<[string, boolean]> = [];
  private max = Infinity;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  constructor(private table: string) {}

  select(_cols?: string) {
    return this;
  }
  insert(p: Row | Row[]) {
    this.op = 'insert';
    this.payload = p;
    return this;
  }
  upsert(p: Row | Row[]) {
    this.op = 'upsert';
    this.payload = p;
    return this;
  }
  update(p: Row) {
    this.op = 'update';
    this.payload = p;
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  eq(c: string, v: unknown) {
    this.filters.push((r) => r[c] === v);
    return this;
  }
  neq(c: string, v: unknown) {
    this.filters.push((r) => r[c] !== v);
    return this;
  }
  in(c: string, vs: readonly unknown[]) {
    this.filters.push((r) => vs.includes(r[c]));
    return this;
  }
  is(c: string, v: unknown) {
    this.filters.push((r) => (v === null ? r[c] == null : r[c] === v));
    return this;
  }
  ilike(c: string, pat: string) {
    const re = new RegExp('^' + pat.replace(/\\([%_\\])/g, '$1').replace(/[.*+?^${}()|[\]]/g, '\\$&').replace(/%/g, '.*') + '$', 'i');
    this.filters.push((r) => re.test(String(r[c] ?? '')));
    return this;
  }
  gt(c: string, v: unknown) {
    this.filters.push((r) => (r[c] as string) > (v as string));
    return this;
  }
  gte(c: string, v: unknown) {
    this.filters.push((r) => (r[c] as string) >= (v as string));
    return this;
  }
  lt(c: string, v: unknown) {
    this.filters.push((r) => (r[c] as string) < (v as string));
    return this;
  }
  lte(c: string, v: unknown) {
    this.filters.push((r) => (r[c] as string) <= (v as string));
    return this;
  }
  order(c: string, o: { ascending?: boolean } = {}) {
    this.orderBy.push([c, o.ascending !== false]);
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.mode = 'single';
    return this;
  }
  maybeSingle() {
    this.mode = 'maybe';
    return this;
  }

  private async run(): Promise<{ data: unknown; error: null | { code?: string; message: string } }> {
    const db = await getDb();
    await delay();
    const rows = (db[this.table] ??= []);
    const hit = (r: Row) => this.filters.every((f) => f(r));
    let out: Row[] = [];
    if (this.op === 'insert' || this.op === 'upsert') {
      for (const p of Array.isArray(this.payload) ? this.payload : [this.payload!]) {
        const owner = OWNER[this.table] ?? 'user_id';
        const row: Row = { ...p };
        if (row.id == null && this.table !== 'profile_private' && this.table !== 'user_preferences' && this.table !== 'challenge_entries' && this.table !== 'kudos' && this.table !== 'learned_files') row.id = NUMERIC_ID.has(this.table) ? Math.max(0, ...rows.map((x) => Number(x.id) || 0)) + 1 : uuid();
        if (row[owner] == null) row[owner] = ME;
        if (row.created_at == null) row.created_at = nowIso();
        if (this.table === 'friendships') row.status ??= 'pending';
        if (this.table === 'challenge_entries') row.status ??= 'invited';
        const key = this.table === 'profile_private' || this.table === 'user_preferences' ? 'user_id' : row.id != null ? 'id' : null;
        const at = this.table === 'learned_files' ? rows.findIndex((x) => x.user_id === row.user_id && x.path === row.path) : key ? rows.findIndex((x) => x[key] === row[key]) : -1;
        if (at >= 0) {
          if (this.op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate key' } };
          rows[at] = { ...rows[at], ...row };
          out.push(rows[at]!);
        } else {
          rows.push(row);
          out.push(row);
        }
      }
    } else if (this.op === 'update') {
      for (const r of rows) {
        if (!hit(r)) continue;
        Object.assign(r, this.payload);
        out.push(r);
      }
    } else if (this.op === 'delete') {
      out = rows.filter(hit);
      db[this.table] = rows.filter((r) => !hit(r));
    } else {
      out = rows.filter(hit);
    }
    for (const [c, asc] of [...this.orderBy].reverse()) out = [...out].sort((a, b) => (a[c]! < b[c]! ? -1 : a[c]! > b[c]! ? 1 : 0) * (asc ? 1 : -1));
    if (Number.isFinite(this.max)) out = out.slice(0, this.max);
    if (this.mode === 'single') return { data: out[0] ?? null, error: out[0] ? null : { code: 'PGRST116', message: 'no rows' } };
    if (this.mode === 'maybe') return { data: out[0] ?? null, error: null };
    return { data: out, error: null };
  }
  then<A = unknown, B = never>(ok?: ((v: { data: unknown; error: null }) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.run().then(ok as never, no);
  }
}

async function rpc(name: string, args: Record<string, unknown> = {}): Promise<{ data: unknown; error: null | { code?: string; message: string } }> {
  const db = await getDb();
  await delay();
  const ins = (t: string, row: Row) => ((db[t] ??= []).push(row), row);
  switch (name) {
    case 'server_now':
      return { data: nowIso(), error: null };
    case 'record_events':
      return { data: { inserted: (args.p_events as unknown[] | undefined)?.length ?? 0, duplicates: 0, rejected: [] }, error: null };
    case 'save_resume': {
      const rows = (db.resume_state ??= []);
      const cur = rows.find((r) => r.ref_kind === args.p_kind && r.ref_id === args.p_ref);
      if (cur) Object.assign(cur, { state: args.p_state, updated_at: nowIso() });
      else rows.push({ user_id: ME, ref_kind: args.p_kind, ref_id: args.p_ref, state: args.p_state, updated_at: nowIso() });
      return { data: null, error: null };
    }
    case 'unmark_lessons': {
      const ids = new Set((args.p_lessons as string[] | undefined) ?? []);
      let n = 0;
      for (const r of db.lesson_state ?? []) {
        if (r.user_id === ME && r.status === 'completed' && ids.has(String(r.lesson_id))) {
          Object.assign(r, { status: 'in_progress', times_completed: 0, last_completed_at: null });
          n++;
        }
      }
      return { data: n, error: null };
    }
    case 'ensure_weekly_challenge': {
      const w = (db.challenges ?? []).find((c) => c.kind === 'weekly');
      return { data: w?.id ?? null, error: null };
    }
    case 'open_direct_thread': {
      const friend = String(args.p_friend);
      const key = [ME, friend].sort().join(':');
      const found = (db.threads ?? []).find((t) => t.direct_key === key);
      if (found) return { data: found.id, error: null };
      const id = uuid();
      ins('threads', { id, kind: 'direct', ref_kind: null, ref_id: null, direct_key: key });
      ins('thread_members', { thread_id: id, user_id: ME, last_read_at: nowIso() });
      ins('thread_members', { thread_id: id, user_id: friend, last_read_at: nowIso() });
      return { data: id, error: null };
    }
    case 'create_challenge': {
      const id = uuid();
      ins('challenges', { id, kind: args.p_kind, problem_id: args.p_problem, created_by: ME, title: args.p_title ?? null, status: 'open', week_start: null, time_limit_s: args.p_time_limit ?? null, created_at: nowIso(), finished_at: null });
      ins('challenge_entries', { challenge_id: id, user_id: ME, status: 'accepted', attempts: 0, passed: false, solve_ms: null, started_at: null, finished_at: null });
      ins('challenge_entries', { challenge_id: id, user_id: args.p_friend, status: 'invited', attempts: 0, passed: false, solve_ms: null, started_at: null, finished_at: null });
      return { data: id, error: null };
    }
    default:
      return { data: null, error: null };
  }
}

const session = () => ({
  access_token: 'demo',
  refresh_token: 'demo',
  expires_at: Math.floor(Date.now() / 1000) + 86_400,
  token_type: 'bearer',
  user: { id: ME, email: DEMO_EMAIL, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-10-01T00:00:00Z' },
});

type AuthCb = (event: string, s: ReturnType<typeof session> | null) => void;
const listeners = new Set<AuthCb>();
const signedOut = () => sessionStorage.getItem(OUT_KEY) === '1';
const emit = (event: string, s: ReturnType<typeof session> | null) => listeners.forEach((l) => l(event, s));

const auth = {
  onAuthStateChange(cb: AuthCb) {
    listeners.add(cb);
    queueMicrotask(() => cb('INITIAL_SESSION', signedOut() ? null : session()));
    return { data: { subscription: { unsubscribe: () => void listeners.delete(cb) } } };
  },
  getSession: async () => ({ data: { session: signedOut() ? null : session() }, error: null }),
  getUser: async () => ({ data: { user: signedOut() ? null : session().user }, error: null }),
  setSession: async () => {
    sessionStorage.removeItem(OUT_KEY);
    emit('SIGNED_IN', session());
    return { data: { session: session(), user: session().user }, error: null };
  },
  signOut: async () => {
    sessionStorage.setItem(OUT_KEY, '1');
    emit('SIGNED_OUT', null);
    return { error: null };
  },
  updateUser: async () => ({ data: { user: session().user }, error: null }),
};

const channel = () => {
  const ch: Record<string, unknown> = {};
  ch.on = () => ch;
  ch.subscribe = () => ch;
  return ch;
};

const storage = {
  from: () => ({
    upload: async () => ({ data: { path: 'demo' }, error: null }),
    remove: async () => ({ data: [], error: null }),
    getPublicUrl: () => ({ data: { publicUrl: '' } }),
  }),
};

export function createDemoClient(): SupabaseClient {
  return { auth, from: (t: string) => new Query(t), rpc, channel, removeChannel: async () => 'ok', storage } as unknown as SupabaseClient;
}

/** Stand-in for the Edge Functions (login, signup, ...): everyone is let in as the demo learner. */
export async function demoFunction(name: string): Promise<unknown> {
  await delay();
  sessionStorage.removeItem(OUT_KEY);
  const s = session();
  if (name === 'signup') return { session: s, recovery_code: 'DEMO-0000-0000', user: { id: ME, username: 'dana_c' } };
  if (name === 'recover') return { recovery_code: 'DEMO-0000-0000' };
  return { session: s, ok: true };
}
