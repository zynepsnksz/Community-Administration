-- 0012: the reviewing editor of a Medium post must be in the Medium
-- committee (the page only offers them; now the database checks it too).

create or replace function public.medium_post_update(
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
  if p_editor_id is not null and not exists (
    select 1 from public.committee_members cm
    join public.committees c on c.id = cm.committee_id
    where cm.user_id = p_editor_id and c.slug = 'medium'
  ) then
    raise exception 'INVALID_EDITOR';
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
