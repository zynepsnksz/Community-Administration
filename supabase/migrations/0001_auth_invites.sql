-- 0001: invite list, profiles, the sign-up gate and temporary passwords.
-- Only emails in allowed_emails can create an account. A user keeps access
-- while their profile is active and their email is still on the list.
-- Roles are text + check, not enums, so later migrations can rename or drop
-- values easily (see PLAN.md, "Genişletilebilirlik ilkeleri").

create table public.allowed_emails (
  email      text primary key check (email = lower(email)),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  -- on delete restrict: users are deactivated, never deleted, so history stays.
  id                   uuid primary key references auth.users (id) on delete restrict,
  full_name            text not null default '',
  email                text not null unique check (email = lower(email)),
  linkedin_url         text,
  global_role          text not null default 'member'
                       constraint profiles_global_role_check
                       check (global_role in ('ambassador', 'ambassador_assistant', 'member')),
  is_active            boolean not null default true,
  -- Set when the ambassador assigns a temporary password; cleared when the
  -- user picks a new one.
  must_change_password boolean not null default false,
  created_at           timestamptz not null default now()
);

-- There is exactly one ambassador at a time.
create unique index profiles_single_ambassador
  on public.profiles (global_role) where global_role = 'ambassador';

-- Per-database settings, not reachable through the API.
-- `npm run db:mark-dev` sets environment = 'dev' on the development project only.
create schema if not exists private;

create table private.settings (
  key   text primary key,
  value text not null
);

create function private.is_dev_project()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from private.settings where key = 'environment' and value = 'dev');
$$;

-- Runs inside the auth.users insert: raising here cancels the sign-up,
-- so uninvited emails never get a user row.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.allowed_emails where email = lower(new.email)) then
    raise exception 'EMAIL_NOT_INVITED';
  end if;

  -- Test users (src/lib/test-users.json) can only exist in the dev project.
  if lower(new.email) like '%@hsdhitit.test' and not private.is_dev_project() then
    raise exception 'TEST_USER_OUTSIDE_DEV';
  end if;

  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Any password change clears the "must change" flag. set_temporary_password
-- sets the flag again right after its own change.
create function public.handle_password_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set must_change_password = false where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_password_changed
  after update of encrypted_password on auth.users
  for each row
  when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.handle_password_change();

-- 'ok', 'must_change_password' or 'no_access' for the signed-in user.
create function public.access_status()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case when p.must_change_password then 'must_change_password' else 'ok' end
     from public.profiles p
     join public.allowed_emails a on a.email = p.email
     where p.id = auth.uid() and p.is_active),
    'no_access'
  );
$$;

-- True when the signed-in user may use the site. Every RLS policy builds on
-- this, so a user with a temporary password sees no data until they change it.
create function public.has_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.access_status() = 'ok';
$$;

-- The ambassador gives a user a temporary password (there is no
-- "forgot password" email). The user's sessions end and they must pick a
-- new password on their next sign-in.
create function public.set_temporary_password(target_user_id uuid, temporary_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() or not exists (
    select 1 from public.profiles where id = auth.uid() and global_role = 'ambassador'
  ) then
    raise exception 'NOT_ALLOWED';
  end if;

  if length(temporary_password) < 8 then
    raise exception 'PASSWORD_TOO_SHORT';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(temporary_password, extensions.gen_salt('bf')),
      updated_at = now()
  where id = target_user_id;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  delete from auth.sessions where user_id = target_user_id;
  update public.profiles set must_change_password = true where id = target_user_id;
end;
$$;

revoke execute on function public.access_status() from public, anon;
revoke execute on function public.has_access() from public, anon;
revoke execute on function public.set_temporary_password(uuid, text) from public, anon;
grant execute on function public.access_status() to authenticated;
grant execute on function public.has_access() to authenticated;
grant execute on function public.set_temporary_password(uuid, text) to authenticated;

alter table public.allowed_emails enable row level security;
alter table public.profiles enable row level security;

-- Users can always read their own profile (to see why access is denied);
-- members with access can read everyone's. Write policies come in step 2.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.has_access());
