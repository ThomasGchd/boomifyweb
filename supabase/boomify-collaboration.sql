-- Additive migration: existing project JSON, revisions and permissions are unchanged.
begin;
create table if not exists boomify_private.collab_presence (
 project_id uuid not null references boomify_private.projects(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 client_id uuid not null,
 last_seen timestamptz not null default now(),
 primary key(project_id,user_id,client_id)
);
alter table boomify_private.collab_presence enable row level security;
revoke all on boomify_private.collab_presence from public,anon,authenticated;
create or replace function public.boomify_collab_tick(p_id uuid,p_client uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare rev bigint; people jsonb;
begin
 select p.revision into rev from boomify_private.projects p where p.id=p_id and auth.uid() is not null
 and (p.owner_id=auth.uid() or exists(select 1 from boomify_private.members m where m.project_id=p.id and m.user_id=auth.uid() and m.role='editor'));
 if not found then raise exception 'Session inaccessible : droits de modification requis'; end if;
 if p_client is null then raise exception 'Session invalide'; end if;
 delete from boomify_private.collab_presence where project_id=p_id and last_seen<now()-interval '30 seconds';
 insert into boomify_private.collab_presence(project_id,user_id,client_id,last_seen) values(p_id,auth.uid(),p_client,now())
 on conflict(project_id,user_id,client_id) do update set last_seen=excluded.last_seen;
 select coalesce(jsonb_agg(jsonb_build_object('email',x.email,'connections',x.connections)), '[]'::jsonb) into people
 from (select u.email,count(*) connections from boomify_private.collab_presence c join auth.users u on u.id=c.user_id
 join boomify_private.projects p on p.id=c.project_id
 where c.project_id=p_id and c.last_seen>=now()-interval '15 seconds'
 and (p.owner_id=c.user_id or exists(select 1 from boomify_private.members m where m.project_id=p.id and m.user_id=c.user_id and m.role='editor'))
 group by u.email order by u.email) x;
 return jsonb_build_object('revision',rev,'people',people);
end; $$;
create or replace function public.boomify_collab_leave(p_id uuid,p_client uuid)
returns void language sql security definer set search_path = '' as $$
 delete from boomify_private.collab_presence where project_id=p_id and user_id=auth.uid() and client_id=p_client;
$$;
revoke execute on function public.boomify_collab_tick(uuid,uuid),public.boomify_collab_leave(uuid,uuid) from public,anon,authenticated;
grant execute on function public.boomify_collab_tick(uuid,uuid),public.boomify_collab_leave(uuid,uuid) to authenticated;
commit;
