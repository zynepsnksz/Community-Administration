-- 0025: sanal hayvanlar ve puanlama (zeynep, 2026-12-19).
--
-- * Everyone with access adopts one pet (cat, dog, rabbit, fox, penguin),
--   names it, picks a colour, feeds it and throws it a ball. Care does not
--   give points; it only keeps the pet happy.
-- * Points come from work already recorded on the site (computed, never
--   typed in), plus thank-you points that leaders give by hand:
--     finished committee task        10, +5 if finished within 48 h of assignment
--     published Medium post          20 to its author (matched by name), 5 to its editor
--     YouTube guest you suggested    15 when the broadcast is done
--     event you suggested approved    5 (not when the approver suggested it)
--     thank-you points             1-20 from the ambassador / assistant (anyone)
--                                   or a committee head (own committee), with a reason
-- * Accessories: most unlock with total points. Seasonal (dönemlik) ones are
--   worn only in their months and only by the top 3 of this or last month.
--   src/lib/pets.ts mirrors the catalogue and the rules; tests check they agree.

-- Catalogue -------------------------------------------------------------------

create table public.pet_accessories (
  id            text primary key,
  name          text not null,
  slot          text not null check (slot in ('head', 'eyes', 'neck', 'back')),
  min_points    integer not null default 0 check (min_points >= 0),
  season_months integer[],          -- null: always; else months it can be worn (top 3 only)
  sort          integer not null default 0
);

insert into public.pet_accessories (id, name, slot, min_points, season_months, sort) values
  ('bow',        'Fiyonk',           'head',  25, null, 1),
  ('bandana',    'Bandana',          'neck',  50, null, 2),
  ('sunglasses', 'Güneş gözlüğü',    'eyes', 100, null, 3),
  ('beanie',     'Bere',             'head', 200, null, 4),
  ('cape',       'Pelerin',          'back', 350, null, 5),
  ('crown',      'Taç',              'head', 500, null, 6),
  ('newyear',    'Yılbaşı şapkası',  'head',   0, '{12,1}', 10),
  ('scarf',      'Kış atkısı',       'neck',   0, '{12,1,2}', 11),
  ('flowers',    'Çiçek tacı',       'head',   0, '{3,4,5}', 12),
  ('strawhat',   'Hasır şapka',      'head',   0, '{6,7,8}', 13),
  ('gradcap',    'Sonbahar kepi',    'head',   0, '{9,10,11}', 14);

-- Pets ------------------------------------------------------------------------

