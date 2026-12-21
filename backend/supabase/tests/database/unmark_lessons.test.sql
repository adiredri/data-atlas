-- pgTAP tests for public.unmark_lessons (migration 11): a learner takes back lesson completions, nobody else's, and the rewards go with them.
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
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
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

select is(has_function_privilege('anon', 'public.unmark_lessons(text[])', 'execute'), false, 'anon cannot call unmark_lessons');
select is(has_function_privilege('authenticated', 'public.unmark_lessons(text[])', 'execute'), true, 'a signed-in user can call unmark_lessons');

-- two sessions at once cannot run inside one pgTAP transaction, so this only guards the lock that makes them safe (migration 12)
select matches(pg_get_functiondef('public.unmark_lessons(text[])'::regprocedure), 'for update', 'the completed lessons are locked before the rewards are taken back');

select tests.login('a1111111-1111-1111-1111-111111111111');
select public.record_events('[
  {"client_event_id":"aaaaaaaa-0000-0000-0000-000000000011","kind":"lesson_completed","ref_id":"m05-l3","payload":{"module":"m05","skills":["sql"]}},
  {"client_event_id":"aaaaaaaa-0000-0000-0000-000000000012","kind":"lesson_completed","ref_id":"m05-l4","payload":{"module":"m05","module_done":true,"skills":["sql"]}}
]'::jsonb);
select is((select points_total from public.progress_summary), 20, 'two lessons earned 20 points');
select is((select lessons_completed from public.progress_summary), 2, 'two lessons counted');
select is((select xp from public.skill_mastery where skill = 'sql'), 6, 'skill xp 3 per lesson');
select is((select count(*) from public.activity_feed where kind = 'module_completed'), 1::bigint, 'the module is completed');
select tests.logout();

select tests.login('b2222222-2222-2222-2222-222222222222');
select public.record_events('[{"client_event_id":"bbbbbbbb-0000-0000-0000-000000000011","kind":"lesson_completed","ref_id":"m05-l3","payload":{"module":"m05","skills":["sql"]}}]'::jsonb);
-- bob names alice's lessons too: it only ever touches his own rows
select is(public.unmark_lessons(array['m05-l3', 'm05-l4']), 1, 'bob takes back only his own completion');
select is((select count(*) from public.progress_events where kind = 'lesson_completed'), 0::bigint, 'bob has no completion events left');
select tests.logout();

select tests.login('a1111111-1111-1111-1111-111111111111');
select is((select count(*) from public.progress_events where kind = 'lesson_completed'), 2::bigint, 'alice is untouched by bob');
select is(public.unmark_lessons(array['m05-l3', 'not-completed-1']), 1, 'only the completed lesson in the list counts');
select is((select points_total from public.progress_summary), 10, 'the 10 points went with it');
select is((select lessons_completed from public.progress_summary), 1, 'the lesson count went down by one');
select is((select xp from public.skill_mastery where skill = 'sql'), 3, 'the 3 xp went with it');
select is((select status from public.lesson_state where lesson_id = 'm05-l3'), 'in_progress', 'the lesson is in progress again');
select is((select status from public.lesson_state where lesson_id = 'm05-l4'), 'completed', 'the other lesson stays completed');
select is((select count(*) from public.progress_events where kind = 'lesson_completed' and ref_id = 'm05-l3'), 0::bigint, 'its completion event is gone');
select is((select count(*) from public.activity_feed where kind = 'lesson_completed' and ref_id = 'm05-l3'), 0::bigint, 'its feed row is gone');
select is((select count(*) from public.activity_feed where kind = 'module_completed'), 0::bigint, 'the module is not completed any more');
select is(public.unmark_lessons(array['m05-l3']), 0, 'a second call changes nothing');
select is((select points_total from public.progress_summary), 10, 'and takes no more points');
select is(public.unmark_lessons(array[]::text[]), 0, 'an empty list is a no-op');
select throws_ok($$select public.unmark_lessons(array(select 'l' || g from generate_series(1, 601) g))$$, '22023', 'invalid_batch', 'a batch over 600 is refused');

-- completing it again earns the reward again
select public.record_events('[{"client_event_id":"aaaaaaaa-0000-0000-0000-000000000013","kind":"lesson_completed","ref_id":"m05-l3","payload":{"module":"m05","skills":["sql"]}}]'::jsonb);
select is((select points_total from public.progress_summary), 20, 'completing again earns 10 points again');
select tests.logout();

select tests.anon();
select throws_ok($$select public.unmark_lessons(array['m05-l3'])$$, '42501', null, 'anon is refused');
select tests.logout();

select * from finish();
rollback;
