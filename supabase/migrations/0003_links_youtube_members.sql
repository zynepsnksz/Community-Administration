-- 0003: link archives (YouTube yayınları, Medium yazıları, raporlar), YouTube
-- speaker suggestions and broadcast planning, member invites with a planned
-- committee, and editing one's own profile.
--
-- Every write goes through a security definer function that checks
-- permission_mode() first (same pattern as 0002). Tables get read policies only.

create function private.committee_id(p_slug text)
returns uuid
language sql
stable
set search_path = ''
as $$
  select id from public.committees where slug = p_slug;
$$;

-- Permissions ----------------------------------------------------------------

insert into public.permission_actions (action, scope, description) values
  ('link.add',              'committee', 'Arşive link eklemek (YouTube yayını, Medium yazısı, rapor)'),
  ('link.update',           'committee', 'Arşivdeki linki düzenlemek'),
  ('link.delete',           'committee', 'Arşivden link silmek'),
  ('yt.suggest',            'global',    'YouTube''a konuşmacı önermek'),
  ('yt.status.hsd',         'global',    'YouTube önerisinde HSD adımlarını işaretlemek'),
  ('yt.status.contact',     'committee', 'YouTube önerisinde iletişim adımlarını işaretlemek'),
  ('yt.notes',              'committee', 'YouTube önerisine not yazmak'),
  ('yt.suggestion.delete',  'committee', 'YouTube önerisini silmek'),
  ('yt.broadcast.schedule', 'committee', 'Yayın tarihini kesinleştirmek'),
  ('yt.broadcast.update',   'committee', 'Soruların konuşmacıya iletildiğini işaretlemek'),
  ('yt.broadcast.social',   'committee', 'Yayının sosyal medyada paylaşıldığını işaretlemek');

-- Committee actions count in the committee the record belongs to: YouTube
-- and Medium links in their committees, a report in the committee it is for,
-- yt.broadcast.social in Sosyal Medya, the other yt.* actions in YouTube.
-- Status changes, deletions and fixing a broadcast date are critical:
-- assistants and vice heads need approval.
insert into public.permission_rules (action, role, needs_approval) values
  ('link.add',              'ambassador_assistant', false),
  ('link.add',              'head',                 false),
  ('link.add',              'vice_head',            false),
  ('link.add',              'core',                 false),
  ('link.update',           'ambassador_assistant', false),
  ('link.update',           'head',                 false),
  ('link.update',           'vice_head',            false),
  ('link.update',           'core',                 false),
  ('link.delete',           'ambassador_assistant', true),
  ('link.delete',           'head',                 false),
  ('link.delete',           'vice_head',            true),
  ('yt.suggest',            'member',               false),
  ('yt.status.hsd',         'ambassador_assistant', true),
  ('yt.status.contact',     'ambassador_assistant', true),
  ('yt.status.contact',     'head',                 false),
  ('yt.status.contact',     'vice_head',            true),
  ('yt.status.contact',     'core',                 false),
  ('yt.notes',              'ambassador_assistant', false),
  ('yt.notes',              'head',                 false),
  ('yt.notes',              'vice_head',            false),
  ('yt.notes',              'core',                 false),
  ('yt.suggestion.delete',  'ambassador_assistant', true),
  ('yt.suggestion.delete',  'head',                 false),
  ('yt.suggestion.delete',  'vice_head',            true),
  ('yt.broadcast.schedule', 'ambassador_assistant', true),
  ('yt.broadcast.schedule', 'head',                 false),
  ('yt.broadcast.schedule', 'vice_head',            true),
  ('yt.broadcast.schedule', 'core',                 false),
  ('yt.broadcast.update',   'ambassador_assistant', false),
  ('yt.broadcast.update',   'head',                 false),
  ('yt.broadcast.update',   'vice_head',            false),
  ('yt.broadcast.update',   'core',                 false),
  ('yt.broadcast.social',   'ambassador_assistant', false),
  ('yt.broadcast.social',   'head',                 false),
  ('yt.broadcast.social',   'vice_head',            false),
  ('yt.broadcast.social',   'core',                 false);

-- Link archives --------------------------------------------------------------
-- One list per kind. The title is shown as a link to url (YouTube video,
-- Medium post, Drive folder of a report). Files stay in Drive (PLAN.md).

create table public.archive_links (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null
               constraint archive_links_kind_check
               check (kind in ('youtube', 'medium', 'report')),
  committee_id uuid not null references public.committees (id) on delete restrict,
  title        text not null check (length(trim(title)) > 0),
  url          text not null check (url ~* '^https?://\S+$'),
  description  text not null default '',
  published_at date,            -- yayın / paylaşım / etkinlik tarihi
  created_by   uuid references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now()
);

