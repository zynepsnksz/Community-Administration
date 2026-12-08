-- 0006: the dashboard. A calendar of events (core team members suggest, the
-- ambassador adds and approves) and notes with a chosen audience.
--
-- Who may write a note to whom:
--   committee member (vice head, core): everyone / their committee's head + ambassador / ambassador only
--   committee head, ambassador assistant: assistant + heads (+ ambassador) / ambassador only
--   member without a committee: everyone / ambassador only
--   ambassador: everyone / assistant + heads / one committee, as a note,
--               announcement, feedback or report
-- The ambassador reads every note; authors always read their own.

create function private.is_assistant()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and global_role = 'ambassador_assistant');
$$;

-- Role of the signed-in user in an active committee (null if none).
create function private.my_committee_role(p_committee_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select cm.role from public.committee_members cm
  join public.committees c on c.id = cm.committee_id
  where cm.user_id = auth.uid() and cm.committee_id = p_committee_id and c.is_active;
$$;

create function private.is_any_head()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.committee_members cm
    join public.committees c on c.id = cm.committee_id
    where cm.user_id = auth.uid() and cm.role = 'head' and c.is_active
  );
$$;

create function private.in_any_committee()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.committee_members cm
    join public.committees c on c.id = cm.committee_id
    where cm.user_id = auth.uid() and c.is_active
  );
$$;

-- Calendar -------------------------------------------------------------------

create table public.calendar_events (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(trim(title)) > 0),
  description  text not null default '',
  event_date   date not null,
  status       text not null default 'suggested'
               constraint calendar_events_status_check
               check (status in ('suggested', 'approved', 'rejected')),
  suggested_by uuid references public.profiles (id) on delete restrict,
  reviewed_by  uuid references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now()
);

create index calendar_events_date on public.calendar_events (event_date);

-- Core team (anyone in a committee) and the assistant suggest events.
create function public.event_suggest(p_title text, p_date date, p_description text)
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
  insert into public.calendar_events (title, description, event_date, suggested_by)
  values (trim(p_title), trim(coalesce(p_description, '')), p_date, auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- The ambassador adds events directly (already approved).
create function public.event_add(p_title text, p_date date, p_description text)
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
  insert into public.calendar_events (title, description, event_date, status, suggested_by, reviewed_by)
  values (trim(p_title), trim(coalesce(p_description, '')), p_date, 'approved', auth.uid(), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.event_review(p_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() or not private.is_ambassador(auth.uid()) then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.calendar_events
  set status = case when p_approve then 'approved' else 'rejected' end, reviewed_by = auth.uid()
  where id = p_id and status = 'suggested';
  if not found then
    raise exception 'EVENT_NOT_FOUND';
  end if;
end;
$$;

-- The ambassador deletes any event; a suggester withdraws their own pending one.
create function public.event_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.calendar_events
  where id = p_id
    and (private.is_ambassador(auth.uid()) or (suggested_by = auth.uid() and status = 'suggested'));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

create function public.event_visible(p_status text, p_suggested_by uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_access() and (
    p_status = 'approved' or p_suggested_by = auth.uid() or private.is_ambassador(auth.uid())
  );
$$;

-- Notes ----------------------------------------------------------------------

create table public.dashboard_notes (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles (id) on delete restrict,
  audience     text not null
               constraint dashboard_notes_audience_check
               check (audience in ('everyone', 'committee_head', 'leaders', 'committee', 'ambassador')),
  committee_id uuid references public.committees (id) on delete restrict,
  kind         text not null default 'note'
               constraint dashboard_notes_kind_check
               check (kind in ('note', 'announcement', 'feedback', 'report')),
  body         text not null check (length(trim(body)) > 0),
  created_at   timestamptz not null default now(),
  constraint dashboard_notes_committee_pair
    check ((audience in ('committee_head', 'committee')) = (committee_id is not null))
);

create index dashboard_notes_created on public.dashboard_notes (created_at desc);

create function public.note_visible(
  p_author uuid, p_audience text, p_committee_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_access() and (
    p_author = auth.uid()
    or private.is_ambassador(auth.uid())
    or p_audience = 'everyone'
    or (p_audience = 'committee_head' and private.my_committee_role(p_committee_id) = 'head')
    or (p_audience = 'leaders' and (private.is_assistant() or private.is_any_head()))
    or (p_audience = 'committee' and private.my_committee_role(p_committee_id) is not null)
  );
$$;

create function public.note_add(p_audience text, p_committee_id uuid, p_kind text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ambassador boolean := private.is_ambassador(auth.uid());
  v_leader boolean := private.is_assistant() or private.is_any_head();
  v_committee uuid := case when p_audience in ('committee_head', 'committee') then p_committee_id end;
  v_kind text := coalesce(nullif(p_kind, ''), 'note');
  v_role text;
  ok boolean;
  new_id uuid;
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_body, ''))) = 0 then
    raise exception 'INVALID_BODY';
  end if;
  if v_kind not in ('note', 'announcement', 'feedback', 'report') then
    raise exception 'INVALID_KIND';
  end if;
  if v_kind <> 'note' and not v_ambassador then
    raise exception 'NOT_ALLOWED';
  end if;

  if v_ambassador then
    ok := p_audience in ('everyone', 'leaders')
          or (p_audience = 'committee'
              and exists (select 1 from public.committees where id = v_committee and is_active));
  else
    v_role := case when v_committee is not null then private.my_committee_role(v_committee) end;
    ok := p_audience = 'ambassador'
          or (v_leader and p_audience = 'leaders')
          -- Committee members (not heads) write to everyone or to their head.
          or (not v_leader and p_audience = 'everyone')
          or (p_audience = 'committee_head' and coalesce(v_role in ('vice_head', 'core'), false));
  end if;
  if not coalesce(ok, false) then
    raise exception 'INVALID_AUDIENCE';
  end if;

  insert into public.dashboard_notes (author_id, audience, committee_id, kind, body)
  values (auth.uid(), p_audience, v_committee, v_kind, trim(p_body))
  returning id into new_id;
  return new_id;
end;
$$;

create function public.note_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.dashboard_notes
  where id = p_id and (author_id = auth.uid() or private.is_ambassador(auth.uid()));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

-- Grants and read policies ------------------------------------------------------

revoke execute on function
  private.is_assistant(),
  private.my_committee_role(uuid),
  private.is_any_head(),
  private.in_any_committee(),
  public.event_suggest(text, date, text),
  public.event_add(text, date, text),
  public.event_review(uuid, boolean),
  public.event_delete(uuid),
  public.event_visible(text, uuid),
  public.note_visible(uuid, text, uuid),
  public.note_add(text, uuid, text, text),
  public.note_delete(uuid)
from public, anon;

grant execute on function
  public.event_suggest(text, date, text),
  public.event_add(text, date, text),
  public.event_review(uuid, boolean),
  public.event_delete(uuid),
  public.event_visible(text, uuid),
  public.note_visible(uuid, text, uuid),
  public.note_add(text, uuid, text, text),
  public.note_delete(uuid)
to authenticated;

alter table public.calendar_events enable row level security;
alter table public.dashboard_notes enable row level security;

-- Approved events for everyone; pending and rejected ones for the ambassador
-- and whoever suggested them.
create policy calendar_events_select on public.calendar_events
  for select to authenticated using (public.event_visible(status, suggested_by));

create policy dashboard_notes_select on public.dashboard_notes
  for select to authenticated using (public.note_visible(author_id, audience, committee_id));
