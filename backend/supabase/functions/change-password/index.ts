// POST {current_password, new_password} + the signed-in user's bearer token -> {ok: true}
// Changes the password after re-checking the current one (same lockout as login), so a stolen open session cannot take over the account.
import { adminClient, anonClient, clear, guard, hit, HttpError, json, rpc, serve } from '../_shared/http.ts';
import { validatePassword } from '../_shared/rules.ts';

serve(async (body, req) => {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'unauthorized');
  const admin = adminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'unauthorized');
  const userId = data.user.id;

  const current = typeof body.current_password === 'string' ? body.current_password : '';
  if (!current || current.length > 200) throw new HttpError(401, 'invalid_credentials');

  const profile = await admin.from('profiles').select('username').eq('id', userId).single();
  if (profile.error || !profile.data) throw new HttpError(401, 'unauthorized');
  const username = profile.data.username as string;
  const pErr = validatePassword(body.new_password, username);
  if (pErr) throw new HttpError(400, pErr);

  // the same bucket as login, so guessing the current password here counts against the same lockout
  const userBucket = `login:u:${username}`;
  await guard(admin, [userBucket]);
  const alias = await rpc<string | null>(admin, 'svc_login_alias', { p_username: username });
  if (!alias) throw new HttpError(401, 'invalid_credentials');
  const check = await anonClient().auth.signInWithPassword({ email: alias, password: current });
  if (check.error || !check.data.session) {
    const wait = await hit(admin, userBucket, 10, 900, 900);
    if (wait > 0) throw new HttpError(429, 'locked', { retry_after: wait });
    throw new HttpError(401, 'invalid_credentials');
  }

  const updated = await admin.auth.admin.updateUserById(userId, { password: body.new_password as string });
  if (updated.error) {
    console.error('updateUserById failed', updated.error.message);
    throw new HttpError(500, 'server_error');
  }
  await clear(admin, userBucket);
  return json(200, { ok: true });
});
