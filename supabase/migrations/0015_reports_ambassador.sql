-- 0015: the ambassador adds reports too, for any active committee.
-- Committee heads keep adding reports for their own committee; nobody else
-- (not the assistant, vice heads or core team).

-- Replaces the 0005 version: only the report check changes.
create or replace function public.link_add(
  p_kind text, p_committee_id uuid, p_title text, p_url text,
  p_description text, p_published_at date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
  new_id uuid;
begin
  if p_kind not in ('youtube', 'medium', 'report') then
    raise exception 'INVALID_KIND';
  end if;
  v_committee := case p_kind
    when 'youtube' then private.committee_id('youtube')
    when 'medium' then private.committee_id('medium')
    when 'report' then p_committee_id
  end;

  if p_kind = 'report' then
    if not public.has_access() then
      raise exception 'NOT_ALLOWED';
    end if;
    if v_committee is null
       or not exists (select 1 from public.committees where id = v_committee and is_active) then
      raise exception 'COMMITTEE_NOT_FOUND';
    end if;
    if not exists (
      select 1 from public.committee_members
      where user_id = auth.uid() and committee_id = v_committee and role = 'head'
    ) and not private.is_ambassador(auth.uid()) then
      raise exception 'NOT_ALLOWED';
    end if;
  else
    perform private.require_permission('link.add', v_committee);
    if v_committee is null
       or not exists (select 1 from public.committees where id = v_committee and is_active) then
      raise exception 'COMMITTEE_NOT_FOUND';
    end if;
  end if;
  perform private.check_link(p_title, p_url);

  insert into public.archive_links (kind, committee_id, title, url, description, published_at, created_by)
  values (p_kind, v_committee, trim(p_title), trim(p_url), trim(coalesce(p_description, '')),
          p_published_at, auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;
