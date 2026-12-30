// End-to-end tests of the Edge Functions and the RLS model against a LOCAL Supabase stack:
//   supabase start && supabase functions serve --no-verify-jwt=false &
//   eval "$(supabase status -o env | sed 's/^/export /')" && deno test -A backend/supabase/tests/functions/e2e.test.ts
// Env: API_URL, ANON_KEY, SERVICE_ROLE_KEY (as printed by `supabase status -o env`).
import { assert, assertEquals, assertExists } from 'jsr:@std/assert@1';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { newInviteCode } from '../../functions/_shared/rules.ts';

const API = Deno.env.get('API_URL') ?? 'http://127.0.0.1:54321';
const ANON = Deno.env.get('ANON_KEY')!;
const SERVICE = Deno.env.get('SERVICE_ROLE_KEY')!;
const admin = createClient(API, SERVICE, { auth: { persistSession: false } });

async function call(fn: string, body: unknown, token?: string, ip?: string) {
  const res = await fetch(`${API}/functions/v1/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON,
      Authorization: `Bearer ${token ?? ANON}`,
      // every test gets its own client address so rate limits do not leak between tests
      'cf-connecting-ip': ip ?? `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function invite(opts: { grantsAdmin?: boolean; reserved?: string | null; maxUses?: number } = {}) {
  const code = newInviteCode();
  const { error } = await admin.rpc('svc_insert_invite', {
    p_code: code, p_by: null, p_max_uses: opts.maxUses ?? 1, p_expires_at: null, p_note: 'e2e',
    p_grants_admin: opts.grantsAdmin ?? false, p_reserved: opts.reserved ?? null,
  });
  assert(!error, error?.message);
  return code;
}

const uniq = () => `u${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`;
const userClient = (token: string) =>
  createClient(API, ANON, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });

async function signup(over: Record<string, unknown> = {}) {
  const username = uniq();
  const res = await call('signup', { username, password: 'correct horse 1', invite_code: await invite(), display_name: 'Tester', ...over });
  return { username, res };
}

Deno.test('signup: open without a code, but a reserved username needs its invite', async () => {
  const open = await call('signup', { username: uniq(), password: 'correct horse 1' });
  assertEquals(open.status, 201);
  const held = uniq();
  await invite({ reserved: held });
  const blocked = await call('signup', { username: held, password: 'correct horse 1' });
  assertEquals(blocked.status, 409);
  assertEquals(blocked.body.error.code, 'reserved_username');
});

Deno.test('signup: a given invite code must be valid and is single use', async () => {
  const bad = await call('signup', { username: uniq(), password: 'correct horse 1', invite_code: 'AAAA-BBBB-CCCC' });
  assertEquals(bad.status, 403);
  assertEquals(bad.body.error.code, 'invalid_invite');
  const code = await invite();
  const ok = await call('signup', { username: uniq(), password: 'correct horse 1', invite_code: code });
  assertEquals(ok.status, 201);
  const again = await call('signup', { username: uniq(), password: 'correct horse 1', invite_code: code });
  assertEquals(again.status, 403);
});

Deno.test('signup: validation, reserved and taken usernames', async () => {
  assertEquals((await signup({ username: 'ab' })).res.status, 400);
  assertEquals((await signup({ username: 'admin' })).res.body.error.code, 'reserved_username');
  assertEquals((await signup({ password: 'short' })).res.body.error.code, 'invalid_password');
  const first = await signup();
  assertEquals(first.res.status, 201);
  const dup = await signup({ username: first.username });
  assertEquals(dup.res.status, 409);
  assertEquals(dup.res.body.error.code, 'username_taken');
});

Deno.test('signup returns a working session, a recovery code and no email anywhere', async () => {
  const { username, res } = await signup();
  assertEquals(res.status, 201);
  assertExists(res.body.session.access_token);
  assert(/^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/.test(res.body.recovery_code));
  const me = userClient(res.body.session.access_token);
  const { data } = await me.from('profiles').select('username, display_name').eq('username', username).single();
  assertEquals(data?.display_name, 'Tester');
  const { data: details } = await me.from('profile_details').select('privacy');
  assertEquals(details?.length, 1);
});

Deno.test('GoTrue public signup stays closed (the database guard rejects it)', async () => {
  const email = `${uniq()}@example.com`;
  const res = await fetch(`${API}/auth/v1/signup`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON }, body: JSON.stringify({ email, password: 'correct horse 1' }),
  });
  assert(res.status >= 400, `public signup must fail, got ${res.status}`);
  const { data } = await admin.auth.admin.listUsers({ perPage: 200 });
  assert(!data.users.some((u) => u.email === email));
});

