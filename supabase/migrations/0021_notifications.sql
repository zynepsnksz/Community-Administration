-- 0021: personal notifications ("Bildirimler") and the Medium article link
-- (zeynep, 2026-12-13).
--
-- * Adding a Medium post also takes the article's link (draft_url: Google
--   Docs, Medium draft...), shown to the editors.
-- * A YouTube guest marked "Onay gelmedi" / "Kabul etmedi" carries a reason.
-- * Each user gets personal notices, seen only by them:
--     - their Medium post was published,
--     - the event they suggested was approved or rejected,
--     - the guest they suggested got "Onay gelmedi" / "Kabul etmedi" (with
--       the reason),
--     - someone left them a personal note.

-- Medium article link ---------------------------------------------------------

alter table public.medium_posts
  add column draft_url text check (draft_url is null or draft_url ~* '^https?://\S+$');

drop function public.medium_post_add(text, text);

create function public.medium_post_add(p_title text, p_author_name text, p_url text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(p_url, '')), '');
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
  if v_url is not null and v_url !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  insert into public.medium_posts (title, author_name, draft_url, created_by)
  values (trim(p_title), trim(p_author_name), v_url, auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

revoke execute on function public.medium_post_add(text, text, text) from public, anon;
grant execute on function public.medium_post_add(text, text, text) to authenticated;

-- YouTube: reason for "Onay gelmedi" / "Kabul etmedi" -----------------------------

alter table public.yt_suggestions add column reject_reason text not null default '';

drop function public.yt_set_status(uuid, text);

-- Same as the 0004 version, plus the reason stored with a closing status.
create function public.yt_set_status(p_id uuid, p_status text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from text;
  v_action text;
begin
  select status into v_from from public.yt_suggestions where id = p_id for update;
  if not found then
    raise exception 'SUGGESTION_NOT_FOUND';
  end if;
  select action into v_action from public.workflow_transitions
  where workflow = 'youtube' and from_status = v_from and to_status = p_status;
  if not found then
    raise exception 'INVALID_TRANSITION';
  end if;
  perform private.require_permission(v_action, private.committee_id('youtube'));
  if p_status in ('scheduled', 'done') then
    raise exception 'DETAILS_REQUIRED';
  end if;

  update public.yt_suggestions
  set status = p_status,
      hsd_sent_at = case when p_status = 'hsd_sent' then now() else hsd_sent_at end,
      hsd_replied_at = case when p_status in ('hsd_approved', 'hsd_rejected') then now()
                            else hsd_replied_at end,
      reject_reason = case when p_status in ('hsd_rejected', 'declined')
                           then trim(coalesce(p_reason, '')) else reject_reason end
  where id = p_id;
end;
$$;

revoke execute on function public.yt_set_status(uuid, text, text) from public, anon;
grant execute on function public.yt_set_status(uuid, text, text) to authenticated;

-- Notifications ---------------------------------------------------------------

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null
             constraint notifications_kind_check
             check (kind in ('medium_published', 'event_approved', 'event_rejected', 'yt_closed', 'note')),
  title      text not null check (length(trim(title)) > 0),
  body       text not null default '',
  link       text check (link is null or link ~ '^/([a-z]|$)'),   -- a page of the site
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index notifications_user on public.notifications (user_id, created_at desc);

create function private.notify(
  p_user uuid, p_kind text, p_title text, p_body text, p_link text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, link, created_by)
  select p_user, p_kind, p_title, coalesce(p_body, ''), p_link, auth.uid()
  where p_user is not null and p_user is distinct from auth.uid();
$$;

create function private.medium_post_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    perform private.notify(new.created_by, 'medium_published', 'Yazın yayınlandı: ' || new.title,
                           coalesce(new.url, ''), '/medium');
  end if;
  return new;
end;
$$;

create trigger medium_posts_notify
  after update of status on public.medium_posts
  for each row execute function private.medium_post_notify();

create function private.calendar_event_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'suggested' and new.status = 'approved' then
    perform private.notify(new.suggested_by, 'event_approved', 'Önerdiğin etkinlik onaylandı: ' || new.title,
                           to_char(new.event_date, 'DD.MM.YYYY'), '/');
  elsif old.status = 'suggested' and new.status = 'rejected' then
    perform private.notify(new.suggested_by, 'event_rejected', 'Önerdiğin etkinlik onaylanmadı: ' || new.title,
                           to_char(new.event_date, 'DD.MM.YYYY'), '/');
  end if;
  return new;
end;
$$;

create trigger calendar_events_notify
  after update of status on public.calendar_events
  for each row execute function private.calendar_event_notify();

create function private.yt_suggestion_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('hsd_rejected', 'declined') and old.status is distinct from new.status then
    perform private.notify(
      new.suggested_by, 'yt_closed',
      case new.status
        when 'hsd_rejected' then 'Önerdiğin konuk için HSD onayı gelmedi: '
        else 'Önerdiğin konuk daveti kabul etmedi: '
      end || new.speaker_full_name,
      case when new.reject_reason <> '' then 'Neden: ' || new.reject_reason else '' end,
      '/youtube');
  end if;
  return new;
end;
$$;

create trigger yt_suggestions_notify
  after update of status on public.yt_suggestions
  for each row execute function private.yt_suggestion_notify();

-- A personal note to someone: anyone with access, to an approved active user.
create function public.notification_send(p_user_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  new_id uuid;
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_body, ''))) = 0 then
    raise exception 'INVALID_BODY';
  end if;
  if p_user_id is null or p_user_id = auth.uid() or not exists (
    select 1 from public.profiles where id = p_user_id and is_active and approval_status = 'approved'
  ) then
    raise exception 'USER_NOT_FOUND';
  end if;
  select coalesce(nullif(full_name, ''), email) into v_name from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, title, body, created_by)
  values (p_user_id, 'note', v_name || ' sana not bıraktı', trim(p_body), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

-- Marks one notice (or, with null, all of them) as read; only one's own.
create function public.notifications_mark_read(p_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.notifications
  set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_id is null or id = p_id);
end;
$$;

revoke execute on function
  private.notify(uuid, text, text, text, text),
  public.notification_send(uuid, text),
  public.notifications_mark_read(uuid)
from public, anon;

grant execute on function
  public.notification_send(uuid, text),
  public.notifications_mark_read(uuid)
to authenticated;

alter table public.notifications enable row level security;

-- Only the recipient sees a notice.
create policy notifications_select on public.notifications
  for select to authenticated using (user_id = auth.uid() and public.has_access());
