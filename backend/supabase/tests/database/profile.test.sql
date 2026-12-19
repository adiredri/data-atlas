-- pgTAP tests for the personal profile (migration 8): new columns, owner-only profile_private, link validation, avatars bucket.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create schema tests;
grant usage on schema tests to anon, authenticated;
create function tests.login(p uuid) returns void language plpgsql as $$
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
end $$;
create function tests.logout() returns void language plpgsql as $$
begin
  execute 'reset role';
end $$;
grant execute on all functions in schema tests to anon, authenticated;

insert into private.signup_tickets (token, username) values ('tk-alice', 'alice'), ('tk-bob', 'bob');
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data) values
  ('a1111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alice@t.invalid', null, '{"username":"alice","display_name":"Alice","atlas_ticket":"tk-alice"}'),
  ('b2222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bob@t.invalid', null, '{"username":"bob","display_name":"Bob","atlas_ticket":"tk-bob"}');
-- alice and bob are accepted friends, alice shares everything
insert into public.friendships (requester, addressee) values ('a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222');
update public.friendships set status = 'accepted';
update public.profile_details set privacy = 'all' where user_id = 'a1111111-1111-1111-1111-111111111111';

select is((select count(*) from pg_tables t where t.schemaname = 'public' and t.tablename = 'profile_private' and t.rowsecurity), 1::bigint, 'RLS is on for profile_private');
select is((select count(*) from information_schema.role_table_grants g where g.table_name = 'profile_private' and g.grantee = 'anon'), 0::bigint, 'anon has no privileges on profile_private');
select is((select public from storage.buckets where id = 'avatars'), true, 'avatars bucket exists and is public');
select is((select file_size_limit from storage.buckets where id = 'avatars'), 524288::bigint, 'avatars are limited to 512 KB');

-- alice fills in her profile ---------------------------------------------------------------------------------
select tests.login('a1111111-1111-1111-1111-111111111111');
select lives_ok($$update public.profile_details set first_name = 'Alice', last_name = 'Levi', years_experience = 6, company = 'Acme',
  links = '{"github": "https://github.com/alice", "linkedin": "https://www.linkedin.com/in/alice"}' where user_id = 'a1111111-1111-1111-1111-111111111111'$$,
  'alice saves her friend-visible details');
select lives_ok($$insert into public.profile_private (birth_year, city) values (1990, 'Haifa')$$, 'alice saves birth year and city (user_id defaults to her)');
select lives_ok($$update public.profile_private set city = 'Tel Aviv'$$, 'alice updates her private fields');
select lives_ok($$update public.profile_private set birth_date = date '1990-05-17', country = 'IL'$$, 'alice saves a birth date and a country');
select throws_ok($$update public.profile_private set country = 'Israel'$$, '23514', null, 'a country must be a two-letter code');
select lives_ok($$update public.profiles set avatar_path = 'a1111111-1111-1111-1111-111111111111/me.webp' where id = 'a1111111-1111-1111-1111-111111111111'$$, 'alice points her avatar at her own folder');
select throws_ok($$update public.profiles set avatar_path = 'b2222222-2222-2222-2222-222222222222/me.webp' where id = 'a1111111-1111-1111-1111-111111111111'$$, '23514', null, 'an avatar path must be inside the owner folder');
select throws_ok($$update public.profiles set avatar_path = '../x.webp' where id = 'a1111111-1111-1111-1111-111111111111'$$, '23514', null, 'a path with traversal is refused');
select throws_ok($$insert into public.profile_private (user_id, birth_year) values ('b2222222-2222-2222-2222-222222222222', 1980)$$, '42501', null, 'alice cannot create a private row for bob');
select throws_ok($$update public.profile_private set birth_year = 1800$$, '23514', null, 'implausible birth years are refused');
select throws_ok($$update public.profile_details set years_experience = 90 where user_id = 'a1111111-1111-1111-1111-111111111111'$$, '23514', null, 'experience is bounded');
select throws_ok($$update public.profile_details set links = '{"github": "javascript:alert(1)"}' where user_id = 'a1111111-1111-1111-1111-111111111111'$$, '23514', null, 'a javascript: link is refused');
select throws_ok($$update public.profile_details set links = '{"github": "http://github.com/alice"}' where user_id = 'a1111111-1111-1111-1111-111111111111'$$, '23514', null, 'links must be https');
select throws_ok($$update public.profile_details set links = '{"twitter": "https://x.com/a"}' where user_id = 'a1111111-1111-1111-1111-111111111111'$$, '23514', null, 'only linkedin and github are allowed');
select throws_ok($$update public.profile_details set first_name = repeat('x', 41) where user_id = 'a1111111-1111-1111-1111-111111111111'$$, '23514', null, 'first name is limited to 40 characters');

-- storage: only inside the own folder -------------------------------------------------------------------------
select lives_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', 'a1111111-1111-1111-1111-111111111111/me.webp', 'a1111111-1111-1111-1111-111111111111')$$, 'alice uploads into her own folder');
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', 'b2222222-2222-2222-2222-222222222222/me.webp', 'a1111111-1111-1111-1111-111111111111')$$, '42501', null, 'alice cannot upload into bob''s folder');
select throws_ok($$insert into storage.objects (bucket_id, name, owner_id) values ('avatars', 'loose.webp', 'a1111111-1111-1111-1111-111111111111')$$, '42501', null, 'no files outside a user folder');
select tests.logout();

-- bob (a friend at privacy all) -------------------------------------------------------------------------------
select tests.login('b2222222-2222-2222-2222-222222222222');
select is((select first_name from public.profile_details where user_id = 'a1111111-1111-1111-1111-111111111111'), 'Alice', 'a friend sees the friend-visible details');
select is((select count(*) from public.profile_private), 0::bigint, 'a friend sees none of the private fields');
select is((select count(*) from public.profile_private where user_id = 'a1111111-1111-1111-1111-111111111111'), 0::bigint, 'not even by asking for alice by id');
select is((select count(*) from public.profiles where id = 'a1111111-1111-1111-1111-111111111111' and avatar_path is not null), 1::bigint, 'any member sees the avatar path');
select is((select count(*) from storage.objects where bucket_id = 'avatars'), 0::bigint, 'bob cannot list alice''s files');
update public.profile_private set city = 'Nowhere';
select tests.logout();

-- the update did not touch alice's row (RLS hides it from bob); deletes in storage go through the Storage API, not SQL
select is((select city from public.profile_private where user_id = 'a1111111-1111-1111-1111-111111111111'), 'Tel Aviv', 'bob did not change alice''s private row');

select * from finish();
rollback;