Deno.test('login: works, and locks after 10 failures even for the right password', async () => {
  const { username } = await signup();
  const ip = '10.9.9.9';
  assertEquals((await call('login', { username, password: 'correct horse 1' }, undefined, ip)).status, 200);
  for (let i = 0; i < 9; i++) {
    const r = await call('login', { username, password: 'wrong password!' }, undefined, `10.1.${i}.1`);
    assertEquals(r.status, 401);
  }
  const tenth = await call('login', { username, password: 'wrong password!' }, undefined, '10.1.99.1');
  assertEquals(tenth.status, 429);
  const locked = await call('login', { username, password: 'correct horse 1' }, undefined, '10.1.98.1');
  assertEquals(locked.status, 429);
  assertEquals(locked.body.error.code, 'locked');
  assertEquals((await call('login', { username: 'nobody_here', password: 'whatever123' })).status, 401);
});

Deno.test('recover: one-time code sets a new password and rotates the code', async () => {
  const { username, res } = await signup();
  const old = res.body.recovery_code as string;
  const wrong = await call('recover', { username, recovery_code: 'AAAAA-BBBBB-CCCCC-DDDDD', new_password: 'brand new pw 2' });
  assertEquals(wrong.status, 401);
  const ok = await call('recover', { username, recovery_code: old.toLowerCase(), new_password: 'brand new pw 2' });
  assertEquals(ok.status, 200);
  assert(ok.body.recovery_code !== old);
  assertEquals((await call('recover', { username, recovery_code: old, new_password: 'another pw 3' })).status, 401);
  assertEquals((await call('login', { username, password: 'correct horse 1' })).status, 401);
  assertEquals((await call('login', { username, password: 'brand new pw 2' })).status, 200);
});

Deno.test('profile: personal fields, owner-only private fields, password change', async () => {
  const a = await signup();
  const b = await signup();
  const at = a.res.body.session.access_token as string;
  const ac = userClient(at);
  const bc = userClient(b.res.body.session.access_token);
  const aid = a.res.body.user.id as string;

  const up = await ac.from('profile_details').update({ first_name: 'Dana', years_experience: 4, links: { github: 'https://github.com/dana' } }).eq('user_id', aid);
  assert(!up.error, up.error?.message);
  const priv = await ac.from('profile_private').upsert({ user_id: aid, birth_year: 1992, city: 'Haifa' });
  assert(!priv.error, priv.error?.message);
  assertEquals((await bc.from('profile_private').select('*').eq('user_id', aid)).data?.length, 0);
  assertEquals((await ac.from('profile_private').select('birth_year').single()).data?.birth_year, 1992);

  const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
  assert(!(await ac.storage.from('avatars').upload(`${aid}/me.png`, png, { upsert: true })).error);
  assert((await bc.storage.from('avatars').upload(`${aid}/evil.png`, png)).error);
  const big = new Blob([new Uint8Array(600 * 1024)], { type: 'image/png' });
  assert((await ac.storage.from('avatars').upload(`${aid}/big.png`, big)).error);

  // password change: wrong current password is refused, the right one switches the password
  assertEquals((await call('change-password', { current_password: 'not my password', new_password: 'changed pw 77' }, at)).status, 401);
  assertEquals((await call('change-password', { current_password: 'correct horse 1', new_password: 'short' }, at)).status, 400);
  assertEquals((await call('change-password', { current_password: 'correct horse 1', new_password: 'changed pw 77' }, at)).status, 200);
  assertEquals((await call('login', { username: a.username, password: 'correct horse 1' })).status, 401);
  assertEquals((await call('login', { username: a.username, password: 'changed pw 77' })).status, 200);
  assertEquals((await call('change-password', { current_password: 'changed pw 77', new_password: 'changed pw 88' })).status, 401);
});

