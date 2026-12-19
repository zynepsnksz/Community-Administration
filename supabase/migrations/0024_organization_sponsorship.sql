-- 0024: Organizasyon ve Sponsorluk committee (zeynep, 2026-12-19).
--
-- Two pages:
--   /organization "Etkinlikler": the committee's tasks and, for every approved
--     calendar event, a readiness list. The venue is the committee's own
--     entry (event_logistics); posters (Sosyal Medya task for the event, done,
--     shared on LinkedIn / Instagram) and the announcement (PR task for the
--     event) are read from those committees' tasks, never entered twice.
--   /sponsorship "Sponsorluk": sponsors moving through stages, and
--     sponsorship files (deck / offer links).
-- * Every approved event also gives Organizasyon an automatic "Etkinlik
--   hazırlığı" task (same mechanism as 0020).
-- Like every committee page, everyone with access reads it. The committee's
-- members, the assistant and the ambassador write; the head (or the
-- ambassador) deletes, as do authors their own entries.

-- Who works on Organizasyon: anyone in the committee, the ambassador (via
-- committee_insider) or the assistant.
create function private.org_worker()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_assistant() or private.committee_insider(private.committee_id('organization'));
$$;

-- Automatic task for approved events --------------------------------------------

create function private.calendar_event_org_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    perform private.auto_task('organization', 'event', new.id, 'Etkinlik hazırlığı: ' || new.title,
                              'Mekan, ikram, kayıt masası.', new.title, new.event_date);
  end if;
  return new;
end;
$$;

create trigger calendar_events_org_task
  after insert or update of status, event_date on public.calendar_events
  for each row execute function private.calendar_event_org_task();

-- Upcoming events approved before this migration get theirs too.
select private.auto_task('organization', 'event', id, 'Etkinlik hazırlığı: ' || title,
                         'Mekan, ikram, kayıt masası.', title, event_date)
from public.calendar_events
where status = 'approved' and event_date >= current_date;

-- Event logistics (venue) -------------------------------------------------------

create table public.event_logistics (
  event_id        uuid primary key references public.calendar_events (id) on delete cascade,
  venue           text not null default '',
  venue_confirmed boolean not null default false,
  notes           text not null default '',
  updated_by      uuid references public.profiles (id) on delete set null,
  updated_at      timestamptz not null default now()
);

