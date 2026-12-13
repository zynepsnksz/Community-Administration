-- 0019: committee tasks (PR and Teknik pages), and on the Teknik page
-- trainer/mentor suggestions and project ideas.
--
-- Tasks: the committee head (and the ambassador) assigns a task to a member
-- of the committee, and is the only one who edits or deletes it. The
-- assignee marks it "Başlatıldı" / "Tamamlandı" and adds a GitHub link
-- (Teknik). Committee members write comments / progress notes on it.
-- Like every committee page, everyone with access reads them.

-- The head of the active committee, or the ambassador.
create function private.committee_lead(p_committee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_ambassador(auth.uid())
         or coalesce(private.my_committee_role(p_committee_id) = 'head', false);
$$;

-- In the active committee (any role), or the ambassador.
create function private.committee_insider(p_committee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_ambassador(auth.uid()) or private.my_committee_role(p_committee_id) is not null;
$$;

create function private.is_committee_member(p_user_id uuid, p_committee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.committee_members
    where user_id = p_user_id and committee_id = p_committee_id
  );
$$;

-- Tasks ----------------------------------------------------------------------

create table public.committee_tasks (
  id           uuid primary key default gen_random_uuid(),
  committee_id uuid not null references public.committees (id) on delete restrict,
  title        text not null check (length(trim(title)) > 0),
  description  text not null default '',
  event_name   text not null default '',          -- hangi etkinlik için
  assignee_id  uuid not null references public.profiles (id) on delete restrict,
  status       text not null default 'assigned'
               constraint committee_tasks_status_check
               check (status in ('assigned', 'started', 'done')),
  due_date     date,
  github_url   text check (github_url is null or github_url ~* '^https?://\S+$'),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index committee_tasks_committee on public.committee_tasks (committee_id, status, due_date);

create table public.committee_task_comments (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.committee_tasks (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete restrict,
  body       text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

create index committee_task_comments_task on public.committee_task_comments (task_id, created_at);

create function public.task_add(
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
    (committee_id, title, description, event_name, assignee_id, due_date, created_by)
  values (p_committee_id, trim(p_title), trim(coalesce(p_description, '')),
          trim(coalesce(p_event_name, '')), p_assignee_id, p_due_date, auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- Only the head (and the ambassador) edits a task.
create function public.task_update(
  p_id uuid, p_title text, p_description text, p_event_name text,
  p_assignee_id uuid, p_due_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
begin
  select committee_id into v_committee from public.committee_tasks where id = p_id;
  if not public.has_access() or v_committee is null or not private.committee_lead(v_committee) then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  if p_assignee_id is null or not private.is_committee_member(p_assignee_id, v_committee) then
    raise exception 'INVALID_ASSIGNEE';
  end if;
  update public.committee_tasks
  set title = trim(p_title), description = trim(coalesce(p_description, '')),
      event_name = trim(coalesce(p_event_name, '')), assignee_id = p_assignee_id,
      due_date = p_due_date, updated_at = now()
  where id = p_id;
end;
$$;

create function public.task_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
begin
  select committee_id into v_committee from public.committee_tasks where id = p_id;
  if not public.has_access() or v_committee is null or not private.committee_lead(v_committee) then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.committee_tasks where id = p_id;
end;
$$;

-- The assignee (and the head / ambassador) moves the status.
create function public.task_set_status(p_id uuid, p_status text)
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
     or not (v_task.assignee_id = auth.uid() or private.committee_lead(v_task.committee_id)) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_status not in ('assigned', 'started', 'done') then
    raise exception 'INVALID_STATUS';
  end if;
  update public.committee_tasks set status = p_status, updated_at = now() where id = p_id;
end;
$$;

-- GitHub link (Teknik): the assignee or the head; empty clears it.
create function public.task_set_github(p_id uuid, p_url text)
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
     or not (v_task.assignee_id = auth.uid() or private.committee_lead(v_task.committee_id)) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.committee_tasks set github_url = v_url, updated_at = now() where id = p_id;
end;
$$;

-- Comments / progress notes: members of the task's committee.
create function public.task_comment_add(p_task_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
  new_id uuid;
begin
  select committee_id into v_committee from public.committee_tasks where id = p_task_id;
  if not public.has_access() or v_committee is null or not private.committee_insider(v_committee) then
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

-- The author or the head deletes a comment.
create function public.task_comment_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
  v_committee uuid;
begin
  select c.author_id, t.committee_id into v_author, v_committee
  from public.committee_task_comments c
  join public.committee_tasks t on t.id = c.task_id
  where c.id = p_id;
  if not public.has_access() or v_author is null
     or not (v_author = auth.uid() or private.committee_lead(v_committee)) then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.committee_task_comments where id = p_id;
end;
$$;

-- Teknik: trainer / mentor suggestions --------------------------------------

create table public.tech_mentor_suggestions (
  id           uuid primary key default gen_random_uuid(),
  full_name    text not null check (length(trim(full_name)) > 0),
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https?://\S+$'),
  event_detail text not null default '',   -- hangi etkinlik / konu
  suggested_by uuid not null references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now()
);

create function public.mentor_suggest(p_full_name text, p_linkedin_url text, p_event_detail text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_linkedin_url, '')), '');
  new_id uuid;
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_full_name, ''))) = 0 then
    raise exception 'INVALID_NAME';
  end if;
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  insert into public.tech_mentor_suggestions (full_name, linkedin_url, event_detail, suggested_by)
  values (trim(p_full_name), v_url, trim(coalesce(p_event_detail, '')), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.mentor_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.tech_mentor_suggestions
  where id = p_id
    and (suggested_by = auth.uid() or private.committee_lead(private.committee_id('technical')));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

-- Teknik: project ideas -----------------------------------------------------

create table public.tech_project_ideas (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(trim(title)) > 0),
  description  text not null default '',
  has_similar  boolean,                    -- null: henüz bakılmadı
  similar_url  text check (similar_url is null or similar_url ~* '^https?://\S+$'),
  similar_note text not null default '',
  suggested_by uuid not null references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create function public.project_idea_add(p_title text, p_description text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  insert into public.tech_project_ideas (title, description, suggested_by)
  values (trim(p_title), trim(coalesce(p_description, '')), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- "Benzer proje var mı": the suggester or anyone in the Teknik committee.
create function public.project_idea_set_similar(
  p_id uuid, p_has_similar boolean, p_similar_url text, p_similar_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_similar_url, '')), '');
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.tech_project_ideas
  set has_similar = p_has_similar,
      similar_url = case when p_has_similar then v_url end,
      similar_note = trim(coalesce(p_similar_note, '')),
      updated_at = now()
  where id = p_id
    and (suggested_by = auth.uid() or private.committee_insider(private.committee_id('technical')));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

create function public.project_idea_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.tech_project_ideas
  where id = p_id
    and (suggested_by = auth.uid() or private.committee_lead(private.committee_id('technical')));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

-- Grants and read policies ----------------------------------------------------

revoke execute on function
  private.committee_lead(uuid),
  private.committee_insider(uuid),
  private.is_committee_member(uuid, uuid),
  public.task_add(uuid, text, text, text, uuid, date),
  public.task_update(uuid, text, text, text, uuid, date),
  public.task_delete(uuid),
  public.task_set_status(uuid, text),
  public.task_set_github(uuid, text),
  public.task_comment_add(uuid, text),
  public.task_comment_delete(uuid),
  public.mentor_suggest(text, text, text),
  public.mentor_delete(uuid),
  public.project_idea_add(text, text),
  public.project_idea_set_similar(uuid, boolean, text, text),
  public.project_idea_delete(uuid)
from public, anon;

grant execute on function
  public.task_add(uuid, text, text, text, uuid, date),
  public.task_update(uuid, text, text, text, uuid, date),
  public.task_delete(uuid),
  public.task_set_status(uuid, text),
  public.task_set_github(uuid, text),
  public.task_comment_add(uuid, text),
  public.task_comment_delete(uuid),
  public.mentor_suggest(text, text, text),
  public.mentor_delete(uuid),
  public.project_idea_add(text, text),
  public.project_idea_set_similar(uuid, boolean, text, text),
  public.project_idea_delete(uuid)
to authenticated;

alter table public.committee_tasks enable row level security;
alter table public.committee_task_comments enable row level security;
alter table public.tech_mentor_suggestions enable row level security;
alter table public.tech_project_ideas enable row level security;

create policy committee_tasks_select on public.committee_tasks
  for select to authenticated using (public.has_access());
create policy committee_task_comments_select on public.committee_task_comments
  for select to authenticated using (public.has_access());
create policy tech_mentor_suggestions_select on public.tech_mentor_suggestions
  for select to authenticated using (public.has_access());
create policy tech_project_ideas_select on public.tech_project_ideas
  for select to authenticated using (public.has_access());
