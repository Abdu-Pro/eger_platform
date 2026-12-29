-- Disposable PGlite only. Never install these stand-ins in Supabase.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users on delete cascade,not_after timestamptz,aal text default 'aal2',created_at timestamptz not null default now());
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select (auth.jwt()->>'sub')::uuid
$$;
grant usage on schema auth to anon,authenticated;
grant usage on schema public to anon,authenticated;
-- Simulate generous pre-existing API grants to exercise migration revokes.
alter default privileges in schema public grant all on tables to anon,authenticated;
insert into auth.users(id) select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid
  from generate_series(1,6) i;
