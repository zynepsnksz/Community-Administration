-- 0004: one YouTube page. A guest suggestion goes through the whole process
-- on one list, from HSD approval to the broadcast:
--
--   Önerildi → Onaya gitti → Onay geldi / Onay gelmedi
--   Onay geldi → İletişime geçildi → Kabul etmedi / Saat-tarih planlanıyor
--   → Saat-tarih belirlendi (date, time and a note) → Yayın talebi oluşturuldu
--   → Sorular hazırlandı → (ambassador approves) Konuşmacıya sorular gönderildi
--   → Yayın yapıldı (broadcast name and video link go to "Önceki Yayınlar")
--
-- Onay gelmedi, Kabul etmedi and Yayın yapıldı leave the list (the rows stay,
-- so the same guest cannot be suggested twice). yt_broadcasts (0003) is no
-- longer used.

-- Old statuses map onto the new ones.
alter table public.yt_suggestions drop constraint yt_suggestions_status_check;
update public.yt_suggestions set status = case status
  when 'in_contact' then 'contacted'
  when 'positive' then 'scheduling'
  when 'negative' then 'declined'
  else status end;
alter table public.yt_suggestions
  add constraint yt_suggestions_status_check
  check (status in ('suggested', 'hsd_sent', 'hsd_approved', 'hsd_rejected', 'contacted',
                    'declined', 'scheduling', 'scheduled', 'request_created',
                    'questions_ready', 'questions_sent', 'done')),
  add column scheduled_at  timestamptz,
  add column schedule_note text not null default '',
  add column completed_at  timestamptz,
  add column link_id       uuid unique references public.archive_links (id) on delete set null;

-- Approving the questions is the ambassador's: no rule rows.
insert into public.permission_actions (action, scope, description) values
  ('yt.questions.approve', 'committee', 'YouTube konuğuna gidecek soruları onaylamak');

delete from public.workflow_transitions where workflow = 'youtube';
insert into public.workflow_transitions (workflow, from_status, to_status, action) values
  ('youtube', 'suggested',       'hsd_sent',        'yt.status.hsd'),
  ('youtube', 'hsd_sent',        'hsd_approved',    'yt.status.hsd'),
  ('youtube', 'hsd_sent',        'hsd_rejected',    'yt.status.hsd'),
  ('youtube', 'hsd_approved',    'contacted',       'yt.status.contact'),
  ('youtube', 'contacted',       'declined',        'yt.status.contact'),
  ('youtube', 'contacted',       'scheduling',      'yt.status.contact'),
  ('youtube', 'scheduling',      'scheduled',       'yt.status.contact'),
  ('youtube', 'scheduled',       'request_created', 'yt.status.contact'),
  ('youtube', 'request_created', 'questions_ready', 'yt.status.contact'),
  ('youtube', 'questions_ready', 'questions_sent',  'yt.questions.approve'),
  ('youtube', 'questions_sent',  'done',            'yt.status.contact');

-- Plain status changes. 'scheduled' and 'done' need details and go through
-- yt_schedule() and yt_complete().
create or replace function public.yt_set_status(p_id uuid, p_status text)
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
                            else hsd_replied_at end
  where id = p_id;
end;
$$;

-- Sets (or corrects) the broadcast date, time and a note: from
-- "Saat-tarih planlanıyor" it moves to "Saat-tarih belirlendi".
create function public.yt_schedule(p_id uuid, p_scheduled_at timestamptz, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  perform private.require_permission('yt.status.contact', private.committee_id('youtube'));
  select status into v_status from public.yt_suggestions where id = p_id for update;
  if not found then
    raise exception 'SUGGESTION_NOT_FOUND';
  end if;
  if v_status not in ('scheduling', 'scheduled', 'request_created', 'questions_ready', 'questions_sent') then
    raise exception 'INVALID_TRANSITION';
  end if;
  if p_scheduled_at is null then
    raise exception 'INVALID_DATE';
  end if;
  update public.yt_suggestions
  set scheduled_at = p_scheduled_at, schedule_note = trim(coalesce(p_note, '')),
      status = case when v_status = 'scheduling' then 'scheduled' else v_status end
  where id = p_id;
end;
$$;

-- "Yayın yapıldı": the broadcast name and video link become a link in
-- "Önceki Yayınlar", dated by the broadcast date.
create function public.yt_complete(p_id uuid, p_title text, p_url text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_youtube uuid := private.committee_id('youtube');
  v_row public.yt_suggestions;
  new_id uuid;
begin
  perform private.require_permission('yt.status.contact', v_youtube);
  perform private.check_link(p_title, p_url);
  select * into v_row from public.yt_suggestions where id = p_id for update;
  if not found then
    raise exception 'SUGGESTION_NOT_FOUND';
  end if;
  if v_row.status <> 'questions_sent' then
    raise exception 'INVALID_TRANSITION';
  end if;

  insert into public.archive_links (kind, committee_id, title, url, description, published_at, created_by)
  values ('youtube', v_youtube, trim(p_title), trim(p_url), '',
          coalesce((v_row.scheduled_at at time zone 'Europe/Istanbul')::date,
                   (now() at time zone 'Europe/Istanbul')::date),
          auth.uid())
  returning id into new_id;

  update public.yt_suggestions
  set status = 'done', completed_at = now(), link_id = new_id
  where id = p_id;
  return new_id;
end;
$$;

revoke execute on function
  public.yt_schedule(uuid, timestamptz, text),
  public.yt_complete(uuid, text, text)
from public, anon;

grant execute on function
  public.yt_schedule(uuid, timestamptz, text),
  public.yt_complete(uuid, text, text)
to authenticated;
