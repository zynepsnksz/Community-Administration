-- 0029: "Genel rapor" on Raporlar (zeynep): reports that belong to no
-- committee. The ambassador and the assistant add, edit and delete them.

alter table public.archive_links
  alter column committee_id drop not null,
  add constraint archive_links_committee_check
  check (committee_id is not null or kind = 'report');

-- Replaces the 0015 version: a report without a committee is a general one.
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
    if v_committee is null then
      if not (private.is_ambassador(auth.uid()) or private.is_assistant()) then
        raise exception 'NOT_ALLOWED';
      end if;
    else
      if not exists (select 1 from public.committees where id = v_committee and is_active) then
        raise exception 'COMMITTEE_NOT_FOUND';
      end if;
      if not exists (
        select 1 from public.committee_members
        where user_id = auth.uid() and committee_id = v_committee and role = 'head'
      ) and not private.is_ambassador(auth.uid()) then
        raise exception 'NOT_ALLOWED';
      end if;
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

-- Replaces the 0003 versions: general reports are edited and deleted by the
-- ambassador and the assistant only; everything else as before.
create or replace function public.link_update(
  p_id uuid, p_title text, p_url text, p_description text, p_published_at date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
begin
  select committee_id into v_committee from public.archive_links where id = p_id;
  if not found then
    raise exception 'LINK_NOT_FOUND';
  end if;
  if v_committee is null then
    if not (public.has_access() and (private.is_ambassador(auth.uid()) or private.is_assistant())) then
      raise exception 'NOT_ALLOWED';
    end if;
  else
    perform private.require_permission('link.update', v_committee);
  end if;
  perform private.check_link(p_title, p_url);
  update public.archive_links
  set title = trim(p_title), url = trim(p_url),
      description = trim(coalesce(p_description, '')), published_at = p_published_at
  where id = p_id;
end;
$$;

create or replace function public.link_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
begin
  select committee_id into v_committee from public.archive_links where id = p_id;
  if not found then
    raise exception 'LINK_NOT_FOUND';
  end if;
  if v_committee is null then
    if not (public.has_access() and (private.is_ambassador(auth.uid()) or private.is_assistant())) then
      raise exception 'NOT_ALLOWED';
    end if;
  else
    perform private.require_permission('link.delete', v_committee);
  end if;
  delete from public.archive_links where id = p_id;
end;
$$;
