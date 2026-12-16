-- Boomify Cloud v1. Run in Supabase SQL Editor as project administrator.
-- Data stays in a non-exposed schema. Only the authenticated RPC API is granted.
begin;
create schema if not exists boomify_private;
revoke all on schema boomify_private from public, anon, authenticated;
create table if not exists boomify_private.projects (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(name) between 1 and 120),
 document jsonb not null check (jsonb_typeof(document) = 'object' and document->>'version' = '1' and jsonb_typeof(document->'tracks') = 'array'),
 revision bigint not null default 1,
 updated_at timestamptz not null default now()
);
create table if not exists boomify_private.members (
 project_id uuid not null references boomify_private.projects(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('reader','editor')),
 primary key(project_id,user_id)
);
alter table boomify_private.projects enable row level security;
alter table boomify_private.members enable row level security;
revoke all on all tables in schema boomify_private from public, anon, authenticated;
create or replace function public.boomify_list()
returns table(id uuid,name text,revision bigint,updated_at timestamptz,role text)
language sql stable security definer set search_path = '' as $$
 select p.id,p.name,p.revision,p.updated_at,case when p.owner_id=auth.uid() then 'owner' else m.role end
 from boomify_private.projects p left join boomify_private.members m on m.project_id=p.id and m.user_id=auth.uid()
 where auth.uid() is not null and (p.owner_id=auth.uid() or m.user_id=auth.uid()) order by p.updated_at desc;
$$;
create or replace function public.boomify_open(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
 select jsonb_build_object('id',p.id,'name',p.name,'revision',p.revision,'document',p.document)
 into result from boomify_private.projects p
 where p.id=p_id and auth.uid() is not null and (p.owner_id=auth.uid() or exists(select 1 from boomify_private.members m where m.project_id=p.id and m.user_id=auth.uid()));
 if result is null then raise exception 'Projet inaccessible'; end if;
 return result;
end; $$;
create or replace function public.boomify_save(p_id uuid,p_revision bigint,p_name text,p_document jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p boomify_private.projects%rowtype;
begin
 if auth.uid() is null then raise exception 'Connexion requise'; end if;
 if p_document is null or jsonb_typeof(p_document) is distinct from 'object' or p_document->>'version' is distinct from '1' or jsonb_typeof(p_document->'tracks') is distinct from 'array' then raise exception 'JSON Boomify V1 requis'; end if;
 if jsonb_array_length(p_document->'tracks')>70 or octet_length(p_document::text)>10485760 then raise exception 'Projet trop volumineux (10 Mio maximum)'; end if;
 if p_id is null then
  insert into boomify_private.projects(owner_id,name,document) values(auth.uid(),trim(p_name),p_document) returning * into p;
 else
  update boomify_private.projects x set document=p_document, revision=x.revision+1,updated_at=now()
  where x.id=p_id and x.revision=p_revision and (x.owner_id=auth.uid() or exists(select 1 from boomify_private.members m where m.project_id=x.id and m.user_id=auth.uid() and m.role='editor'))
  returning * into p;
  if not found then raise exception 'Écrasement refusé : version modifiée ou droits insuffisants'; end if;
 end if;
 return jsonb_build_object('id',p.id,'name',p.name,'revision',p.revision);
end; $$;
create or replace function public.boomify_rename(p_id uuid,p_revision bigint,p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
 update boomify_private.projects set name=trim(p_name),revision=revision+1,updated_at=now() where id=p_id and owner_id=auth.uid() and revision=p_revision;
 if not found then raise exception 'Renommage refusé : version modifiée ou droits insuffisants'; end if;
end; $$;
create or replace function public.boomify_delete(p_id uuid,p_revision bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
 delete from boomify_private.projects where id=p_id and owner_id=auth.uid() and revision=p_revision;
 if not found then raise exception 'Suppression refusée : version modifiée ou droits insuffisants'; end if;
end; $$;
create or replace function public.boomify_share(p_id uuid,p_email text,p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare recipient uuid;
begin
 if not exists(select 1 from boomify_private.projects where id=p_id and owner_id=auth.uid()) then raise exception 'Réservé au propriétaire'; end if;
 if p_role is null or p_role not in ('reader','editor','revoke') then raise exception 'Droit invalide'; end if;
 select id into recipient from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null limit 1;
 if recipient is null or recipient=auth.uid() then raise exception 'Compte confirmé introuvable ou invalide'; end if;
 if p_role='revoke' then delete from boomify_private.members where project_id=p_id and user_id=recipient;
 else insert into boomify_private.members(project_id,user_id,role) values(p_id,recipient,p_role) on conflict(project_id,user_id) do update set role=excluded.role;
 end if;
end; $$;
create or replace function public.boomify_members(p_id uuid)
returns table(email text,role text) language plpgsql stable security definer set search_path = '' as $$
begin
 if not exists(select 1 from boomify_private.projects where id=p_id and owner_id=auth.uid()) then raise exception 'Réservé au propriétaire'; end if;
 return query select u.email::text,m.role from boomify_private.members m join auth.users u on u.id=m.user_id where m.project_id=p_id;
end; $$;
revoke execute on function public.boomify_list(),public.boomify_open(uuid),public.boomify_save(uuid,bigint,text,jsonb),public.boomify_rename(uuid,bigint,text),public.boomify_delete(uuid,bigint),public.boomify_share(uuid,text,text),public.boomify_members(uuid) from public,anon,authenticated;
grant execute on function public.boomify_list(),public.boomify_open(uuid),public.boomify_save(uuid,bigint,text,jsonb),public.boomify_rename(uuid,bigint,text),public.boomify_delete(uuid,bigint),public.boomify_share(uuid,text,text),public.boomify_members(uuid) to authenticated;
commit;
