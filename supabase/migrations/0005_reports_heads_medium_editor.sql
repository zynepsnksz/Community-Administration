-- 0005: reports are added only by committee heads (for their own committee),
-- and the Medium editorial process: any member submits a post; its review
-- statuses and notes are seen only by management and the Medium committee; a
-- published post's link shows on the Medium page ("Yazılarımız").

-- Reports: only the head of the report's committee may add it. Nobody else,
-- the ambassador included. YouTube and Medium links keep the permission table.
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
    ) then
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

-- Medium editorial ------------------------------------------------------------

-- Management (ambassador, assistant) and anyone in the active Medium committee.
create function public.medium_editor_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_access() and (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and global_role in ('ambassador', 'ambassador_assistant')
    )
    or exists (
      select 1 from public.committee_members cm
      join public.committees c on c.id = cm.committee_id
      where cm.user_id = auth.uid() and c.slug = 'medium' and c.is_active
    )
  );
$$;

-- Management and the Medium committee head: they pass revisions to editors.
create function public.medium_head_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_access() and (
    exists (
      select 1 from public.profiles
      where id = auth.uid() and global_role in ('ambassador', 'ambassador_assistant')
    )
    or exists (
      select 1 from public.committee_members cm
      join public.committees c on c.id = cm.committee_id
      where cm.user_id = auth.uid() and c.slug = 'medium' and c.is_active and cm.role = 'head'
    )
  );
$$;

create table public.medium_posts (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (length(trim(title)) > 0),
  author_name   text not null check (length(trim(author_name)) > 0),
  status        text not null default 'in_review'
                constraint medium_posts_status_check
                check (status in ('in_review', 'ready', 'approved', 'revision', 'published')),
  editor_id     uuid references public.profiles (id) on delete set null, -- inceleyen editör
  editor_note   text not null default '',
  revision_note text not null default '',   -- Medium başkanının editöre notu
  url           text check (url is null or url ~* '^https?://\S+$'),
  published_at  timestamptz,
  created_by    uuid references public.profiles (id) on delete restrict,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint medium_posts_published_url check (status <> 'published' or url is not null)
);

create index medium_posts_published on public.medium_posts (published_at desc) where status = 'published';

-- Any member may submit a post; it then goes through the editorial process.
create function public.medium_post_add(p_title text, p_author_name text)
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
  if length(trim(coalesce(p_author_name, ''))) = 0 then
    raise exception 'INVALID_NAME';
  end if;
  insert into public.medium_posts (title, author_name, created_by)
  values (trim(p_title), trim(p_author_name), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- Status, reviewing editor and editor note in one save. 'published' needs a
-- link and goes through medium_post_publish.
create function public.medium_post_update(
  p_id uuid, p_status text, p_editor_id uuid, p_editor_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.medium_editor_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_status not in ('in_review', 'ready', 'approved', 'revision') then
    raise exception 'INVALID_STATUS';
  end if;
  if p_editor_id is not null and not exists (select 1 from public.profiles where id = p_editor_id) then
    raise exception 'USER_NOT_FOUND';
  end if;
  update public.medium_posts
  set status = p_status, editor_id = p_editor_id,
      editor_note = trim(coalesce(p_editor_note, '')),
      url = null, published_at = null,   -- a status change takes it off the Medium page
      updated_at = now()
  where id = p_id;
  if not found then
    raise exception 'POST_NOT_FOUND';
  end if;
end;
$$;

create function public.medium_post_revision_note(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.medium_head_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.medium_posts
  set revision_note = trim(coalesce(p_note, '')), updated_at = now()
  where id = p_id;
  if not found then
    raise exception 'POST_NOT_FOUND';
  end if;
end;
$$;

create function public.medium_post_publish(p_id uuid, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.medium_editor_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if coalesce(trim(p_url), '') !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.medium_posts
  set status = 'published', url = trim(p_url),
      published_at = coalesce(published_at, now()), updated_at = now()
  where id = p_id;
  if not found then
    raise exception 'POST_NOT_FOUND';
  end if;
end;
$$;

create function public.medium_post_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.medium_head_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.medium_posts where id = p_id;
  if not found then
    raise exception 'POST_NOT_FOUND';
  end if;
end;
$$;

-- What every member sees on the Medium page: published posts only.
create function public.medium_published()
returns table (id uuid, title text, author_name text, url text, published_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select id, title, author_name, url, published_at
  from public.medium_posts
  where status = 'published' and public.has_access()
  order by published_at desc;
$$;

revoke execute on function
  public.medium_editor_access(),
  public.medium_head_access(),
  public.medium_post_add(text, text),
  public.medium_post_update(uuid, text, uuid, text),
  public.medium_post_revision_note(uuid, text),
  public.medium_post_publish(uuid, text),
  public.medium_post_delete(uuid),
  public.medium_published()
from public, anon;

grant execute on function
  public.medium_editor_access(),
  public.medium_head_access(),
  public.medium_post_add(text, text),
  public.medium_post_update(uuid, text, uuid, text),
  public.medium_post_revision_note(uuid, text),
  public.medium_post_publish(uuid, text),
  public.medium_post_delete(uuid),
  public.medium_published()
to authenticated;

-- The editor page (all posts, notes) is only for management and the Medium
-- committee; everyone else reads published posts through medium_published().
alter table public.medium_posts enable row level security;

create policy medium_posts_select on public.medium_posts
  for select to authenticated using (public.medium_editor_access());
