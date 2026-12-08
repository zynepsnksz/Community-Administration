-- 0007: read access for the API roles.
-- Newer Supabase projects no longer give anon/authenticated access to tables
-- created by migrations, so every query from the site failed with
-- "permission denied" (the profile could not be read and every user was sent
-- back with "no access"). The site only reads tables directly; writes go
-- through security definer functions. RLS (enabled on every table) still
-- decides which rows each user sees.

grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;

-- Tables added by later migrations get the same read access.
alter default privileges for role postgres in schema public
  grant select on tables to authenticated;