create index archive_links_kind_date on public.archive_links (kind, published_at desc);

create function private.check_link(p_title text, p_url text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if length(trim(coalesce(p_title, ''))) = 0 then
    raise exception 'INVALID_TITLE';
  end if;
  if coalesce(trim(p_url), '') !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
end;
$$;

-- p_committee_id is only used for reports; YouTube and Medium links always
-- belong to their committee.
create function public.link_add(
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
  v_committee := case p_kind
    when 'youtube' then private.committee_id('youtube')
    when 'medium' then private.committee_id('medium')
    when 'report' then p_committee_id
  end;
  if p_kind not in ('youtube', 'medium', 'report') then
    raise exception 'INVALID_KIND';
  end if;
  perform private.require_permission('link.add', v_committee);
  if v_committee is null
     or not exists (select 1 from public.committees where id = v_committee and is_active) then
    raise exception 'COMMITTEE_NOT_FOUND';
  end if;
  perform private.check_link(p_title, p_url);

  insert into public.archive_links (kind, committee_id, title, url, description, published_at, created_by)
  values (p_kind, v_committee, trim(p_title), trim(p_url), trim(coalesce(p_description, '')),
          p_published_at, auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.link_update(
  p_id uuid, p_title text, p_url text, p_description text, p_published_at date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
begin
  select committee_id into v_committee from public.archive_links where id = p_id;
  if not found then
    raise exception 'LINK_NOT_FOUND';
  end if;
  perform private.require_permission('link.update', v_committee);
  perform private.check_link(p_title, p_url);
  update public.archive_links
  set title = trim(p_title), url = trim(p_url),
      description = trim(coalesce(p_description, '')), published_at = p_published_at
  where id = p_id;
end;
$$;

create function public.link_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_committee uuid;
begin
  select committee_id into v_committee from public.archive_links where id = p_id;
  if not found then
    raise exception 'LINK_NOT_FOUND';
  end if;
  perform private.require_permission('link.delete', v_committee);
  delete from public.archive_links where id = p_id;
end;
$$;

-- Workflows ------------------------------------------------------------------
-- Allowed status changes and the permission each needs. The source of truth
-- is src/workflows/<workflow>.ts; tests/content.test.mjs checks this table
-- matches it. A new transition: edit that file and add a migration with the row.

create table public.workflow_transitions (
  workflow    text not null,
  from_status text not null,
  to_status   text not null,
  action      text not null references public.permission_actions (action),
  primary key (workflow, from_status, to_status)
);

insert into public.workflow_transitions (workflow, from_status, to_status, action) values
  ('youtube', 'suggested',    'hsd_sent',     'yt.status.hsd'),
  ('youtube', 'hsd_sent',     'hsd_approved', 'yt.status.hsd'),
  ('youtube', 'hsd_sent',     'hsd_rejected', 'yt.status.hsd'),
  ('youtube', 'hsd_approved', 'contacted',    'yt.status.contact'),
  ('youtube', 'contacted',    'in_contact',   'yt.status.contact'),
  ('youtube', 'contacted',    'positive',     'yt.status.contact'),
  ('youtube', 'contacted',    'negative',     'yt.status.contact'),
  ('youtube', 'in_contact',   'positive',     'yt.status.contact'),
  ('youtube', 'in_contact',   'negative',     'yt.status.contact');

-- YouTube speaker suggestions ------------------------------------------------

create table public.yt_suggestions (
  id                uuid primary key default gen_random_uuid(),
  speaker_full_name text not null check (length(trim(speaker_full_name)) > 0),
  linkedin_url      text not null default ''
                    check (linkedin_url = '' or linkedin_url ~* '^https?://\S+$'),
  can_moderate      boolean not null default false,
  suggested_by      uuid not null references public.profiles (id) on delete restrict,
  status            text not null default 'suggested'
                    constraint yt_suggestions_status_check
                    check (status in ('suggested', 'hsd_sent', 'hsd_approved', 'hsd_rejected',
                                      'contacted', 'in_contact', 'positive', 'negative')),
  hsd_sent_at       timestamptz,
  hsd_replied_at    timestamptz,
  notes             text not null default '',
  created_at        timestamptz not null default now()
);

-- Created when a suggestion becomes 'positive'.
create table public.yt_broadcasts (
  id             uuid primary key default gen_random_uuid(),
  suggestion_id  uuid not null unique references public.yt_suggestions (id) on delete restrict,
  scheduled_at   timestamptz,
  questions_sent boolean not null default false,
  social_posted  boolean not null default false,
  created_at     timestamptz not null default now()
);

-- "Ayşe  YILMAZ " and "ayşe yılmaz" are the same name; LinkedIn links are
-- compared without protocol, www, query and trailing slash.
create function private.normalize_name(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g'));
$$;

create function private.normalize_url(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(lower(trim(coalesce(p, ''))), '^https?://(www\.)?', ''),
    '[?#].*$|/+$', '', 'g');
$$;

create function public.yt_suggest(p_name text, p_linkedin_url text, p_can_moderate boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linkedin text := trim(coalesce(p_linkedin_url, ''));
  new_id uuid;
begin
  perform private.require_permission('yt.suggest');
  if length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'INVALID_NAME';
  end if;
  if v_linkedin <> '' and v_linkedin !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  if exists (
    select 1 from public.yt_suggestions s
    where private.normalize_name(s.speaker_full_name) = private.normalize_name(p_name)
       or (v_linkedin <> '' and s.linkedin_url <> ''
           and private.normalize_url(s.linkedin_url) = private.normalize_url(v_linkedin))
  ) then
    raise exception 'DUPLICATE_SUGGESTION';
  end if;

  insert into public.yt_suggestions (speaker_full_name, linkedin_url, can_moderate, suggested_by)
  values (regexp_replace(trim(p_name), '\s+', ' ', 'g'), v_linkedin, coalesce(p_can_moderate, false),
          auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.yt_set_status(p_id uuid, p_status text)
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

  update public.yt_suggestions
  set status = p_status,
      hsd_sent_at = case when p_status = 'hsd_sent' then now() else hsd_sent_at end,
      hsd_replied_at = case when p_status in ('hsd_approved', 'hsd_rejected') then now()
                            else hsd_replied_at end
  where id = p_id;

  -- Positive outcome: the speaker moves to broadcast planning.
  if p_status = 'positive' then
    insert into public.yt_broadcasts (suggestion_id) values (p_id) on conflict do nothing;
  end if;
end;
$$;

create function public.yt_set_notes(p_id uuid, p_notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('yt.notes', private.committee_id('youtube'));
  update public.yt_suggestions set notes = trim(coalesce(p_notes, '')) where id = p_id;
  if not found then
    raise exception 'SUGGESTION_NOT_FOUND';
  end if;
end;
$$;

-- The suggester may also withdraw their own suggestion while it is still
-- 'suggested'.
create function public.yt_delete_suggestion(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.yt_suggestions;
begin
  select * into v_row from public.yt_suggestions where id = p_id;
  if not found then
    raise exception 'SUGGESTION_NOT_FOUND';
  end if;
  if not (public.has_access() and v_row.suggested_by = auth.uid() and v_row.status = 'suggested') then
    perform private.require_permission('yt.suggestion.delete', private.committee_id('youtube'));
  end if;
  delete from public.yt_broadcasts where suggestion_id = p_id;
  delete from public.yt_suggestions where id = p_id;
end;
$$;

create function public.yt_broadcast_schedule(p_id uuid, p_scheduled_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('yt.broadcast.schedule', private.committee_id('youtube'));
  update public.yt_broadcasts set scheduled_at = p_scheduled_at where id = p_id;
  if not found then
    raise exception 'BROADCAST_NOT_FOUND';
  end if;
end;
$$;

-- p_field: 'questions_sent' (YouTube committee) or 'social_posted' (Sosyal Medya).
create function public.yt_broadcast_set(p_id uuid, p_field text, p_value boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_field = 'questions_sent' then
    perform private.require_permission('yt.broadcast.update', private.committee_id('youtube'));
    update public.yt_broadcasts set questions_sent = p_value where id = p_id;
  elsif p_field = 'social_posted' then
    perform private.require_permission('yt.broadcast.social', private.committee_id('social-media'));
    update public.yt_broadcasts set social_posted = p_value where id = p_id;
  else
    raise exception 'INVALID_FIELD';
  end if;
  if not found then
    raise exception 'BROADCAST_NOT_FOUND';
  end if;
end;
$$;

-- Member invites -------------------------------------------------------------
-- An invite can carry the person's name and the committee role they get when
-- they sign up, so adding a member is one step for the ambassador.

alter table public.allowed_emails
  add column full_name      text not null default '',
  add column committee_id   uuid references public.committees (id) on delete restrict,
  add column committee_role text
             constraint allowed_emails_committee_role_check
             check (committee_role in ('head', 'vice_head', 'core')),
  add constraint allowed_emails_committee_pair
      check ((committee_id is null) = (committee_role is null));

-- Adds (or updates) an invite. With a committee it also needs the right to
-- set committee roles there; if the person already has an account, the role
-- is applied right away.
create function public.admin_invite_member(
  p_email text, p_full_name text, p_committee_id uuid, p_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
  v_role text := case when p_committee_id is null then null else nullif(p_role, '') end;
  v_user uuid;
begin
  perform private.require_permission('invite.add');
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'INVALID_EMAIL';
  end if;

  if p_committee_id is not null then
    perform private.require_permission('user.set_committee_role', p_committee_id);
    if not exists (select 1 from public.committees where id = p_committee_id and is_active) then
      raise exception 'COMMITTEE_NOT_FOUND';
    end if;
    if v_role is null or v_role not in ('head', 'vice_head', 'core') then
      raise exception 'INVALID_ROLE';
    end if;
  end if;

  select id into v_user from public.profiles where email = v_email;

  if v_role = 'head' and exists (
    select 1 from public.committee_members
    where committee_id = p_committee_id and role = 'head' and user_id is distinct from v_user
  ) then
    raise exception 'COMMITTEE_HAS_HEAD';
  end if;

  insert into public.allowed_emails (email, invited_by, full_name, committee_id, committee_role)
  values (v_email, auth.uid(), trim(coalesce(p_full_name, '')), p_committee_id, v_role)
  on conflict (email) do update
    set full_name = excluded.full_name,
        committee_id = excluded.committee_id,
        committee_role = excluded.committee_role;

  if v_user is not null and p_committee_id is not null then
    insert into public.committee_members (user_id, committee_id, role)
    values (v_user, p_committee_id, v_role)
    on conflict (user_id, committee_id) do update set role = excluded.role;
  end if;
end;
$$;

-- Replaces the 0001 version: also uses the invite's name and planned
-- committee role. A role that can no longer be given (archived committee,
-- head already taken) is skipped instead of cancelling the sign-up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.allowed_emails;
begin
  select * into v_invite from public.allowed_emails where email = lower(new.email);
  if not found then
    raise exception 'EMAIL_NOT_INVITED';
  end if;

  -- Test users (src/lib/test-users.json) can only exist in the dev project.
  if lower(new.email) like '%@hsdhitit.test' and not private.is_dev_project() then
    raise exception 'TEST_USER_OUTSIDE_DEV';
  end if;

  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      v_invite.full_name,
      ''
    )
  );

  if v_invite.committee_id is not null then
    insert into public.committee_members (user_id, committee_id, role)
    select new.id, c.id, v_invite.committee_role
    from public.committees c
    where c.id = v_invite.committee_id and c.is_active
    on conflict do nothing;
  end if;
  return new;
end;
$$;

-- Own profile ----------------------------------------------------------------

create function public.profile_update_self(p_full_name text, p_linkedin_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linkedin text := nullif(trim(coalesce(p_linkedin_url, '')), '');
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_full_name, ''))) = 0 then
    raise exception 'INVALID_NAME';
  end if;
  if v_linkedin is not null and v_linkedin !~* '^https?://\S+$' then
    raise exception 'INVALID_URL';
  end if;
  update public.profiles
  set full_name = trim(p_full_name), linkedin_url = v_linkedin
  where id = auth.uid();
end;
$$;

-- Grants ---------------------------------------------------------------------

revoke execute on function
  public.link_add(text, uuid, text, text, text, date),
  public.link_update(uuid, text, text, text, date),
  public.link_delete(uuid),
  public.yt_suggest(text, text, boolean),
  public.yt_set_status(uuid, text),
  public.yt_set_notes(uuid, text),
  public.yt_delete_suggestion(uuid),
  public.yt_broadcast_schedule(uuid, timestamptz),
  public.yt_broadcast_set(uuid, text, boolean),
  public.admin_invite_member(text, text, uuid, text),
  public.profile_update_self(text, text)
from public, anon;

grant execute on function
  public.link_add(text, uuid, text, text, text, date),
  public.link_update(uuid, text, text, text, date),
  public.link_delete(uuid),
  public.yt_suggest(text, text, boolean),
  public.yt_set_status(uuid, text),
  public.yt_set_notes(uuid, text),
  public.yt_delete_suggestion(uuid),
  public.yt_broadcast_schedule(uuid, timestamptz),
  public.yt_broadcast_set(uuid, text, boolean),
  public.admin_invite_member(text, text, uuid, text),
  public.profile_update_self(text, text)
to authenticated;

-- Read policies: everyone with access sees everything (PLAN.md: all
-- committee pages are readable by all members).

alter table public.archive_links enable row level security;
alter table public.workflow_transitions enable row level security;
alter table public.yt_suggestions enable row level security;
alter table public.yt_broadcasts enable row level security;

create policy archive_links_select on public.archive_links
  for select to authenticated using (public.has_access());

create policy workflow_transitions_select on public.workflow_transitions
  for select to authenticated using (public.has_access());

create policy yt_suggestions_select on public.yt_suggestions
  for select to authenticated using (public.has_access());

create policy yt_broadcasts_select on public.yt_broadcasts
  for select to authenticated using (public.has_access());
