-- 0028: event time and online meeting link on the dashboard calendar
-- (zeynep). The calendar's day panel shows the time, and the venue for
-- face-to-face events (from Organizasyon) or the link for online ones.

alter table public.calendar_events
  add column event_time time,
  add column meeting_url text
  constraint calendar_events_meeting_url_check
  check (meeting_url is null or meeting_url ~* '^https?://\S+$');

-- Suggest and add take the time and link too; both default to null so the
-- 4-argument calls keep working.
drop function public.event_suggest(text, date, text, text);
drop function public.event_add(text, date, text, text);

create function public.event_suggest(
  p_title text, p_date date, p_description text, p_type text default 'face_to_face',
  p_time time default null, p_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  v_url text := nullif(trim(coalesce(p_url, '')), '');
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
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  insert into public.calendar_events (title, description, event_date, event_type, event_time, meeting_url, suggested_by)
  values (trim(p_title), trim(coalesce(p_description, '')), p_date, p_type, p_time,
          case when p_type = 'face_to_face' then null else v_url end, auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.event_add(
  p_title text, p_date date, p_description text, p_type text default 'face_to_face',
  p_time time default null, p_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
  v_url text := nullif(trim(coalesce(p_url, '')), '');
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
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  insert into public.calendar_events
    (title, description, event_date, event_type, event_time, meeting_url, status, suggested_by, reviewed_by)
  values (trim(p_title), trim(coalesce(p_description, '')), p_date, p_type, p_time,
          case when p_type = 'face_to_face' then null else v_url end, 'approved', auth.uid(), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- Time and link of an existing event: the ambassador, the assistant and
-- Organizasyon any event; a suggester their own while it waits for approval.
create function public.event_set_details(p_id uuid, p_time time, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_url, '')), '');
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.calendar_events
  set event_time = p_time,
      meeting_url = case when event_type = 'face_to_face' then null else v_url end
  where id = p_id
    and (private.is_ambassador(auth.uid()) or private.is_assistant() or private.org_worker()
         or (suggested_by = auth.uid() and status = 'suggested'));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

revoke execute on function
  public.event_suggest(text, date, text, text, time, text),
  public.event_add(text, date, text, text, time, text),
  public.event_set_details(uuid, time, text)
from public, anon;

grant execute on function
  public.event_suggest(text, date, text, text, time, text),
  public.event_add(text, date, text, text, time, text),
  public.event_set_details(uuid, time, text)
to authenticated;
