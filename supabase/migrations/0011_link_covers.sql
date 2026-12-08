-- 0011: cover photos for YouTube broadcasts.
-- A broadcast card shows the video's YouTube thumbnail; whoever may edit
-- YouTube links can upload a cover photo instead. Covers are the one kind of
-- file upload on the site: small images in the public Storage bucket
-- "covers" (jpg/png/webp, at most 2 MB), at covers/youtube/<link id>.<ext>.

alter table public.archive_links
  add column cover_url text
             constraint archive_links_cover_url_check
             check (cover_url is null or cover_url ~* '^https://\S+/storage/v1/object/public/covers/\S+$');

-- Sets (or with null removes) a link's cover. The file itself is uploaded to
-- Storage first; the bucket's policies use the same permission.
create function public.link_set_cover(p_id uuid, p_cover_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
  v_url text := nullif(trim(coalesce(p_cover_url, '')), '');
begin
  select committee_id into v_committee from public.archive_links where id = p_id;
  if not found then
    raise exception 'LINK_NOT_FOUND';
  end if;
  perform private.require_permission('link.update', v_committee);
  if v_url is not null and v_url !~* '^https://\S+/storage/v1/object/public/covers/\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.archive_links set cover_url = v_url where id = p_id;
end;
$$;

-- Used by the Storage policies below: only YouTube covers, only for those who
-- may edit YouTube links directly.
create function public.cover_upload_allowed(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p_name like 'youtube/%'
      and public.permission_mode('link.update', private.committee_id('youtube')) = 'direct',
    false);
$$;

revoke execute on function
  public.link_set_cover(uuid, text),
  public.cover_upload_allowed(text)
from public, anon;
grant execute on function
  public.link_set_cover(uuid, text),
  public.cover_upload_allowed(text)
to authenticated;

-- Storage (only on Supabase; the local test database has no storage schema).
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('covers', 'covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update
    set public = true,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  -- The bucket is public: the images load by URL without a policy. These
  -- policies cover the API (upload, replace, delete, and the read an upsert needs).
  execute $p$
    create policy covers_select on storage.objects for select to authenticated
    using (bucket_id = 'covers' and public.has_access())
  $p$;
  execute $p$
    create policy covers_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'covers' and public.cover_upload_allowed(name))
  $p$;
  execute $p$
    create policy covers_update on storage.objects for update to authenticated
    using (bucket_id = 'covers' and public.cover_upload_allowed(name))
    with check (bucket_id = 'covers' and public.cover_upload_allowed(name))
  $p$;
  execute $p$
    create policy covers_delete on storage.objects for delete to authenticated
    using (bucket_id = 'covers' and public.cover_upload_allowed(name))
  $p$;
end;
$$;
