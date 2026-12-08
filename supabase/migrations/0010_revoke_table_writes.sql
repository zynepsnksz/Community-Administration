-- 0010: the API roles keep only what the site uses (güvenlik denetimi, SECURITY.md).
-- New Supabase projects still give anon and authenticated DELETE, TRUNCATE,
-- REFERENCES and TRIGGER on new tables. RLS stops DELETE (there are no delete
-- policies), but TRUNCATE ignores RLS. The site never writes tables directly:
-- every write goes through a security definer function. So: authenticated
-- reads (0007), anon gets nothing.

revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;

-- Tables added by later migrations as well.
alter default privileges for role postgres in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
