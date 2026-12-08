-- 0017: nobody but the ambassador changes their own committee role.
-- Setting committee roles stays with the ambassador and (by the permission
-- table) the ambassador's assistant; an assistant can no longer put
-- themselves into a committee or make themselves head.
create or replace function public.admin_set_committee_role(p_user_id uuid, p_committee_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('user.set_committee_role', p_committee_id);
  if p_user_id = auth.uid() and not private.is_ambassador(auth.uid()) then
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

revoke execute on function public.admin_set_committee_role(uuid, uuid, text) from public, anon;
grant execute on function public.admin_set_committee_role(uuid, uuid, text) to authenticated;
