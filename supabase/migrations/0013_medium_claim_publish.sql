-- 0013: Medium editors pick posts themselves; only the ambassador and the
-- Medium head publish.
--   * A new post waits unassigned ('waiting', "Boşta"). Any Medium committee
--     member can take it with medium_post_claim(): they become its editor and
--     it moves to "İncelemeye alındı" at once, no approval. A post already
--     taken cannot be taken by someone else; the Medium head and management
--     can still reassign it (medium_post_update).
--   * "Yayına alındı" and taking a post back from the Medium page: only the
--     ambassador and the Medium committee head (not the assistant, the vice
--     head or editors).

alter table public.medium_posts drop constraint medium_posts_status_check;
alter table public.medium_posts
  add constraint medium_posts_status_check
  check (status in ('waiting', 'in_review', 'ready', 'approved', 'revision', 'published'));
alter table public.medium_posts alter column status set default 'waiting';
update public.medium_posts set status = 'waiting' where status = 'in_review' and editor_id is null;

-- The ambassador and the head of the active Medium committee.
create function public.medium_publisher_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_access() and (
    exists (select 1 from public.profiles where id = auth.uid() and global_role = 'ambassador')
    or exists (
      select 1 from public.committee_members cm
      join public.committees c on c.id = cm.committee_id
      where cm.user_id = auth.uid() and c.slug = 'medium' and c.is_active and cm.role = 'head'
    )
  );
$$;

create function private.in_medium_committee(p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.committee_members cm
    join public.committees c on c.id = cm.committee_id
    where cm.user_id = p_user and c.slug = 'medium' and c.is_active
  );
$$;

create function public.medium_post_claim(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() or not private.in_medium_committee(auth.uid()) then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.medium_posts
  set editor_id = auth.uid(), status = 'in_review', updated_at = now()
  where id = p_id and editor_id is null and status = 'waiting';
  if not found then
    if not exists (select 1 from public.medium_posts where id = p_id) then
      raise exception 'POST_NOT_FOUND';
    end if;
    raise exception 'ALREADY_TAKEN';
  end if;
end;
$$;

-- Replaces the 0012 version: changing the editor of a taken post needs the
-- Medium head or management; changing a published post's status (taking it
-- back) needs a publisher; 'waiting' means no editor.
create or replace function public.medium_post_update(
  p_id uuid, p_status text, p_editor_id uuid, p_editor_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.medium_posts;
begin
  if not public.medium_editor_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_status not in ('waiting', 'in_review', 'ready', 'approved', 'revision') then
    raise exception 'INVALID_STATUS';
  end if;
  select * into v_post from public.medium_posts where id = p_id for update;
  if not found then
    raise exception 'POST_NOT_FOUND';
  end if;
  if v_post.status = 'published' and not public.medium_publisher_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_editor_id is distinct from v_post.editor_id and not public.medium_head_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_editor_id is not null and not private.in_medium_committee(p_editor_id) then
    raise exception 'INVALID_EDITOR';
  end if;
  if p_status = 'waiting' and p_editor_id is not null then
    raise exception 'INVALID_STATUS';
  end if;
  update public.medium_posts
  set status = p_status, editor_id = p_editor_id,
      editor_note = trim(coalesce(p_editor_note, '')),
      url = null, published_at = null,   -- a status change takes it off the Medium page
      updated_at = now()
  where id = p_id;
end;
$$;

-- Replaces the 0005 version: only publishers.
create or replace function public.medium_post_publish(p_id uuid, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.medium_publisher_access() then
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

revoke execute on function
  public.medium_publisher_access(),
  public.medium_post_claim(uuid)
from public, anon;
revoke execute on function private.in_medium_committee(uuid) from public, anon, authenticated;
grant execute on function
  public.medium_publisher_access(),
  public.medium_post_claim(uuid)
to authenticated;
