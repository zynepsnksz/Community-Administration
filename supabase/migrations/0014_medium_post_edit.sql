-- 0014: fixing a post's title, link and author (e.g. published posts added
-- from Medium, where every post shows the club account as author).
-- The Medium head and management. The author is a name; "En çok yazanlar"
-- groups by name, so picking a member's name from the list counts them.

create function public.medium_post_edit(p_id uuid, p_title text, p_url text, p_author_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_url, '')), '');
begin
  if not public.medium_head_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  if length(trim(coalesce(p_author_name, ''))) = 0 then
    raise exception 'INVALID_NAME';
  end if;
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.medium_posts
  set title = trim(p_title),
      author_name = regexp_replace(trim(p_author_name), '\s+', ' ', 'g'),
      url = case when status = 'published' then coalesce(v_url, url) else v_url end,
      updated_at = now()
  where id = p_id;
  if not found then
    raise exception 'POST_NOT_FOUND';
  end if;
end;
$$;

revoke execute on function public.medium_post_edit(uuid, text, text, text) from public, anon;
grant execute on function public.medium_post_edit(uuid, text, text, text) to authenticated;
