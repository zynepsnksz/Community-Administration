-- 0020: Sosyal Medya committee (zeynep, 2026-12-13).
--
-- * Tasks can arrive unassigned ("Atanmadı"): the committee head assigns them.
--   They come from other committee heads ("Tasarım iste") and automatically:
--     - an event is approved on the calendar → Sosyal Medya (post) and PR
--       (duyuru) each get a task,
--     - a Medium post is published → Sosyal Medya gets "paylaş" task,
--     - a YouTube broadcast gets its date → Sosyal Medya gets the
--       countdown story task, due on the broadcast day.
-- * Tasks remember when they were assigned and finished (Top 3 points) and
--   whether the post went out on LinkedIn / Instagram.
-- * Calendar events get a form link (sign-up forms).
-- * Ready-made templates (Canva links) for the Sosyal Medya committee.

-- Tasks ----------------------------------------------------------------------

alter table public.committee_tasks
  alter column assignee_id drop not null,
  drop constraint committee_tasks_status_check,
  add constraint committee_tasks_status_check
    check (status in ('new', 'assigned', 'started', 'done')),
  add column assigned_at  timestamptz,
  add column completed_at timestamptz,
  add column source       text not null default 'manual'
             constraint committee_tasks_source_check
             check (source in ('manual', 'design_request', 'event', 'medium', 'youtube')),
  add column source_id    uuid,
  add column requested_by_committee uuid references public.committees (id) on delete set null,
  add column shared_linkedin  boolean not null default false,
  add column shared_instagram boolean not null default false;

update public.committee_tasks set assigned_at = created_at;
update public.committee_tasks set completed_at = updated_at where status = 'done';

alter table public.committee_tasks
  add constraint committee_tasks_assignee_status check ((status = 'new') = (assignee_id is null));

-- One automatic task per source item and committee.
create unique index committee_tasks_source_unique
  on public.committee_tasks (committee_id, source, source_id) where source_id is not null;

