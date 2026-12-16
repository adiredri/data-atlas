-- Data Atlas backend, migration 8: personal profile (redesign workstream D3a).
--
-- Adds the personal fields of the profile page and the `avatars` Storage bucket. Visibility follows the privacy rules already in place:
--   * `profiles.avatar_path` (uploaded photo): any signed-in member, like the rest of `profiles`, so chat and search can show it.
--   * new `profile_details` columns (first/last name, experience, company, links): the owner and friends according to `privacy`.
--   * `profile_private` (birth year, city): the owner only, never a friend. The age is computed in the browser from the birth year.
-- Everything stays inside the free tier: one small row per user and one <= 512 KB image per user (the browser shrinks it to 256x256 webp).

-- profiles: path of the uploaded photo inside the `avatars` bucket (`<user id>/<file>`); null means "use the preset in `avatar`".
alter table public.profiles
  add column avatar_path text,
  add constraint profiles_avatar_path_format check (
    avatar_path is null
    or (avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$' and avatar_path like id::text || '/%')
  );
grant update (avatar_path) on public.profiles to authenticated;

-- profile_details: friend-visible personal fields.
alter table public.profile_details
  add column first_name text check (first_name is null or char_length(btrim(first_name)) between 1 and 40),
  add column last_name text check (last_name is null or char_length(btrim(last_name)) between 1 and 40),
  add column years_experience smallint check (years_experience is null or years_experience between 0 and 60),
  add column company text check (company is null or char_length(btrim(company)) between 1 and 80),
  add column links jsonb not null default '{}'::jsonb check (jsonb_typeof(links) = 'object' and octet_length(links::text) <= 600);
grant update (first_name, last_name, years_experience, company, links) on public.profile_details to authenticated;

-- links: only `linkedin` and `github`, each a plain https URL (no javascript: or data: links can ever be stored).
create or replace function private.validate_profile_links() returns trigger
language plpgsql set search_path = '' as $$
declare k text; v jsonb;
begin
  for k, v in select * from pg_catalog.jsonb_each(new.links) loop
    if k not in ('linkedin', 'github') then
      raise exception 'invalid_links: unknown key %', k using errcode = '23514';
    end if;
    if jsonb_typeof(v) <> 'string' or (v #>> '{}') !~ '^https://[A-Za-z0-9.-]+(/[^[:space:]<>"]{0,200})?$' then
      raise exception 'invalid_links: % must be an https URL', k using errcode = '23514';
    end if;
  end loop;
  return new;
end $$;
create trigger profile_details_links before insert or update of links on public.profile_details
  for each row execute function private.validate_profile_links();

-- profile_private: owner-only fields. No policy lets anyone else read it, friends included.
create table public.profile_private (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  birth_year smallint check (birth_year is null or birth_year between 1920 and 2030),
  city text check (city is null or char_length(btrim(city)) between 1 and 60),
  updated_at timestamptz not null default now()
);
create trigger profile_private_updated_at before update on public.profile_private
  for each row execute function private.set_updated_at();
alter table public.profile_private enable row level security;
revoke all on public.profile_private from anon, authenticated;
create policy profile_private_select_own on public.profile_private for select to authenticated using (user_id = (select auth.uid()));
create policy profile_private_insert_own on public.profile_private for insert to authenticated with check (user_id = (select auth.uid()));
create policy profile_private_update_own on public.profile_private for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select on public.profile_private to authenticated;
grant insert (user_id, birth_year, city) on public.profile_private to authenticated;
grant update (user_id, birth_year, city) on public.profile_private to authenticated;

-- Storage: public bucket (a photo URL needs no token, like any avatar), 512 KB, images only. Members write only inside their own
-- `<user id>/` folder and may list only that folder; the public URL needs no policy to be read.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_select_own on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
