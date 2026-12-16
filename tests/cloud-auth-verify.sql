-- Run after schema installation on the isolated fixture database.
\set ON_ERROR_STOP on
set role anon;
do $$ begin
 if has_function_privilege(current_user,'public.boomify_list()','EXECUTE') then raise exception 'anonymous RPC exposed'; end if;
 if has_schema_privilege(current_user,'boomify_private','USAGE') then raise exception 'anonymous schema exposed'; end if;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select (public.boomify_save(null,null,'Fixture','{"version":1,"name":"Fixture","tracks":[]}'))->>'id' as project_id \gset
select set_config('boomify.test_id',:'project_id',false);
do $$ begin
 if (select count(*) from public.boomify_list())<>1 then raise exception 'owner list incorrect'; end if;
 if has_schema_privilege(current_user,'boomify_private','USAGE') then raise exception 'direct table access exposed'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; begin
 if (select count(*) from public.boomify_list())<>0 then raise exception 'private project leaked'; end if;
 begin perform public.boomify_open(id); raise exception 'unauthorized read succeeded' using errcode='XX000'; exception when raise_exception then null; end;
 begin perform public.boomify_save(id,1,'X','{"version":1,"tracks":[]}'); raise exception 'unauthorized write succeeded' using errcode='XX000'; exception when raise_exception then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.boomify_share(:'project_id','b@example.test','reader');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; begin
 if (select role from public.boomify_list())<>'reader' then raise exception 'reader role incorrect'; end if;
 if public.boomify_open(id)->'document'->>'version'<>'1' then raise exception 'reader cannot open'; end if;
 begin perform public.boomify_save(id,1,'X','{"version":1,"tracks":[]}'); raise exception 'reader write succeeded' using errcode='XX000'; exception when raise_exception then null; end;
 begin perform public.boomify_share(id,'a@example.test','editor'); raise exception 'reader share succeeded' using errcode='XX000'; exception when raise_exception then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.boomify_share(:'project_id','b@example.test','editor');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; begin
 if (public.boomify_save(id,1,'X','{"version":1,"tracks":[]}')->>'revision')::int<>2 then raise exception 'editor write failed'; end if;
 begin perform public.boomify_delete(id,2); raise exception 'editor delete succeeded' using errcode='XX000'; exception when raise_exception then null; end;
 begin perform public.boomify_rename(id,2,'X'); raise exception 'editor rename succeeded' using errcode='XX000'; exception when raise_exception then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; begin
 begin perform public.boomify_save(id,1,'X','{"version":1,"tracks":[]}'); raise exception 'stale overwrite succeeded' using errcode='XX000'; exception when raise_exception then null; end;
 if (select count(*) from public.boomify_members(id))<>1 then raise exception 'member list incorrect'; end if;
end $$;
select public.boomify_share(:'project_id','b@example.test','revoke');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; begin
 if (select count(*) from public.boomify_list())<>0 then raise exception 'revoked project leaked'; end if;
 begin perform public.boomify_open(id); raise exception 'revoked read succeeded' using errcode='XX000'; exception when raise_exception then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.boomify_rename(:'project_id',2,'Renamed');
select public.boomify_delete(:'project_id',3);
do $$ begin if (select count(*) from public.boomify_list())<>0 then raise exception 'delete failed'; end if; end $$;
reset role;
