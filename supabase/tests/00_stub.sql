-- The parts of a Supabase project that the migrations rely on, for a plain Postgres.
do $$ begin
  create role anon; create role authenticated; create role service_role bypassrls;
exception when duplicate_object then null; end $$;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
grant usage on schema auth, public to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid, bucket_id text, name text, owner uuid, owner_id text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
-- A Supabase project gives these by default, so a migration must take away what readers should not have.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
-- Sign-up runs as this role. It is not allowed to skip row level security.
do $$ begin create role supabase_auth_admin; exception when duplicate_object then null; end $$;
grant usage on schema auth, public to supabase_auth_admin;
grant select, insert, delete on auth.users to supabase_auth_admin;
