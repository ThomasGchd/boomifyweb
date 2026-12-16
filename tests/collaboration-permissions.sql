\set ON_ERROR_STOP on
set role anon;
do $$ begin
 if has_function_privilege(current_user,'public.boomify_collab_tick(uuid,uuid)','EXECUTE') then raise exception 'anonymous presence exposed'; end if;
 if has_function_privilege(current_user,'public.boomify_collab_leave(uuid,uuid)','EXECUTE') then raise exception 'anonymous leave exposed'; end if;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select (public.boomify_save(null,null,'Collab fixture','{"version":1,"name":"Fixture","tracks":[]}'))->>'id' as project_id \gset
select set_config('boomify.test_id',:'project_id',false);
select set_config('boomify.client_a','00000000-0000-0000-0000-000000000011',false);
select set_config('boomify.client_b','00000000-0000-0000-0000-000000000012',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; a uuid:=current_setting('boomify.client_a')::uuid; result jsonb; begin
 result:=public.boomify_collab_tick(id,a);
 if jsonb_array_length(result->'people')<>1 or (result->>'revision')::int<>1 then raise exception 'owner presence incorrect'; end if;
 if has_schema_privilege(current_user,'boomify_private','USAGE') then raise exception 'private schema exposed'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; b uuid:=current_setting('boomify.client_b')::uuid; begin
 begin perform public.boomify_collab_tick(id,b);raise exception 'unauthorized join' using errcode='XX000';exception when raise_exception then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.boomify_share(:'project_id','b@example.test','reader');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; b uuid:=current_setting('boomify.client_b')::uuid; begin
 begin perform public.boomify_collab_tick(id,b);raise exception 'reader join' using errcode='XX000';exception when raise_exception then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.boomify_share(:'project_id','b@example.test','editor');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; a uuid:=current_setting('boomify.client_a')::uuid;b uuid:=current_setting('boomify.client_b')::uuid; result jsonb;begin
 result:=public.boomify_collab_tick(id,b);
 if jsonb_array_length(result->'people')<>2 then raise exception 'two users not present'; end if;
 perform public.boomify_collab_leave(id,a);
 if jsonb_array_length(public.boomify_collab_tick(id,b)->'people')<>2 then raise exception 'editor removed other presence'; end if;
 if (public.boomify_save(id,1,'X','{"version":1,"tracks":[]}')->>'revision')::int<>2 then raise exception 'editor save failed';end if;
 if (public.boomify_collab_tick(id,b)->>'revision')::int<>2 then raise exception 'presence revision incorrect'; end if;
 perform public.boomify_collab_leave(id,b);
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid; a uuid:=current_setting('boomify.client_a')::uuid;begin
 if jsonb_array_length(public.boomify_collab_tick(id,a)->'people')<>1 then raise exception 'leave failed';end if;
end $$;
select public.boomify_share(:'project_id','b@example.test','revoke');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ declare id uuid:=current_setting('boomify.test_id')::uuid;b uuid:=current_setting('boomify.client_b')::uuid; begin
 begin perform public.boomify_collab_tick(id,b);raise exception 'revoked join' using errcode='XX000';exception when raise_exception then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.boomify_delete(:'project_id',2);
reset role;
