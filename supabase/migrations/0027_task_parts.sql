-- 0027: more than one person on a task (zeynep, 2026-12-19).
--
-- E.g. PR announces an event in every class group, a different member per
-- group. The head adds people to a task, each with their part ("1. sınıf
-- grubu"); each ticks their own part done. The first person added to an
-- unassigned task also becomes its assignee (so it leaves "Atanmadı").

create table public.committee_task_parts (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.committee_tasks (id) on delete cascade,
  assignee_id uuid not null references public.profiles (id) on delete restrict,
  label       text not null default '',
  done        boolean not null default false,
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index committee_task_parts_task on public.committee_task_parts (task_id);
create unique index committee_task_parts_unique on public.committee_task_parts (task_id, assignee_id, label);

create function public.task_part_add(p_task_id uuid, p_assignee_id uuid, p_label text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.committee_tasks;
  new_id uuid;
begin
  select * into v_task from public.committee_tasks where id = p_task_id;
  if not public.has_access() or v_task.id is null or not private.committee_lead(v_task.committee_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_assignee_id is null or not private.is_committee_member(p_assignee_id, v_task.committee_id) then
    raise exception 'INVALID_ASSIGNEE';
  end if;
  insert into public.committee_task_parts (task_id, assignee_id, label)
  values (p_task_id, p_assignee_id, trim(coalesce(p_label, '')))
  on conflict (task_id, assignee_id, label) do nothing
  returning id into new_id;
  if new_id is null then
    raise exception 'DUPLICATE_PART';
  end if;
  if v_task.status = 'new' then
    update public.committee_tasks
    set assignee_id = p_assignee_id, status = 'assigned', assigned_at = now(), updated_at = now()
    where id = p_task_id;
  end if;
  return new_id;
end;
$$;

-- The person on the part, or the head, ticks it.
create function public.task_part_set_done(p_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_part public.committee_task_parts;
  v_committee uuid;
begin
  select * into v_part from public.committee_task_parts where id = p_id;
  select committee_id into v_committee from public.committee_tasks where id = v_part.task_id;
  if not public.has_access() or v_part.id is null
     or not (v_part.assignee_id = auth.uid() or private.committee_lead(v_committee)) then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.committee_task_parts
  set done = coalesce(p_done, false), done_at = case when coalesce(p_done, false) then now() end
  where id = p_id;
end;
$$;

create function public.task_part_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
begin
  select t.committee_id into v_committee
  from public.committee_task_parts p join public.committee_tasks t on t.id = p.task_id
  where p.id = p_id;
  if not public.has_access() or v_committee is null or not private.committee_lead(v_committee) then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.committee_task_parts where id = p_id;
end;
$$;

revoke execute on function
  public.task_part_add(uuid, uuid, text),
  public.task_part_set_done(uuid, boolean),
  public.task_part_delete(uuid)
from public, anon;

grant execute on function
  public.task_part_add(uuid, uuid, text),
  public.task_part_set_done(uuid, boolean),
  public.task_part_delete(uuid)
to authenticated;

alter table public.committee_task_parts enable row level security;

create policy committee_task_parts_select on public.committee_task_parts
  for select to authenticated using (public.has_access());

-- Organizasyon on the event window (zeynep): the venue, a poster link, the
-- sponsors and the sign-up form are edited there; the poster's status, its
-- sharing and the PR announcement only come from those committees' tasks.

alter table public.event_logistics
  add column poster_url text check (poster_url is null or poster_url ~* '^https?://\S+$');

create function public.event_set_poster(p_event_id uuid, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_url, '')), '');
begin
  if not public.has_access() or not private.org_worker() then
    raise exception 'NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.calendar_events where id = p_event_id and status = 'approved') then
    raise exception 'EVENT_NOT_FOUND';
  end if;
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  insert into public.event_logistics (event_id, poster_url, updated_by, updated_at)
  values (p_event_id, v_url, auth.uid(), now())
  on conflict (event_id) do update
  set poster_url = excluded.poster_url, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
end;
$$;

-- Replaces the 0020 version: Organizasyon members set the form link too.
create or replace function public.event_set_form(p_id uuid, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_url, '')), '');
begin
  if not public.has_access()
     or not (private.is_ambassador(auth.uid()) or private.is_assistant() or private.is_any_head()
             or private.org_worker()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.calendar_events set form_url = v_url where id = p_id;
  if not found then
    raise exception 'EVENT_NOT_FOUND';
  end if;
end;
$$;

revoke execute on function public.event_set_poster(uuid, text) from public, anon;
grant execute on function public.event_set_poster(uuid, text) to authenticated;
