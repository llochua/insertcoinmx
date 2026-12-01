-- CI only: exercise real functions under disposable fixture identity and clock.
begin;
create or replace function private_sync.navidad_active() returns boolean language sql stable set search_path='' as $$select true$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$
declare a jsonb; b jsonb; request uuid:='00000000-0000-0000-0000-000000000100';
begin
 a:=public.icmx_navidad_state();assert (a->>'revision')::int=0;
 a:=public.icmx_navidad_action(request,0,'open');assert a->>'status'='issued';assert jsonb_array_length(a->'cards')=3;assert (a->'state'->>'revision')::int=1;
 b:=public.icmx_navidad_action(request,0,'open');assert b->>'status'='duplicate';assert a->'cards'=b->'cards';assert a->'new_cards'=b->'new_cards';
 b:=public.icmx_navidad_action('00000000-0000-0000-0000-000000000101',0,'open');assert b->>'status'='conflict';
 b:=public.icmx_navidad_action('00000000-0000-0000-0000-000000000102',1,'open');assert b->>'status'='no_packs';
 b:=public.icmx_navidad_action('00000000-0000-0000-0000-000000000103',1,'trade');assert b->>'status'='not_enough_duplicates';
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$begin assert public.icmx_navidad_state()->'have'='{}'::jsonb;end$$;
reset role;
-- Prepare duplicate inventory and earned Legendary in isolated fixture.
update private_sync.navidad_inventory set have='{"nggameover_b":16,"ngnavidadgamer_l":1}' where user_id='00000000-0000-0000-0000-000000000001';
insert into private_sync.navidad_requests(user_id,request_id,action,cards,new_cards) values('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000104','open','["nggameover_b","ngnavidadgamer_l"]','["nggameover_b","ngnavidadgamer_l"]');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$declare a jsonb;begin
 a:=public.icmx_navidad_action('00000000-0000-0000-0000-000000000105',1,'trade');assert a->>'status'='exchanged';assert a->'state'->'have'->>'nggameover_b'='1';assert a->'state'->>'extra'='1';
 a:=public.icmx_player_leaderboards();assert (a->'pts'->0->>'score')::int>=260;
end$$;
reset role;
create or replace function private_sync.navidad_active() returns boolean language sql stable set search_path='' as $$select false$$;
set local role authenticated;
do $$declare a jsonb;begin
 a:=public.icmx_navidad_state();assert a->'have'->>'ngnavidadgamer_l'='1';
 a:=public.icmx_navidad_action('00000000-0000-0000-0000-000000000106',2,'open');assert a->>'status'='inactive';
 a:=public.icmx_navidad_action('00000000-0000-0000-0000-000000000100',0,'open');assert a->>'status'='duplicate';
end$$;
reset role;
do $$begin
 assert not has_function_privilege('anon','public.icmx_navidad_state()','EXECUTE');
 assert not has_function_privilege('anon','public.icmx_navidad_action(uuid,bigint,text)','EXECUTE');
 assert not has_table_privilege('authenticated','private_sync.navidad_inventory','INSERT');
 assert not has_table_privilege('authenticated','private_sync.navidad_inventory','SELECT');
 assert (select state->'data'->'have' from public.player_snapshots where user_id='00000000-0000-0000-0000-000000000001')='{}'::jsonb;
end$$;
rollback;
