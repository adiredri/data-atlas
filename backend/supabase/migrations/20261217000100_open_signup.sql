-- Open signup (ADR 0025): anyone can create an account with a username and a password. Invite codes stay optional:
-- a code still grants admin or keeps a reserved username, but the signup function no longer requires one.

-- Registration without a code records no redemption.
create or replace function public.svc_register_user(p_user uuid, p_alias text, p_hash text, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean;
begin
  insert into private.auth_aliases (user_id, email) values (p_user, p_alias);
  insert into private.recovery_codes (user_id, code_hash) values (p_user, p_hash);
  if p_code is not null then
    insert into private.invite_redemptions (code, user_id) values (p_code, p_user);
    select c.grants_admin into v_admin from private.invite_codes c where c.code = p_code;
    if coalesce(v_admin, false) then
      insert into public.admins (user_id) values (p_user) on conflict do nothing;
    end if;
  end if;
end $$;

-- A username held by a live, unused invite (for example the admin's) can only be taken with that invite.
create or replace function public.svc_username_reserved(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.invite_codes c
    where c.reserved_username = lower(btrim(p_username)) and c.uses < c.max_uses
      and (c.expires_at is null or c.expires_at > now())
  )
$$;

revoke all on function public.svc_username_reserved(text) from public, anon, authenticated;
grant execute on function public.svc_username_reserved(text) to service_role;