create function public.event_logistics_set(
  p_event_id uuid, p_venue text, p_venue_confirmed boolean, p_notes text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() or not private.org_worker() then
    raise exception 'NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.calendar_events where id = p_event_id and status = 'approved') then
    raise exception 'EVENT_NOT_FOUND';
  end if;
  if coalesce(p_venue_confirmed, false) and length(trim(coalesce(p_venue, ''))) = 0 then
    raise exception 'VENUE_REQUIRED';
  end if;
  insert into public.event_logistics (event_id, venue, venue_confirmed, notes, updated_by, updated_at)
  values (p_event_id, trim(coalesce(p_venue, '')), coalesce(p_venue_confirmed, false),
          trim(coalesce(p_notes, '')), auth.uid(), now())
  on conflict (event_id) do update
  set venue = excluded.venue, venue_confirmed = excluded.venue_confirmed, notes = excluded.notes,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at;
end;
$$;

-- Sponsors -------------------------------------------------------------------

create table public.sponsors (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (length(trim(name)) > 0),
  contact_name        text not null default '',
  contact_info        text not null default '',          -- e-posta / telefon
  event_id            uuid references public.calendar_events (id) on delete set null,
  contribution        text not null default 'money'
                      constraint sponsors_contribution_check
                      check (contribution in ('money', 'product', 'venue', 'other')),
  contribution_detail text not null default '',          -- ne kadar / ne
  stage               text not null default 'candidate'
                      constraint sponsors_stage_check
                      check (stage in ('candidate', 'contacted', 'negotiating', 'agreed', 'declined')),
  notes               text not null default '',
  created_by          uuid not null references public.profiles (id) on delete restrict,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index sponsors_event on public.sponsors (event_id);

create function private.check_sponsor(p_name text, p_contribution text, p_stage text, p_event_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'INVALID_NAME';
  end if;
  if coalesce(p_contribution, '') not in ('money', 'product', 'venue', 'other') then
    raise exception 'INVALID_FIELD';
  end if;
  if coalesce(p_stage, '') not in ('candidate', 'contacted', 'negotiating', 'agreed', 'declined') then
    raise exception 'INVALID_STATUS';
  end if;
  if p_event_id is not null and not exists (select 1 from public.calendar_events where id = p_event_id) then
    raise exception 'EVENT_NOT_FOUND';
  end if;
end;
$$;

create function public.sponsor_add(
  p_name text, p_contact_name text, p_contact_info text, p_event_id uuid,
  p_contribution text, p_contribution_detail text, p_stage text, p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.has_access() or not private.org_worker() then
    raise exception 'NOT_ALLOWED';
  end if;
  perform private.check_sponsor(p_name, p_contribution, p_stage, p_event_id);
  insert into public.sponsors
    (name, contact_name, contact_info, event_id, contribution, contribution_detail, stage, notes, created_by)
  values (trim(p_name), trim(coalesce(p_contact_name, '')), trim(coalesce(p_contact_info, '')), p_event_id,
          p_contribution, trim(coalesce(p_contribution_detail, '')), p_stage, trim(coalesce(p_notes, '')),
          auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.sponsor_update(
  p_id uuid, p_name text, p_contact_name text, p_contact_info text, p_event_id uuid,
  p_contribution text, p_contribution_detail text, p_stage text, p_notes text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() or not private.org_worker() then
    raise exception 'NOT_ALLOWED';
  end if;
  perform private.check_sponsor(p_name, p_contribution, p_stage, p_event_id);
  update public.sponsors
  set name = trim(p_name), contact_name = trim(coalesce(p_contact_name, '')),
      contact_info = trim(coalesce(p_contact_info, '')), event_id = p_event_id,
      contribution = p_contribution, contribution_detail = trim(coalesce(p_contribution_detail, '')),
      stage = p_stage, notes = trim(coalesce(p_notes, '')), updated_at = now()
  where id = p_id;
  if not found then
    raise exception 'SPONSOR_NOT_FOUND';
  end if;
end;
$$;

-- Quick stage change on the card.
create function public.sponsor_set_stage(p_id uuid, p_stage text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() or not private.org_worker() then
    raise exception 'NOT_ALLOWED';
  end if;
  if coalesce(p_stage, '') not in ('candidate', 'contacted', 'negotiating', 'agreed', 'declined') then
    raise exception 'INVALID_STATUS';
  end if;
  update public.sponsors set stage = p_stage, updated_at = now() where id = p_id;
  if not found then
    raise exception 'SPONSOR_NOT_FOUND';
  end if;
end;
$$;

-- The adder, the committee head or the ambassador deletes.
create function public.sponsor_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.sponsors
  where id = p_id
    and (created_by = auth.uid() or private.committee_lead(private.committee_id('organization')));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

-- Sponsorship files (deck, offer letter links) ----------------------------------

create table public.sponsorship_files (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (length(trim(title)) > 0),
  url        text not null check (url ~* '^https?://\S+$'),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create function public.sponsorship_file_add(p_title text, p_url text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.has_access() or not private.org_worker() then
    raise exception 'NOT_ALLOWED';
  end if;
  perform private.check_link(p_title, p_url);
  insert into public.sponsorship_files (title, url, created_by)
  values (trim(p_title), trim(p_url), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.sponsorship_file_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.sponsorship_files
  where id = p_id
    and (created_by = auth.uid() or private.committee_lead(private.committee_id('organization')));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

-- Grants and read policies ----------------------------------------------------

revoke execute on function
  private.org_worker(),
  private.check_sponsor(text, text, text, uuid),
  public.event_logistics_set(uuid, text, boolean, text),
  public.sponsor_add(text, text, text, uuid, text, text, text, text),
  public.sponsor_update(uuid, text, text, text, uuid, text, text, text, text),
  public.sponsor_set_stage(uuid, text),
  public.sponsor_delete(uuid),
  public.sponsorship_file_add(text, text),
  public.sponsorship_file_delete(uuid)
from public, anon;

grant execute on function
  public.event_logistics_set(uuid, text, boolean, text),
  public.sponsor_add(text, text, text, uuid, text, text, text, text),
  public.sponsor_update(uuid, text, text, text, uuid, text, text, text, text),
  public.sponsor_set_stage(uuid, text),
  public.sponsor_delete(uuid),
  public.sponsorship_file_add(text, text),
  public.sponsorship_file_delete(uuid)
to authenticated;

alter table public.event_logistics enable row level security;
alter table public.sponsors enable row level security;
alter table public.sponsorship_files enable row level security;

create policy event_logistics_select on public.event_logistics
  for select to authenticated using (public.has_access());
create policy sponsors_select on public.sponsors
  for select to authenticated using (public.has_access());
create policy sponsorship_files_select on public.sponsorship_files
  for select to authenticated using (public.has_access());
