-- Data Atlas backend, migration 12: unmark_lessons takes each reward back once, also when two tabs send the same reset together.
--
-- Migration 11 read the completed lessons without locking them. Two calls at the same moment (two open tabs that both retry when the
-- connection returns) both saw the lesson as completed, and each took the 10 points, the lesson and the skill XP. The rows are now
-- locked (`for update`, in one order so two calls cannot deadlock): the second call waits, then sees they are no longer completed.
-- Only the loop's query changed. `create or replace` keeps the grants of migration 11; they are repeated so this file stands alone.

create or replace function public.unmark_lessons(p_lessons text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_tz text;
  v_day date;
  v_week date;
  v_ids text[];
  v_skills jsonb;
  v_skill text;
  r record;
  v_n integer := 0;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_lessons is null or cardinality(p_lessons) = 0 then
    return 0;
  end if;
  if cardinality(p_lessons) > 600 then
    raise exception 'invalid_batch' using errcode = '22023';
  end if;

  select d.timezone into v_tz from public.profile_details d where d.user_id = v_user;
  v_tz := coalesce(v_tz, 'UTC');

  for r in
    select l.lesson_id, coalesce(l.first_completed_at, l.last_completed_at, now()) as at
    from public.lesson_state l
    where l.user_id = v_user and l.status = 'completed' and l.lesson_id = any (p_lessons)
    order by l.lesson_id
    for update
  loop
    v_n := v_n + 1;
    v_day := (r.at at time zone v_tz)::date;
    v_week := date_trunc('week', v_day)::date;

    update public.progress_summary s set
      lessons_completed = greatest(0, s.lessons_completed - 1),
      points_total = greatest(0, s.points_total - 10),
      updated_at = now()
    where s.user_id = v_user;
    update public.weekly_stats w set
      lessons = greatest(0, w.lessons - 1),
      points = greatest(0, w.points - 10)
    where w.user_id = v_user and w.week_start = v_week;

    -- the skills the first completion paid XP for are in that event's payload
    select e.payload -> 'skills' into v_skills
    from public.progress_events e
    where e.user_id = v_user and e.kind = 'lesson_completed' and e.ref_id = r.lesson_id
    order by e.occurred_at, e.id
    limit 1;
    if jsonb_typeof(v_skills) = 'array' then
      for v_skill in select private.clean_id(x) from jsonb_array_elements_text(v_skills) x limit 10 loop
        if v_skill is not null then
          update public.skill_mastery m set xp = greatest(0, m.xp - 3), updated_at = now()
          where m.user_id = v_user and m.skill = v_skill;
        end if;
      end loop;
    end if;
    v_ids := array_append(v_ids, r.lesson_id);
  end loop;

  if v_n = 0 then
    return 0;
  end if;

  -- a module that lost a lesson is no longer completed
  delete from public.activity_feed f
  where f.user_id = v_user and f.kind = 'module_completed'
    and f.ref_id in (
      select a.meta ->> 'module' from public.activity_feed a
      where a.user_id = v_user and a.kind = 'lesson_completed' and a.ref_id = any (v_ids) and a.meta ->> 'module' is not null
    );
  delete from public.activity_feed f where f.user_id = v_user and f.kind = 'lesson_completed' and f.ref_id = any (v_ids);
  delete from public.progress_events e where e.user_id = v_user and e.kind = 'lesson_completed' and e.ref_id = any (v_ids);
  update public.lesson_state l set
    status = 'in_progress', first_completed_at = null, last_completed_at = null, times_completed = 0, updated_at = now()
  where l.user_id = v_user and l.lesson_id = any (v_ids);

  return v_n;
end $$;
revoke all on function public.unmark_lessons(text[]) from public, anon;
grant execute on function public.unmark_lessons(text[]) to authenticated;
