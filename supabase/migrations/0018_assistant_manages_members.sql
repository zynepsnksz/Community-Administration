-- 0018: the ambassador's assistant manages members without approval:
-- invites, sign-up approvals, global and committee roles, (re)activation,
-- temporary passwords and committees (zeynep, 2026-12-13: "kampüs elçisi
-- hariç her şeyi yapabilsin"). Everything that touches the ambassador stays
-- with the ambassador: the ambassador transfer has no rule (ambassador-only),
-- and the functions below refuse to change the ambassador's account.
--
-- Also (same request): dashboard notes of kind "Rapor" are readable by everyone.

insert into public.permission_rules (action, role, needs_approval) values
  ('admin.view',              'ambassador_assistant', false),
  ('invite.add',              'ambassador_assistant', false),
  ('invite.remove',           'ambassador_assistant', false),
  ('user.approve',            'ambassador_assistant', false),
  ('user.set_global_role',    'ambassador_assistant', false),
  ('user.set_committee_role', 'ambassador_assistant', false),
  ('user.deactivate',         'ambassador_assistant', false),
  ('user.reactivate',         'ambassador_assistant', false),
  ('user.set_temp_password',  'ambassador_assistant', false),
  ('committee.create',        'ambassador_assistant', false),
  ('committee.update',        'ambassador_assistant', false),
  ('committee.archive',       'ambassador_assistant', false)
on conflict (action, role) do update set needs_approval = false;

-- Replaces the 0002 version: nobody but the ambassador sets a temporary
-- password on their own account or on the ambassador's (that would be a
-- takeover of the ambassador account).
create or replace function public.set_temporary_password(target_user_id uuid, temporary_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('user.set_temp_password');
  if not private.is_ambassador(auth.uid())
     and (target_user_id = auth.uid() or private.is_ambassador(target_user_id)) then
    raise exception 'CANNOT_CHANGE_SELF_OR_AMBASSADOR';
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

-- Replaces the 0017 version: only the ambassador changes their own
-- committee roles; nobody else changes their own either.
create or replace function public.admin_set_committee_role(p_user_id uuid, p_committee_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('user.set_committee_role', p_committee_id);
  if not private.is_ambassador(auth.uid())
     and (p_user_id = auth.uid() or private.is_ambassador(p_user_id)) then
    raise exception 'CANNOT_CHANGE_SELF_OR_AMBASSADOR';
  end if;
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

revoke execute on function
  public.set_temporary_password(uuid, text),
  public.admin_set_committee_role(uuid, uuid, text)
from public, anon;
grant execute on function
  public.set_temporary_password(uuid, text),
  public.admin_set_committee_role(uuid, uuid, text)
to authenticated;

-- Reports on the dashboard: everyone with access reads them, whatever
-- audience they were written for.
drop policy dashboard_notes_select on public.dashboard_notes;
create policy dashboard_notes_select on public.dashboard_notes
  for select to authenticated
  using ((kind = 'report' and public.has_access()) or public.note_visible(author_id, audience, committee_id));
