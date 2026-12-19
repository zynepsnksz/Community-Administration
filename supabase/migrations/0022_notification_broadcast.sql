-- 0022: notes to many members at once on "Bildirimler" (zeynep, 2026-12-19).
--
-- The ambassador and the assistant send a note to every member, or to the
-- members of one committee; a committee head sends one to their own
-- committee. Each recipient gets it as a personal notice on their own
-- Bildirimler page (only they see it), like a one-to-one note.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('medium_published', 'event_approved', 'event_rejected', 'yt_closed', 'note', 'announcement'));

-- p_audience: 'everyone' (ambassador, assistant) or 'committee' with
-- p_committee_id (ambassador, assistant, that committee's head).
-- Returns how many people got the note; the sender gets none.
create function public.notification_broadcast(p_audience text, p_committee_id uuid, p_body text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender text;
  v_committee text;
  v_count integer;
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if length(trim(coalesce(p_body, ''))) = 0 then
    raise exception 'INVALID_BODY';
  end if;

  if p_audience = 'everyone' then
    if not (private.is_ambassador(auth.uid()) or private.is_assistant()) then
      raise exception 'INVALID_AUDIENCE';
    end if;
  elsif p_audience = 'committee' then
    select name into v_committee from public.committees where id = p_committee_id and is_active;
    if not found then
      raise exception 'COMMITTEE_NOT_FOUND';
    end if;
    if not (private.is_ambassador(auth.uid()) or private.is_assistant()
            or coalesce(private.my_committee_role(p_committee_id) = 'head', false)) then
      raise exception 'INVALID_AUDIENCE';
    end if;
  else
    raise exception 'INVALID_AUDIENCE';
  end if;

  select coalesce(nullif(full_name, ''), email) into v_sender from public.profiles where id = auth.uid();

  insert into public.notifications (user_id, kind, title, body, created_by)
  select p.id, 'announcement',
         case when p_audience = 'everyone' then v_sender || ' tüm üyelere not gönderdi'
              else v_sender || ' ' || v_committee || ' komitesine not gönderdi' end,
         trim(p_body), auth.uid()
  from public.profiles p
  where p.is_active and p.approval_status = 'approved' and p.id <> auth.uid()
    and (p_audience = 'everyone' or private.is_committee_member(p.id, p_committee_id));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.notification_broadcast(text, uuid, text) from public, anon;
grant execute on function public.notification_broadcast(text, uuid, text) to authenticated;
