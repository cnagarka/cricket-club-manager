-- Disposable CI PostgreSQL only; emulate the Supabase auth identity claim.
create role anon nologin;
create role authenticated nologin;
-- Supabase grants new public functions to these roles; emulate it so a missing revoke fails tests.
alter default privileges in schema public grant execute on functions to anon,authenticated;
create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
