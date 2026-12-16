-- Isolated PostgreSQL CI database. Never run this fixture on the real Supabase project.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
insert into auth.users values
 ('00000000-0000-0000-0000-000000000001','a@example.test',now()),
 ('00000000-0000-0000-0000-000000000002','b@example.test',now());