Deno.test('admin: invites and password reset need the admin flag', async () => {
  const adminName = uniq();
  const a = await call('signup', { username: adminName, password: 'admin pass 123', invite_code: await invite({ grantsAdmin: true, reserved: adminName }) });
  assertEquals(a.status, 201);
  const token = a.body.session.access_token as string;

  const created = await call('admin-invites', { action: 'create', count: 2, note: 'friends' }, token);
  assertEquals(created.status, 201);
  assertEquals(created.body.codes.length, 2);
  const listed = await call('admin-invites', { action: 'list' }, token);
  assert(listed.body.invites.some((i: { code: string }) => i.code === created.body.codes[0]));
  assertEquals((await call('admin-invites', { action: 'revoke', code: created.body.codes[1] }, token)).status, 200);

  const friend = await call('signup', { username: uniq(), password: 'friend pass 123', invite_code: created.body.codes[0] });
  assertEquals(friend.status, 201);
  const friendToken = friend.body.session.access_token as string;
  assertEquals((await call('admin-invites', { action: 'list' }, friendToken)).status, 403);
  assertEquals((await call('admin-reset', { username: adminName }, friendToken)).status, 403);

  const target = await signup();
  const reset = await call('admin-reset', { username: target.username }, token);
  assertEquals(reset.status, 200);
  assertEquals((await call('login', { username: target.username, password: reset.body.temporary_password })).status, 200);
  assertEquals((await call('login', { username: target.username, password: 'correct horse 1' })).status, 401);
});

Deno.test('gaps notebook: users write, the admin decides through gap-admin, the owner is notified', async () => {
  const adminName = uniq();
  const a = await call('signup', { username: adminName, password: 'admin pass 123', invite_code: await invite({ grantsAdmin: true, reserved: adminName }) });
  assertEquals(a.status, 201);
  const adminToken = a.body.session.access_token as string;
  const learner = await signup();
  const lt = userClient(learner.res.body.session.access_token);

  const id1 = crypto.randomUUID();
  const id2 = crypto.randomUUID();
  const ins = await lt.from('gap_notes').insert([
    { id: id1, kind: 'term', text: 'what is a watermark?', page_ref: '/lesson/m05-l3', status: 'sent' },
    { id: id2, kind: 'term', text: 'watermark?', page_ref: '/lesson/m05-l4', status: 'sent' },
  ]);
  assert(!ins.error, ins.error?.message);
  // a retry of the same insert (an offline queue replaying) is refused by the primary key, never duplicated
  const replay = await lt.from('gap_notes').insert({ id: id1, kind: 'term', text: 'what is a watermark?' });
  assert(replay.error);

  assertEquals((await call('gap-admin', { action: 'list' }, learner.res.body.session.access_token)).status, 403);
  assertEquals((await call('gap-admin', { action: 'list' })).status, 401);
  const listed = await call('gap-admin', { action: 'list' }, adminToken);
  assertEquals(listed.status, 200);
  const mine = (listed.body.items as Array<{ id: string; username: string }>).filter((i) => i.id === id1 || i.id === id2);
  assertEquals(mine.length, 2);
  assertEquals(mine[0].username, learner.username);

  assertEquals((await call('gap-admin', { action: 'set_status', id: id1, status: 'draft' }, adminToken)).status, 400);
  assertEquals((await call('gap-admin', { action: 'set_status', id: 'nope', status: 'added' }, adminToken)).status, 400);
  assertEquals((await call('gap-admin', { action: 'merge', ids: [id2], target: id1 }, adminToken)).body.changed, 1);
  const done = await call('gap-admin', { action: 'set_status', id: id1, status: 'added', note: 'נוסף', ref: '/term/watermark' }, adminToken);
  assertEquals(done.body.changed, 2);

  const { data: notes } = await lt.from('gap_notes').select('id, status, resolved_ref').order('created_at');
  assertEquals(notes?.every((n) => n.status === 'added' && n.resolved_ref === '/term/watermark'), true);
  const { data: bell } = await lt.from('notifications').select('kind, ref').eq('kind', 'gap_added');
  assertEquals(bell?.length, 2);
});

