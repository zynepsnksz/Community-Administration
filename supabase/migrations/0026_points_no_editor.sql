-- 0026: Medium editörlüğü artık puan vermiyor (zeynep, 2026-12-19).
-- Editörlük zaten bir komite görevi olarak puan alıyor; ayrıca 5 puan
-- vermek çift sayım olurdu. Same as the 0025 version minus the editor rows.

create or replace function private.point_events()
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
