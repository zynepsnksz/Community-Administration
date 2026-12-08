-- 0016: cover images for published Medium posts.
-- A published post shows as a card like the YouTube broadcasts. The cover is
-- either a photo uploaded to the "covers" bucket (covers/medium/<post id>.<ext>)
-- or the article's own Medium image (miro.medium.com), fetched by the site.
-- Only those who may edit posts (Medium head, ambassador, assistant) set it.

alter table public.medium_posts
  add column cover_url text
             constraint medium_posts_cover_url_check
             check (cover_url is null or cover_url ~* (
               '^(https://\S+/storage/v1/object/public/covers/medium/\S+'
               || '|https://miro\.medium\.com/\S+'
               || '|https://cdn-images-[0-9]+\.medium\.com/\S+)$'));

create function public.medium_post_set_cover(p_id uuid, p_cover_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_cover_url, '')), '');
begin
  if not public.medium_head_access() then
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

-- The published list now carries the cover too (new return type: drop first).
drop function public.medium_published();
create function public.medium_published()
returns table (id uuid, title text, author_name text, url text, published_at timestamptz, cover_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select id, title, author_name, url, published_at, cover_url
  from public.medium_posts
  where status = 'published' and public.has_access()
  order by published_at desc;
$$;

-- Storage uploads: YouTube covers as before, Medium covers for Medium leads.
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
    or (p_name like 'medium/%' and public.medium_head_access()),
    false);
$$;

revoke execute on function
  public.medium_post_set_cover(uuid, text),
  public.medium_published(),
  public.cover_upload_allowed(text)
from public, anon;
grant execute on function
  public.medium_post_set_cover(uuid, text),
  public.medium_published(),
  public.cover_upload_allowed(text)
to authenticated;