-- Replaces the 0019 version: records when it was assigned.
create or replace function public.task_add(
  p_committee_id uuid, p_title text, p_description text, p_event_name text,
  p_assignee_id uuid, p_due_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.has_access() or not private.committee_lead(p_committee_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.committees where id = p_committee_id and is_active) then
    raise exception 'COMMITTEE_NOT_FOUND';
  end if;
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  if p_assignee_id is null or not private.is_committee_member(p_assignee_id, p_committee_id) then
    raise exception 'INVALID_ASSIGNEE';
  end if;
  insert into public.committee_tasks
    (committee_id, title, description, event_name, assignee_id, due_date, created_by, assigned_at)
  values (p_committee_id, trim(p_title), trim(coalesce(p_description, '')),
          trim(coalesce(p_event_name, '')), p_assignee_id, p_due_date, auth.uid(), now())
  returning id into new_id;
  return new_id;
end;
$$;

-- Replaces the 0019 version: assigning an unassigned task makes it "Atandı";
-- a new assignee restarts the assignment time.
create or replace function public.task_update(
  p_id uuid, p_title text, p_description text, p_event_name text,
  p_assignee_id uuid, p_due_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.committee_tasks;
begin
  select * into v_task from public.committee_tasks where id = p_id;
  if not public.has_access() or v_task.id is null or not private.committee_lead(v_task.committee_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  if p_assignee_id is null or not private.is_committee_member(p_assignee_id, v_task.committee_id) then
    raise exception 'INVALID_ASSIGNEE';
  end if;
  update public.committee_tasks
  set title = trim(p_title), description = trim(coalesce(p_description, '')),
      event_name = trim(coalesce(p_event_name, '')), assignee_id = p_assignee_id,
      due_date = p_due_date,
      status = case when status = 'new' then 'assigned' else status end,
      assigned_at = case when assignee_id is distinct from p_assignee_id then now() else assigned_at end,
      updated_at = now()
  where id = p_id;
end;
$$;

-- Head's quick "Ata" on an unassigned (or any) task.
create function public.task_assign(p_id uuid, p_assignee_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.committee_tasks;
begin
  select * into v_task from public.committee_tasks where id = p_id;
  if not public.has_access() or v_task.id is null or not private.committee_lead(v_task.committee_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_assignee_id is null or not private.is_committee_member(p_assignee_id, v_task.committee_id) then
    raise exception 'INVALID_ASSIGNEE';
  end if;
  update public.committee_tasks
  set assignee_id = p_assignee_id,
      status = case when status = 'new' then 'assigned' else status end,
      assigned_at = case when assignee_id is distinct from p_assignee_id then now() else assigned_at end,
      updated_at = now()
  where id = p_id;
end;
$$;

-- Replaces the 0019 version: unassigned tasks are moved by assigning them;
-- finishing records the time (Top 3 points).
create or replace function public.task_set_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.committee_tasks;
begin
  select * into v_task from public.committee_tasks where id = p_id;
  if not public.has_access() or v_task.id is null
     or not (coalesce(v_task.assignee_id = auth.uid(), false) or private.committee_lead(v_task.committee_id)) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_status not in ('assigned', 'started', 'done') or v_task.assignee_id is null then
    raise exception 'INVALID_STATUS';
  end if;
  update public.committee_tasks
  set status = p_status,
      completed_at = case when p_status = 'done' then coalesce(completed_at, now()) end,
      updated_at = now()
  where id = p_id;
end;
$$;

-- Replaces the 0019 version: an unassigned task has no assignee to compare.
create or replace function public.task_set_github(p_id uuid, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.committee_tasks;
  v_url text := nullif(trim(coalesce(p_url, '')), '');
begin
  select * into v_task from public.committee_tasks where id = p_id;
  if not public.has_access() or v_task.id is null
     or not (coalesce(v_task.assignee_id = auth.uid(), false) or private.committee_lead(v_task.committee_id)) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.committee_tasks set github_url = v_url, updated_at = now() where id = p_id;
end;
$$;

-- "LinkedIn'de / Instagram'da paylaşıldı": anyone in the task's committee.
create function public.task_set_shared(p_id uuid, p_channel text, p_shared boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
begin
  select committee_id into v_committee from public.committee_tasks where id = p_id;
  if not public.has_access() or v_committee is null or not private.committee_insider(v_committee) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_channel = 'linkedin' then
    update public.committee_tasks set shared_linkedin = coalesce(p_shared, false), updated_at = now() where id = p_id;
  elsif p_channel = 'instagram' then
    update public.committee_tasks set shared_instagram = coalesce(p_shared, false), updated_at = now() where id = p_id;
  else
    raise exception 'INVALID_FIELD';
  end if;
end;
$$;

-- Replaces the 0019 version: whoever asked for a design (task creator) may
-- comment on it too.
create or replace function public.task_comment_add(p_task_id uuid, p_body text)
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
  if not public.has_access() or v_task.id is null
     or not (private.committee_insider(v_task.committee_id) or v_task.created_by = auth.uid()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_body, ''))) = 0 then
    raise exception 'INVALID_BODY';
  end if;
  insert into public.committee_task_comments (task_id, author_id, body)
  values (p_task_id, auth.uid(), trim(p_body))
  returning id into new_id;
  return new_id;
end;
$$;

-- "Tasarım iste": a committee head (for their committee), the assistant or
-- the ambassador asks Sosyal Medya for a design. It arrives unassigned.
create function public.design_request(
  p_committee_id uuid, p_title text, p_description text, p_event_name text, p_due_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_social uuid := private.committee_id('social-media');
  new_id uuid;
begin
  if not public.has_access()
     or not (private.is_ambassador(auth.uid()) or private.is_assistant()
             or coalesce(private.my_committee_role(p_committee_id) = 'head', false)) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_social is null or not exists (select 1 from public.committees where id = v_social and is_active) then
    raise exception 'COMMITTEE_NOT_FOUND';
  end if;
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  insert into public.committee_tasks
    (committee_id, title, description, event_name, status, due_date, created_by,
     source, requested_by_committee)
  values (v_social, trim(p_title), trim(coalesce(p_description, '')), trim(coalesce(p_event_name, '')),
          'new', p_due_date, auth.uid(), 'design_request', p_committee_id)
  returning id into new_id;
  return new_id;
end;
$$;

-- Automatic tasks -------------------------------------------------------------

create function private.auto_task(
  p_slug text, p_source text, p_source_id uuid, p_title text, p_description text,
  p_event_name text, p_due_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid := private.committee_id(p_slug);
begin
  if v_committee is null or not exists (select 1 from public.committees where id = v_committee and is_active) then
    return;
  end if;
  insert into public.committee_tasks
    (committee_id, title, description, event_name, status, due_date, source, source_id)
  values (v_committee, p_title, coalesce(p_description, ''), coalesce(p_event_name, ''), 'new',
          p_due_date, p_source, p_source_id)
  on conflict (committee_id, source, source_id) where source_id is not null
  do update set due_date = excluded.due_date, updated_at = now()
  where public.committee_tasks.status <> 'done';
end;
$$;

create function private.calendar_event_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    perform private.auto_task('social-media', 'event', new.id, 'Etkinlik postu: ' || new.title,
                              new.description, new.title, new.event_date);
    perform private.auto_task('pr', 'event', new.id, 'Etkinlik duyurusu: ' || new.title,
                              new.description, new.title, new.event_date);
  end if;
  return new;
end;
$$;

create trigger calendar_events_tasks
  after insert or update of status, event_date on public.calendar_events
  for each row execute function private.calendar_event_tasks();

create function private.medium_post_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    perform private.auto_task('social-media', 'medium', new.id, 'Medium yazısını paylaş: ' || new.title,
                              coalesce(new.url, ''), '', null);
  end if;
  return new;
end;
$$;

create trigger medium_posts_tasks
  after insert or update of status on public.medium_posts
  for each row execute function private.medium_post_tasks();

create function private.yt_countdown_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.scheduled_at is not null and new.status <> 'done' then
    perform private.auto_task('social-media', 'youtube', new.id,
                              'YouTube geri sayım story''si: ' || new.speaker_full_name,
                              'Yayın günü geri sayım story''si.', 'Code Cast: ' || new.speaker_full_name,
                              (new.scheduled_at at time zone 'Europe/Istanbul')::date);
  end if;
  return new;
end;
$$;

create trigger yt_suggestions_tasks
  after insert or update of scheduled_at on public.yt_suggestions
  for each row execute function private.yt_countdown_tasks();

-- Event form links ------------------------------------------------------------

alter table public.calendar_events
  add column form_url text check (form_url is null or form_url ~* '^https?://\S+$');

-- The ambassador, the assistant and committee heads set an event's form link.
create function public.event_set_form(p_id uuid, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_url, '')), '');
begin
  if not public.has_access()
     or not (private.is_ambassador(auth.uid()) or private.is_assistant() or private.is_any_head()) then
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

-- Templates -------------------------------------------------------------------

create table public.social_templates (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (length(trim(title)) > 0),   -- neyin şablonu
  url        text not null check (url ~* '^https?://\S+$'),     -- Canva linki
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

-- Sosyal Medya committee members, the assistant and the ambassador add templates.
create function public.template_add(p_title text, p_url text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.has_access()
     or not (private.is_assistant() or private.committee_insider(private.committee_id('social-media'))) then
    raise exception 'NOT_ALLOWED';
  end if;
  perform private.check_link(p_title, p_url);
  insert into public.social_templates (title, url, created_by)
  values (trim(p_title), trim(p_url), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.template_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.social_templates
  where id = p_id
    and (created_by = auth.uid() or private.committee_lead(private.committee_id('social-media')));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

-- Grants and read policies ----------------------------------------------------

revoke execute on function
  private.auto_task(text, text, uuid, text, text, text, date),
  public.task_add(uuid, text, text, text, uuid, date),
  public.task_update(uuid, text, text, text, uuid, date),
  public.task_assign(uuid, uuid),
  public.task_set_status(uuid, text),
  public.task_set_shared(uuid, text, boolean),
  public.task_comment_add(uuid, text),
  public.design_request(uuid, text, text, text, date),
  public.event_set_form(uuid, text),
  public.template_add(text, text),
  public.template_delete(uuid)
from public, anon;

grant execute on function
  public.task_add(uuid, text, text, text, uuid, date),
  public.task_update(uuid, text, text, text, uuid, date),
  public.task_assign(uuid, uuid),
  public.task_set_status(uuid, text),
  public.task_set_shared(uuid, text, boolean),
  public.task_comment_add(uuid, text),
  public.design_request(uuid, text, text, text, date),
  public.event_set_form(uuid, text),
  public.template_add(text, text),
  public.template_delete(uuid)
to authenticated;

alter table public.social_templates enable row level security;

create policy social_templates_select on public.social_templates
  for select to authenticated using (public.has_access());
