-- 0008: security hardening (güvenlik denetimi, 2026-12-08; SECURITY.md).
--
-- 1. Invite links carry a secret token. "Confirm email" is off, so until now
--    anyone who knew an invited address could open the account first,
--    be approved at once and get the planned committee role (even "head").
--    This migration adds the token; handle_new_user in 0009 approves an
--    invited address at once only with it (/signup?email=…&token=…).
-- 2. The sign-in email cannot be changed through the Auth API. With "Confirm
--    email" off, supabase.auth.updateUser({ email }) applied at once, so a
--    member could take an invited person's address. Access is decided by
--    profiles.email; the two must stay the same.
-- 3. profiles.linkedin_url gets the same http(s) check as the other links.

-- 3. profiles.linkedin_url is rendered as a link on /members: only http(s),
--    in the table too (profile_update_self already checks it).
-- (Idempotent: an earlier draft of this file was briefly named 0007_security_hardening.sql.)
alter table public.profiles drop constraint if exists profiles_linkedin_url_check;
alter table public.profiles
  add constraint profiles_linkedin_url_check
  check (linkedin_url is null or linkedin_url ~* '^https?://\S+$');

-- 1. Invite tokens -------------------------------------------------------------

-- Existing invites get a token too (the default runs once per row): links
-- sent before this migration stop working; copy the new link from the
-- admin page.
alter table public.allowed_emails
  add column if not exists invite_token text not null
    default encode(extensions.gen_random_bytes(16), 'hex');

-- The token check itself is in handle_new_user (0009_open_signup_approval.sql):
-- an invited address is approved at once only with its token.

-- A new token for a pending invite, e.g. when a link went to the wrong person.
create or replace function public.admin_rotate_invite_token(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('invite.add');
  update public.allowed_emails
  set invite_token = encode(extensions.gen_random_bytes(16), 'hex')
  where email = lower(trim(p_email));
  if not found then
    raise exception 'INVITE_NOT_FOUND';
  end if;
end;
$$;

revoke execute on function public.admin_rotate_invite_token(text) from public, anon;
grant execute on function public.admin_rotate_invite_token(text) to authenticated;

-- 2. No email changes ----------------------------------------------------------

-- To really change someone's address: uninvite the old one, invite the new
-- one, and let them sign up again (or change both tables by SQL as postgres
-- after dropping this trigger for the moment).
create or replace function public.block_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(coalesce(new.email, '')) is distinct from lower(coalesce(old.email, '')) then
    raise exception 'EMAIL_CHANGE_NOT_ALLOWED';
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_change on auth.users;
create trigger on_auth_user_email_change
  before update of email on auth.users
  for each row execute function public.block_email_change();

-- Trigger functions cannot be called through the API ("trigger functions can
-- only be called as triggers"), so they need no revoke.
