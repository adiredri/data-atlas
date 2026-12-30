-- pgTAP tests for migration 13: the learned marks of the project files are private to their owner.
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
create function tests.anon() returns void language plpgsql as $$
begin
  execute 'set local role anon';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create function tests.logout() returns void language plpgsql as $$
begin
  execute 'reset role';
end $$;
grant execute on all functions in schema tests to anon, authenticated;

insert into private.signup_tickets (token, username) values ('tk-alice', 'alice'), ('tk-bob', 'bob'), ('tk-carol', 'carol');
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data) values
  ('a1111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alice@t.invalid', null, '{"username":"alice","display_name":"Alice","atlas_ticket":"tk-alice"}'),
  ('b2222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bob@t.invalid', null, '{"username":"bob","display_name":"Bob","atlas_ticket":"tk-bob"}'),
  ('c3333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'carol@t.invalid', null, '{"username":"carol","display_name":"Carol","atlas_ticket":"tk-carol"}');
select is(has_table_privilege('anon', 'public.learned_files', 'select'), false, 'anon cannot read learned marks');

select tests.login('a1111111-1111-1111-1111-111111111111');
select lives_ok($$insert into public.learned_files (path) values ('src'), ('src/a.py')$$, 'a member marks files');
select lives_ok($$insert into public.learned_files (path) values ('src') on conflict (user_id, path) do nothing$$, 'marking again is harmless');
select is((select count(*) from public.learned_files), 2::bigint, 'the member reads their marks');
select throws_ok($$insert into public.learned_files (user_id, path) values ('b2222222-2222-2222-2222-222222222222', 'x')$$, '42501', null, 'a member cannot write for someone else');
select tests.logout();

select tests.login('b2222222-2222-2222-2222-222222222222');
select is((select count(*) from public.learned_files), 0::bigint, 'another member sees nothing');
delete from public.learned_files where path = 'src';
select tests.logout();

select tests.login('a1111111-1111-1111-1111-111111111111');
select is((select count(*) from public.learned_files), 2::bigint, 'another member cannot delete the marks');
delete from public.learned_files where path = 'src';
select is((select count(*) from public.learned_files), 1::bigint, 'the owner takes a mark back');
select tests.logout();

select * from finish();
rollback;
