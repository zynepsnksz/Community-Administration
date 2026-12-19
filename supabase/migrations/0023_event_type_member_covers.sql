-- 0023: event type on the dashboard calendar (yüz yüze / YouTube / online),
-- so approved events get their own colour per type; and members add a cover
-- photo to their own Medium post while it is not published yet.

alter table public.calendar_events
  add column event_type text not null default 'face_to_face'
  constraint calendar_events_type_check
  check (event_type in ('face_to_face', 'youtube', 'online'));

-- Suggest and add now take the type. The old 3-argument versions are
-- replaced; p_type has a default so 3-argument calls keep working.
drop function public.event_suggest(text, date, text);
drop function public.event_add(text, date, text);

create function public.event_suggest(p_title text, p_date date, p_description text, p_type text default 'face_to_face')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.has_access() or not (private.in_any_committee() or private.is_assistant()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  if p_date is null then
    raise exception 'INVALID_DATE';
  end if;
  if coalesce(p_type, '') not in ('face_to_face', 'youtube', 'online') then
    raise exception 'INVALID_EVENT_TYPE';
  end if;
  insert into public.calendar_events (title, description, event_date, event_type, suggested_by)
  values (trim(p_title), trim(coalesce(p_description, '')), p_date, p_type, auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- The ambassador adds events directly (already approved).
create function public.event_add(p_title text, p_date date, p_description text, p_type text default 'face_to_face')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.has_access() or not private.is_ambassador(auth.uid()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  if p_date is null then
    raise exception 'INVALID_DATE';
  end if;
  if coalesce(p_type, '') not in ('face_to_face', 'youtube', 'online') then
    raise exception 'INVALID_EVENT_TYPE';
  end if;
  insert into public.calendar_events (title, description, event_date, event_type, status, suggested_by, reviewed_by)
  values (trim(p_title), trim(coalesce(p_description, '')), p_date, p_type, 'approved', auth.uid(), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- The ambassador changes any event's type; a suggester changes their own
-- while it still waits for approval.
create function public.event_set_type(p_id uuid, p_type text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if coalesce(p_type, '') not in ('face_to_face', 'youtube', 'online') then
    raise exception 'INVALID_EVENT_TYPE';
  end if;
  update public.calendar_events
  set event_type = p_type
  where id = p_id
    and (private.is_ambassador(auth.uid()) or (suggested_by = auth.uid() and status = 'suggested'));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

revoke execute on function
  public.event_suggest(text, date, text, text),
  public.event_add(text, date, text, text),
  public.event_set_type(uuid, text)
from public, anon;

grant execute on function
  public.event_suggest(text, date, text, text),
  public.event_add(text, date, text, text),
  public.event_set_type(uuid, text)
to authenticated;

-- Medium covers by the post's author ----------------------------------------

-- True when the signed-in user added this Medium post and it is not
-- published yet (they may still attach or replace its cover photo).
create function private.medium_own_draft(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_access() and exists (
    select 1 from public.medium_posts
    where id = p_id and created_by = auth.uid() and status <> 'published'
  );
$$;

revoke execute on function private.medium_own_draft(uuid) from public, anon;

create or replace function public.medium_post_set_cover(p_id uuid, p_cover_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_cover_url, '')), '');
begin
  if not (public.medium_head_access() or private.medium_own_draft(p_id)) then
    raise exception 'NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.medium_posts where id = p_id) then
    raise exception 'POST_NOT_FOUND';
  end if;
  if v_url is not null and v_url !~* (
       '^(https://\S+/storage/v1/object/public/covers/medium/\S+'
       || '|https://miro\.medium\.com/\S+'
       || '|https://cdn-images-[0-9]+\.medium\.com/\S+)$') then
    raise exception 'INVALID_URL';
  end if;
  update public.medium_posts set cover_url = v_url where id = p_id;
end;
$$;

-- Storage: as before, plus medium/<post id>.<ext> for the post's author
-- while it is unpublished.
create or replace function public.cover_upload_allowed(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (p_name like 'youtube/%'
      and public.permission_mode('link.update', private.committee_id('youtube')) = 'direct')
    or (p_name like 'medium/%' and public.medium_head_access())
    -- case: the uuid cast runs only on names that match the pattern.
    or case when p_name ~ '^medium/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
            then private.medium_own_draft(substring(p_name from 8 for 36)::uuid)
            else false end,
    false);
$$;
