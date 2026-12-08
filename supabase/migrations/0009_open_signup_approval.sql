-- 0009: open sign-up with approval.
-- Anyone can create an account from /signup. If the email was invited
-- ("Üye ekle") and the sign-up carries the invite link's token (0008), the
-- account is approved at once with the planned committee role, as before. Otherwise it
-- waits as 'pending' until someone with user.approve (the ambassador, unless
-- a rule is added in "Yetkiler") approves or rejects it. Pending and rejected
-- users see no data: access still needs the email on allowed_emails, and
-- approving puts it there.

alter table public.profiles
  add column approval_status text not null default 'approved'
             constraint profiles_approval_status_check
             check (approval_status in ('pending', 'approved', 'rejected'));
-- Existing accounts stay approved; new ones start pending (see handle_new_user).
alter table public.profiles alter column approval_status set default 'pending';

insert into public.permission_actions (action, scope, description) values
  ('user.approve', 'global', 'Kayıt olan kişiyi onaylamak ya da reddetmek');

-- Replaces the 0008 version: uninvited emails, and invited ones without the
-- right token, are no longer refused; they get a pending profile instead
-- (and no committee role).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.allowed_emails;
begin
  -- Test users (src/lib/test-users.json) can only exist in the dev project.
  if lower(new.email) like '%@hsdhitit.test' and not private.is_dev_project() then
    raise exception 'TEST_USER_OUTSIDE_DEV';
  end if;

  select * into v_invite from public.allowed_emails where email = lower(new.email);
  -- Knowing an invited address is not enough: only the invite link's token
  -- approves the account and gives the planned role.
  if v_invite.email is not null
     and coalesce(new.raw_user_meta_data ->> 'invite_token', '') <> v_invite.invite_token then
    v_invite := null;
  end if;

  insert into public.profiles (id, email, full_name, approval_status)
  values (
    new.id,
    lower(new.email),
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      v_invite.full_name,
      ''
    ),
    case when v_invite.email is null then 'pending' else 'approved' end
  );

  if v_invite.committee_id is not null then
    insert into public.committee_members (user_id, committee_id, role)
    select new.id, c.id, v_invite.committee_role
    from public.committees c
    where c.id = v_invite.committee_id and c.is_active
    on conflict do nothing;
  end if;
  return new;
end;
$$;

-- Replaces the 0001 version: adds 'pending' for accounts waiting for approval.
-- Only approved accounts get in, even if their email is on allowed_emails
-- (someone who signed up with an invited address but without the token).
create or replace function public.access_status()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case
       when not p.is_active or p.approval_status = 'rejected' then 'no_access'
       when p.approval_status = 'pending' then 'pending'
       when a.email is null then 'no_access'
       when p.must_change_password then 'must_change_password'
       else 'ok'
     end
     from public.profiles p
     left join public.allowed_emails a on a.email = p.email
     where p.id = auth.uid()),
    'no_access'
  );
$$;

-- Approves a pending (or earlier rejected) account, optionally with a
-- committee role. The email goes on allowed_emails, which is what gives access.
create function public.admin_approve_user(
  p_user_id uuid, p_committee_id uuid default null, p_role text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  perform private.require_permission('user.approve');
  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;
  if v_profile.approval_status = 'approved' then
    raise exception 'NOT_PENDING';
  end if;

  update public.profiles set approval_status = 'approved' where id = p_user_id;
  insert into public.allowed_emails (email, invited_by, full_name)
  values (v_profile.email, auth.uid(), v_profile.full_name)
  on conflict (email) do nothing;

  if p_committee_id is not null then
    perform public.admin_set_committee_role(p_user_id, p_committee_id, coalesce(nullif(p_role, ''), 'core'));
  end if;
end;
$$;

create function public.admin_reject_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('user.approve');
  update public.profiles set approval_status = 'rejected'
  where id = p_user_id and approval_status = 'pending';
  if not found then
    raise exception 'NOT_PENDING';
  end if;
  delete from auth.sessions where user_id = p_user_id;
end;
$$;

-- Replaces the 0001 policy: pending and rejected accounts are visible only to
-- themselves and to those who approve sign-ups (not on "Üyeler").
drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or (public.has_access()
        and (approval_status = 'approved' or public.permission_mode('user.approve') is not null))
  );

revoke execute on function
  public.admin_approve_user(uuid, uuid, text),
  public.admin_reject_user(uuid)
from public, anon;
grant execute on function
  public.admin_approve_user(uuid, uuid, text),
  public.admin_reject_user(uuid)
to authenticated;