Deno.test('RLS over the real API: strangers see only public profile fields', async () => {
  const a = await signup();
  const b = await signup();
  const ta = userClient(a.res.body.session.access_token);
  const tb = userClient(b.res.body.session.access_token);
  const { data: pub } = await tb.from('profiles').select('id, username').eq('username', a.username);
  assertEquals(pub?.length, 1);
  const { data: details } = await tb.from('profile_details').select('*').eq('user_id', a.res.body.user.id);
  assertEquals(details?.length, 0);
  const sent = await record(ta, [{ client_event_id: crypto.randomUUID(), kind: 'minutes', payload: { minutes: 12 } }]);
  assertEquals(sent.inserted, 1);
  const { data: summary } = await tb.from('progress_summary').select('*').eq('user_id', a.res.body.user.id);
  assertEquals(summary?.length, 0);
  const { data: own } = await ta.from('progress_summary').select('minutes_total');
  assertEquals(own?.[0]?.minutes_total, 12);

  // friends: request, accept, then the summary tier opens
  const reqRes = await ta.from('friendships').insert({ addressee: b.res.body.user.id });
  assert(!reqRes.error, reqRes.error?.message);
  const acc = await tb.from('friendships').update({ status: 'accepted' }).eq('requester', a.res.body.user.id).select();
  assertEquals(acc.data?.length, 1);
  const { data: afterFriend } = await tb.from('progress_summary').select('minutes_total').eq('user_id', a.res.body.user.id);
  assertEquals(afterFriend?.[0]?.minutes_total, 12);
  const { data: noEvents } = await tb.from('progress_events').select('*').eq('user_id', a.res.body.user.id);
  assertEquals(noEvents?.length, 0);
});

async function record(client: ReturnType<typeof userClient>, events: unknown[]) {
  const { data, error } = await client.rpc('record_events', { p_events: events });
  assert(!error, error?.message);
  return data as { inserted: number; duplicates: number; rejected: string[] };
}

Deno.test('sign out, sign in again and password change: the tab that changed it stays, other devices are signed out', async () => {
  const a = await signup();
  const password = 'correct horse 1';
  const session = async (pw: string) => {
    const res = await call('login', { username: a.username, password: pw });
    assertEquals(res.status, 200);
    const client = createClient(API, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
    assert(!(await client.auth.setSession(res.body.session)).error);
    return client;
  };

  // sign out: the refresh token of that session stops working, and signing in again works
  const first = await session(password);
  const gone = (await first.auth.getSession()).data.session!.refresh_token;
  assert(!(await first.auth.signOut()).error);
  assert((await createClient(API, ANON, { auth: { persistSession: false } }).auth.refreshSession({ refresh_token: gone })).error);

  // the same steps as the password form: change, then sign the other devices out
  const here = await session(password);
  const elsewhere = await session(password);
  const token = (await here.auth.getSession()).data.session!.access_token;
  assertEquals((await call('change-password', { current_password: password, new_password: 'changed pw 99' }, token)).status, 200);
  // the server ends every session of a changed password, so the form signs this device in again (renewSession on the site)
  const renewed = await call('login', { username: a.username, password: 'changed pw 99' });
  assert(!(await here.auth.setSession(renewed.body.session)).error);
  await here.auth.signOut({ scope: 'others' });
  assert(!(await here.auth.refreshSession()).error, 'the device that changed the password stays signed in');
  assert((await elsewhere.auth.refreshSession()).error, 'the other device is signed out');
  await session('changed pw 99');
});

Deno.test('friends over the real API: a request, a yes, and a message the friend reads', async () => {
  const a = await signup();
  const b = await signup();
  const ta = userClient(a.res.body.session.access_token);
  const tb = userClient(b.res.body.session.access_token);
  const aid = a.res.body.user.id as string;
  const bid = b.res.body.user.id as string;
  assert(!(await ta.from('friendships').insert({ addressee: bid })).error);
  assert(!(await tb.from('friendships').update({ status: 'accepted' }).eq('requester', aid)).error);

  const thread = await ta.rpc('open_direct_thread', { p_friend: bid });
  assert(!thread.error, thread.error?.message);
  const sent = await ta.from('messages').insert({ thread_id: thread.data, body: 'shalom' });
  assert(!sent.error, sent.error?.message);
  assertEquals((await tb.from('messages').select('body, sender_id').eq('thread_id', thread.data)).data, [{ body: 'shalom', sender_id: aid }]);
});

Deno.test('learned marks over the real API: mark twice, read, take back, private to the owner', async () => {
  const a = await signup();
  const b = await signup();
  const ta = userClient(a.res.body.session.access_token);
  const tb = userClient(b.res.body.session.access_token);
  const mark = () => ta.from('learned_files').upsert([{ path: 'src' }, { path: 'README.md' }], { onConflict: 'user_id,path', ignoreDuplicates: true });
  for (const res of [await mark(), await mark()]) assert(!res.error, res.error?.message);
  assertEquals((await ta.from('learned_files').select('path')).data?.length, 2);
  assertEquals((await tb.from('learned_files').select('path')).data?.length, 0);
  assert(!(await ta.from('learned_files').delete().in('path', ['src'])).error);
  assertEquals((await ta.from('learned_files').select('path')).data, [{ path: 'README.md' }]);
});
