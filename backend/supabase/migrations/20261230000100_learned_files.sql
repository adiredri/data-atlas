-- Data Atlas backend, migration 13: the "למדתי" marks of the project files screen follow the account.
--
-- One row per file or folder the reader marked. Taking a mark back deletes the row. It is plain per-user memory, like resume_state:
-- no points, no feed, nothing a friend or the admin screens read.

create table public.learned_files (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  path text not null check (char_length(path) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (user_id, path)
);

-- A user keeps at most 2000 marks (the platform has about 200 files and folders).
create or replace function private.learned_files_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- BEFORE INSERT also fires for a row that already exists (on conflict do nothing), which never counts against the limit
  if not exists (select 1 from public.learned_files l where l.user_id = new.user_id and l.path = new.path)
     and (select count(*) from public.learned_files l where l.user_id = new.user_id) >= 2000 then
    raise exception 'learned_files_full' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function private.learned_files_limit() from public, anon;
create trigger learned_files_limit before insert on public.learned_files
  for each row execute function private.learned_files_limit();

alter table public.learned_files enable row level security;
revoke all on public.learned_files from anon, authenticated;
create policy learned_files_own on public.learned_files for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on public.learned_files to authenticated;
grant insert (path) on public.learned_files to authenticated;
