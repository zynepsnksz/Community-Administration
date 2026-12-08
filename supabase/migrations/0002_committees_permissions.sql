-- 0002: committees, committee roles, the permission table and admin functions.
--
-- Permissions are data (PLAN.md, "Genişletilebilirlik ilkeleri"):
--   permission_actions  every action the site knows, with a Turkish description
--   permission_rules    which role may do it, and whether it needs approval
-- The ambassador may do everything without approval and needs no rows.
-- permission_mode() evaluates the rules here; src/lib/permissions.ts does the
-- same in the app, and tests/permissions.test.mjs checks that both agree.
--
-- Admin writes go only through the security definer functions below, which
-- check permission_mode() first. Tables get no write policies.

-- Committees -----------------------------------------------------------------

create table public.committees (
  id         uuid primary key default gen_random_uuid(),
  -- slug never changes (code and URLs use it); name can be renamed.
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       text not null check (length(trim(name)) > 0),
  is_active  boolean not null default true,   -- false: archived, never deleted
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.committees (slug, name, sort_order) values
  ('youtube', 'YouTube', 1),
  ('medium', 'Medium', 2),
  ('social-media', 'Sosyal Medya', 3),
  ('organization', 'Organizasyon ve Sponsorluk', 4),
  ('technical', 'Teknik', 5),
  ('pr', 'PR ve Üye İlişkileri', 6);

create table public.committee_members (
  user_id      uuid not null references public.profiles (id) on delete restrict,
  committee_id uuid not null references public.committees (id) on delete restrict,
  role         text not null
               constraint committee_members_role_check
               check (role in ('head', 'vice_head', 'core')),
  created_at   timestamptz not null default now(),
  primary key (user_id, committee_id)
);

-- One head per committee (vice heads' approvals go to them).
create unique index committee_members_single_head
  on public.committee_members (committee_id) where role = 'head';

-- Permission table -----------------------------------------------------------

create table public.permission_actions (
  action      text primary key check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  scope       text not null check (scope in ('global', 'committee')),
  description text not null
);

create table public.permission_rules (
  action         text not null references public.permission_actions (action) on delete cascade,
  -- Global roles, committee roles (count only in that committee) or 'member'
  -- (anyone with access).
  role           text not null
                 constraint permission_rules_role_check
                 check (role in ('ambassador_assistant', 'member', 'head', 'vice_head', 'core')),
  needs_approval boolean not null default false,
  primary key (action, role)
);

insert into public.permission_actions (action, scope, description) values
  ('admin.view',              'global',    'Yönetim sayfasını açmak'),
  ('invite.add',              'global',    'Davet listesine e-posta eklemek'),
  ('invite.remove',           'global',    'Davet listesinden e-posta çıkarmak'),
  ('user.set_global_role',    'global',    'Genel rol atamak (elçi hariç)'),
  ('user.set_committee_role', 'committee', 'Kişiyi komiteye eklemek, rolünü değiştirmek ya da çıkarmak'),
  ('user.deactivate',         'global',    'Kullanıcıyı pasife almak'),
  ('user.reactivate',         'global',    'Pasif kullanıcıyı yeniden aktif etmek'),
  ('user.set_temp_password',  'global',    'Kullanıcıya geçici şifre atamak'),
  ('ambassador.transfer',     'global',    'Elçi rolünü başka birine devretmek'),
  ('committee.create',        'global',    'Yeni komite eklemek'),
  ('committee.update',        'global',    'Komitenin adını ve sırasını değiştirmek'),
  ('committee.archive',       'global',    'Komiteyi arşivlemek ya da arşivden çıkarmak');

-- Actions without rows (temporary password, ambassador transfer) are
-- ambassador-only. Critical actions (removing, role changes) need approval.
insert into public.permission_rules (action, role, needs_approval) values
  ('admin.view',              'ambassador_assistant', false),
  ('invite.add',              'ambassador_assistant', false),
  ('invite.remove',           'ambassador_assistant', true),
  ('user.set_global_role',    'ambassador_assistant', true),
  ('user.set_committee_role', 'ambassador_assistant', true),
  ('user.deactivate',         'ambassador_assistant', true),
  ('user.reactivate',         'ambassador_assistant', false),
  ('committee.create',        'ambassador_assistant', false),
  ('committee.update',        'ambassador_assistant', false),
  ('committee.archive',       'ambassador_assistant', true);

-- 'direct', 'approval' or null (not allowed) for the signed-in user.
-- The strongest matching role wins: any rule without approval makes it direct.
create function public.permission_mode(p_action text, p_committee_id uuid default null)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with my_roles as (
    select p.global_role as role from public.profiles p where p.id = auth.uid()
    union all
    select 'member'
    union all
    select cm.role
    from public.committee_members cm
    join public.committees c on c.id = cm.committee_id
    where cm.user_id = auth.uid() and cm.committee_id = p_committee_id and c.is_active
  ),
  matches as (
    select r.needs_approval
    from public.permission_rules r
    join my_roles m on m.role = r.role
    where r.action = p_action
  )
  select case
    when not public.has_access() then null
    when exists (select 1 from my_roles where role = 'ambassador') then 'direct'
    when exists (select 1 from matches where not needs_approval) then 'direct'
    when exists (select 1 from matches) then 'approval'
  end;
$$;

-- Raises NOT_ALLOWED or NEEDS_APPROVAL unless the user may act directly.
-- (Step 3 turns NEEDS_APPROVAL into an approval request.)
create function private.require_permission(p_action text, p_committee_id uuid default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  mode text := public.permission_mode(p_action, p_committee_id);
begin
  if mode is null then
    raise exception 'NOT_ALLOWED';
  elsif mode = 'approval' then
    raise exception 'NEEDS_APPROVAL';
  end if;
end;
$$;

create function private.is_ambassador(p_user_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = p_user_id and global_role = 'ambassador');
$$;

-- Admin functions ------------------------------------------------------------

create function public.admin_invite(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
begin
  perform private.require_permission('invite.add');
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'INVALID_EMAIL';
  end if;
  insert into public.allowed_emails (email, invited_by)
  values (v_email, auth.uid())
  on conflict do nothing;
end;
$$;

-- Removing an email ends that user's access (has_access joins the list).
create function public.admin_uninvite(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
begin
  perform private.require_permission('invite.remove');
  if exists (
    select 1 from public.profiles p
    where p.email = v_email and (p.global_role = 'ambassador' or p.id = auth.uid())
  ) then
    raise exception 'CANNOT_CHANGE_SELF_OR_AMBASSADOR';
  end if;
  delete from public.allowed_emails a where a.email = v_email;
end;
$$;

-- The ambassador role is only handed over with transfer_ambassador().
create function public.admin_set_global_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('user.set_global_role');
  if p_role not in ('ambassador_assistant', 'member') then
    raise exception 'INVALID_ROLE';
  end if;
  if p_user_id = auth.uid() or private.is_ambassador(p_user_id) then
    raise exception 'CANNOT_CHANGE_SELF_OR_AMBASSADOR';
  end if;
  update public.profiles set global_role = p_role where id = p_user_id;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;
end;
$$;

-- p_role null removes the user from the committee.
create function public.admin_set_committee_role(p_user_id uuid, p_committee_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('user.set_committee_role', p_committee_id);
  if not exists (select 1 from public.committees where id = p_committee_id and is_active) then
    raise exception 'COMMITTEE_NOT_FOUND';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'USER_NOT_FOUND';
  end if;

  if p_role is null then
    delete from public.committee_members
    where user_id = p_user_id and committee_id = p_committee_id;
  else
    insert into public.committee_members (user_id, committee_id, role)
    values (p_user_id, p_committee_id, p_role)
    on conflict (user_id, committee_id) do update set role = excluded.role;
  end if;
exception
  when unique_violation then raise exception 'COMMITTEE_HAS_HEAD';
  when check_violation then raise exception 'INVALID_ROLE';
end;
$$;

create function public.admin_set_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission(
    case when p_active then 'user.reactivate' else 'user.deactivate' end
  );
  if p_user_id = auth.uid() or private.is_ambassador(p_user_id) then
    raise exception 'CANNOT_CHANGE_SELF_OR_AMBASSADOR';
  end if;
  update public.profiles set is_active = p_active where id = p_user_id;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;
  if not p_active then
    delete from auth.sessions where user_id = p_user_id;
  end if;
end;
$$;

-- Replaces the 0001 version: the check now comes from the permission table.
create or replace function public.set_temporary_password(target_user_id uuid, temporary_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('user.set_temp_password');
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

-- The current ambassador hands the role to an active user and becomes a member.
create function public.transfer_ambassador(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('ambassador.transfer');
  if not private.is_ambassador(auth.uid()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_user_id = auth.uid() or not exists (
    select 1 from public.profiles p
    join public.allowed_emails a on a.email = p.email
    where p.id = p_user_id and p.is_active
  ) then
    raise exception 'INVALID_TARGET';
  end if;

  -- Demote first: only one ambassador may exist at a time.
  update public.profiles set global_role = 'member' where id = auth.uid();
  update public.profiles set global_role = 'ambassador' where id = p_user_id;
end;
$$;

create function public.committee_create(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform private.require_permission('committee.create');
  insert into public.committees (name, slug, sort_order)
  values (
    trim(p_name),
    p_slug,
    (select coalesce(max(sort_order), 0) + 1 from public.committees)
  )
  returning id into new_id;
  return new_id;
exception
  when unique_violation then raise exception 'SLUG_TAKEN';
  when check_violation then raise exception 'INVALID_COMMITTEE';
end;
$$;

create function public.committee_update(p_committee_id uuid, p_name text, p_sort_order integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('committee.update');
  update public.committees
  set name = trim(p_name), sort_order = p_sort_order
  where id = p_committee_id;
  if not found then
    raise exception 'COMMITTEE_NOT_FOUND';
  end if;
exception
  when check_violation then raise exception 'INVALID_COMMITTEE';
end;
$$;

-- Archived committees stay readable; roles in them stop granting permissions.
create function public.committee_set_archived(p_committee_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('committee.archive');
  update public.committees set is_active = not p_archived where id = p_committee_id;
  if not found then
    raise exception 'COMMITTEE_NOT_FOUND';
  end if;
end;
$$;

-- Grants ---------------------------------------------------------------------

revoke execute on function
  public.permission_mode(text, uuid),
  public.admin_invite(text),
  public.admin_uninvite(text),
  public.admin_set_global_role(uuid, text),
  public.admin_set_committee_role(uuid, uuid, text),
  public.admin_set_active(uuid, boolean),
  public.transfer_ambassador(uuid),
  public.committee_create(text, text),
  public.committee_update(uuid, text, integer),
  public.committee_set_archived(uuid, boolean)
from public, anon;

grant execute on function
  public.permission_mode(text, uuid),
  public.admin_invite(text),
  public.admin_uninvite(text),
  public.admin_set_global_role(uuid, text),
  public.admin_set_committee_role(uuid, uuid, text),
  public.admin_set_active(uuid, boolean),
  public.transfer_ambassador(uuid),
  public.committee_create(text, text),
  public.committee_update(uuid, text, integer),
  public.committee_set_archived(uuid, boolean)
to authenticated;

-- Read policies --------------------------------------------------------------

alter table public.committees enable row level security;
alter table public.committee_members enable row level security;
alter table public.permission_actions enable row level security;
alter table public.permission_rules enable row level security;

create policy committees_select on public.committees
  for select to authenticated using (public.has_access());

create policy committee_members_select on public.committee_members
  for select to authenticated using (public.has_access());

create policy permission_actions_select on public.permission_actions
  for select to authenticated using (public.has_access());

create policy permission_rules_select on public.permission_rules
  for select to authenticated using (public.has_access());

-- Only those who manage invites see the list.
create policy allowed_emails_select on public.allowed_emails
  for select to authenticated using (public.permission_mode('invite.add') is not null);