create table public.pets (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  species     text not null check (species in ('cat', 'dog', 'rabbit', 'fox', 'penguin')),
  name        text not null check (length(trim(name)) between 1 and 20),
  color       text not null check (color in ('orange', 'gray', 'black', 'white', 'brown', 'cream')),
  accessories text[] not null default '{}',
  fed_at      timestamptz,
  played_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Thank-you points ------------------------------------------------------------

create table public.point_awards (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  points       integer not null check (points between 1 and 20),
  reason       text not null check (length(trim(reason)) between 1 and 200),
  committee_id uuid references public.committees (id) on delete set null,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index point_awards_user on public.point_awards (user_id, created_at desc);

-- Points ----------------------------------------------------------------------

-- Every point anyone earned: who, how many, why, when.
create function private.point_events()
returns table (user_id uuid, points integer, source text, title text, earned_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select t.assignee_id,
         10 + case when t.assigned_at is not null
                    and t.completed_at <= t.assigned_at + interval '48 hours' then 5 else 0 end,
         'task', t.title, t.completed_at
  from public.committee_tasks t
  where t.status = 'done' and t.assignee_id is not null and t.completed_at is not null
  union all
  -- The author is a member whose name matches the post's author name (only one).
  select a.id, 20, 'medium', m.title, m.published_at
  from public.medium_posts m
  join public.profiles a
    on a.full_name <> '' and private.normalize_name(a.full_name) = private.normalize_name(m.author_name)
  where m.status = 'published' and m.published_at is not null
    and (select count(*) from public.profiles p
         where private.normalize_name(p.full_name) = private.normalize_name(m.author_name)) = 1
  union all
  select m.editor_id, 5, 'medium_editor', m.title, m.published_at
  from public.medium_posts m
  where m.status = 'published' and m.editor_id is not null and m.published_at is not null
  union all
  select y.suggested_by, 15, 'youtube', y.speaker_full_name, coalesce(y.completed_at, y.created_at)
  from public.yt_suggestions y
  where y.status = 'done'
  union all
  select e.suggested_by, 5, 'event', e.title, e.created_at
  from public.calendar_events e
  where e.status = 'approved' and e.suggested_by is not null
    and e.suggested_by is distinct from e.reviewed_by
  union all
  select w.user_id, w.points, 'award', w.reason, w.created_at
  from public.point_awards w;
$$;

-- Start of the month (Turkey time) that p_at falls in.
create function private.month_start(p_at timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (date_trunc('month', p_at at time zone 'Europe/Istanbul')) at time zone 'Europe/Istanbul';
$$;

-- Points per member: this month, last month, all time; with this month's
-- and last month's place (ties share a place; only members with points).
create function private.points_totals()
returns table (user_id uuid, month_points integer, last_month_points integer, total_points integer,
               month_place integer, last_month_place integer)
language sql
stable
security definer
set search_path = ''
as $$
  with sums as (
    select ev.user_id,
           coalesce(sum(ev.points) filter (where ev.earned_at >= private.month_start(now())), 0)::integer as m,
           coalesce(sum(ev.points) filter (where ev.earned_at >= private.month_start(private.month_start(now()) - interval '1 day')
                                            and ev.earned_at < private.month_start(now())), 0)::integer as lm,
           coalesce(sum(ev.points), 0)::integer as total
    from private.point_events() ev
    join public.profiles p on p.id = ev.user_id
    where p.is_active and p.approval_status = 'approved'
    group by ev.user_id
  )
  select s.user_id, s.m, s.lm, s.total,
         case when s.m > 0 then (dense_rank() over (order by s.m desc))::integer end,
         case when s.lm > 0 then (dense_rank() over (order by s.lm desc))::integer end
  from sums s;
$$;

-- The board everyone sees on "Hayvan Bahçesi".
create function public.points_board()
returns table (user_id uuid, full_name text, month_points integer, last_month_points integer,
               total_points integer, month_place integer, last_month_place integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  return query
    select t.user_id, coalesce(nullif(p.full_name, ''), p.email), t.month_points, t.last_month_points,
           t.total_points, t.month_place, t.last_month_place
    from private.points_totals() t
    join public.profiles p on p.id = t.user_id
    order by t.month_points desc, t.total_points desc;
end;
$$;

-- Where one member's points came from, newest first (everyone may look).
create function public.points_history(p_user_id uuid)
returns table (points integer, source text, title text, earned_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  return query
    select ev.points, ev.source, ev.title, ev.earned_at
    from private.point_events() ev
    where ev.user_id = p_user_id
    order by ev.earned_at desc
    limit 100;
end;
$$;

-- Wearing accessories -----------------------------------------------------------

-- May this member wear this accessory now?
create function private.can_wear(p_user_id uuid, p_accessory text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pet_accessories a
    left join private.points_totals() t on t.user_id = p_user_id
    where a.id = p_accessory
      and coalesce(t.total_points, 0) >= a.min_points
      and (a.season_months is null or (
            extract(month from now() at time zone 'Europe/Istanbul')::integer = any (a.season_months)
            and (coalesce(t.month_place, 99) <= 3 or coalesce(t.last_month_place, 99) <= 3)))
  );
$$;

create function public.pet_adopt(p_species text, p_name text, p_color text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_species not in ('cat', 'dog', 'rabbit', 'fox', 'penguin') then
    raise exception 'INVALID_SPECIES';
  end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 20 then
    raise exception 'INVALID_PET_NAME';
  end if;
  if p_color not in ('orange', 'gray', 'black', 'white', 'brown', 'cream') then
    raise exception 'INVALID_COLOR';
  end if;
  insert into public.pets (user_id, species, name, color, fed_at, played_at)
  values (auth.uid(), p_species, trim(p_name), p_color, now(), now())
  on conflict (user_id) do update
    set species = excluded.species, name = excluded.name, color = excluded.color, updated_at = now();
end;
$$;

-- Feeding and playing only touch the pet's own clock; no points.
create function public.pet_care(p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_kind = 'feed' then
    update public.pets set fed_at = now() where user_id = auth.uid();
  elsif p_kind = 'play' then
    update public.pets set played_at = now() where user_id = auth.uid();
  else
    raise exception 'INVALID_KIND';
  end if;
  if not found then
    raise exception 'PET_NOT_FOUND';
  end if;
end;
$$;

-- Replaces what the pet wears: one accessory per slot, each one earned.
create function public.pet_set_accessories(p_ids text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids text[] := coalesce(p_ids, '{}');
  v_id text;
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.pets where user_id = auth.uid()) then
    raise exception 'PET_NOT_FOUND';
  end if;
  if (select count(distinct a.slot) from public.pet_accessories a where a.id = any (v_ids))
     <> cardinality(v_ids) then
    raise exception 'ACCESSORY_SLOT_TAKEN';
  end if;
  foreach v_id in array v_ids loop
    if not private.can_wear(auth.uid(), v_id) then
      raise exception 'ACCESSORY_LOCKED';
    end if;
  end loop;
  update public.pets set accessories = v_ids, updated_at = now() where user_id = auth.uid();
end;
$$;

-- Thank-you points ----------------------------------------------------------------

-- The ambassador and the assistant give anyone points; a committee head gives
-- points to members of their own committee (p_committee_id). Not to oneself.
create function public.points_award(p_user_id uuid, p_points integer, p_reason text, p_committee_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender text;
  new_id uuid;
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_user_id is null or p_user_id = auth.uid() or not exists (
    select 1 from public.profiles where id = p_user_id and is_active and approval_status = 'approved'
  ) then
    raise exception 'INVALID_RECIPIENT';
  end if;
  if p_points is null or p_points not between 1 and 20 then
    raise exception 'INVALID_POINTS';
  end if;
  if length(trim(coalesce(p_reason, ''))) not between 1 and 200 then
    raise exception 'INVALID_REASON';
  end if;
  if not (private.is_ambassador(auth.uid()) or private.is_assistant()) then
    if p_committee_id is null
       or not coalesce(private.my_committee_role(p_committee_id) = 'head', false)
       or not private.is_committee_member(p_user_id, p_committee_id) then
      raise exception 'NOT_ALLOWED';
    end if;
  end if;

  insert into public.point_awards (user_id, points, reason, committee_id, created_by)
  values (p_user_id, p_points, trim(p_reason), p_committee_id, auth.uid())
  returning id into new_id;

  select coalesce(nullif(full_name, ''), email) into v_sender from public.profiles where id = auth.uid();
  perform private.notify(p_user_id, 'note', v_sender || ' sana ' || p_points || ' puan verdi',
                         trim(p_reason), '/pets');
  return new_id;
end;
$$;

-- Taking back thank-you points: whoever gave them, or the ambassador.
create function public.points_award_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.point_awards
  where id = p_id and (created_by = auth.uid() or private.is_ambassador(auth.uid()));
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

-- Grants and read policies ----------------------------------------------------

revoke execute on function
  private.point_events(),
  private.month_start(timestamptz),
  private.points_totals(),
  private.can_wear(uuid, text),
  public.points_board(),
  public.points_history(uuid),
  public.pet_adopt(text, text, text),
  public.pet_care(text),
  public.pet_set_accessories(text[]),
  public.points_award(uuid, integer, text, uuid),
  public.points_award_delete(uuid)
from public, anon;

grant execute on function
  public.points_board(),
  public.points_history(uuid),
  public.pet_adopt(text, text, text),
  public.pet_care(text),
  public.pet_set_accessories(text[]),
  public.points_award(uuid, integer, text, uuid),
  public.points_award_delete(uuid)
to authenticated;

grant select on public.pet_accessories, public.pets, public.point_awards to authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.pet_accessories, public.pets, public.point_awards from anon, authenticated;
revoke all on public.pet_accessories, public.pets, public.point_awards from anon;

alter table public.pet_accessories enable row level security;
alter table public.pets enable row level security;
alter table public.point_awards enable row level security;

create policy pet_accessories_select on public.pet_accessories
  for select to authenticated using (public.has_access());
create policy pets_select on public.pets
  for select to authenticated using (public.has_access());
create policy point_awards_select on public.point_awards
  for select to authenticated using (public.has_access());
