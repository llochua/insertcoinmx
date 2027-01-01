-- CI only: exercise real functions under disposable fixture identity and clock.
begin;
do $$begin
 assert (select starts_at='2027-01-01 06:00:00+00' and ends_at='2027-02-01 06:00:00+00' from private_sync.seasons where season='hoodieranger');
 assert (select n.ends from (select timestamptz '2027-01-01 00:00:00 America/Monterrey' as ends) n)=(select starts_at from private_sync.seasons where season='hoodieranger');
end$$;
create or replace function private_sync.season_active(p_season text) returns boolean language sql stable set search_path='' as $$select true$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$
declare a jsonb; b jsonb; request uuid:='00000000-0000-0000-0000-000000000100';
begin
 a:=public.icmx_season_state('hoodieranger');assert (a->>'revision')::int=0;
 a:=public.icmx_season_action('hoodieranger',request,0,'open');assert a->>'status'='issued';assert jsonb_array_length(a->'cards')=3;assert (a->'state'->>'revision')::int=1;
 b:=public.icmx_season_action('hoodieranger',request,0,'open');assert b->>'status'='duplicate';assert a->'cards'=b->'cards';assert a->'new_cards'=b->'new_cards';
 b:=public.icmx_season_action('hoodieranger','00000000-0000-0000-0000-000000000101',0,'open');assert b->>'status'='conflict';
 b:=public.icmx_season_action('hoodieranger','00000000-0000-0000-0000-000000000102',1,'open');assert b->>'status'='no_packs';
 b:=public.icmx_season_action('hoodieranger','00000000-0000-0000-0000-000000000103',1,'trade');assert b->>'status'='not_enough_duplicates';
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
do $$begin assert public.icmx_season_state('hoodieranger')->'have'='{}'::jsonb;end$$;
reset role;
do $$declare k text;begin for k in select jsonb_array_elements_text(cards) from private_sync.season_requests loop assert k ~ '^ranger(amarilla|azul|negra|roja|rosa|verde)_[berf]$' or k='rangerseis_l',k;end loop;
 assert not exists(select 1 from private_sync.navidad_inventory);end$$;
-- Prepare duplicate inventory and earned Legendary in isolated fixture.
update private_sync.season_inventory set have='{"rangernegra_b":16,"rangerseis_l":1}' where user_id='00000000-0000-0000-0000-000000000001';
insert into private_sync.season_requests(season,user_id,request_id,action,cards,new_cards) values('hoodieranger','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000104','open','["rangernegra_b","rangerseis_l"]','["rangernegra_b","rangerseis_l"]');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$declare a jsonb;begin
 a:=public.icmx_season_action('hoodieranger','00000000-0000-0000-0000-000000000105',1,'trade');assert a->>'status'='exchanged';assert a->'state'->'have'->>'rangernegra_b'='1';assert a->'state'->>'extra'='1';
 a:=public.icmx_player_leaderboards();assert (a->'pts'->0->>'score')::int>=260;
end$$;
reset role;
-- El avance para descuentos cuenta las cartas de temporada, sin la secreta (como Navidad).
do $$begin assert (select cards from private_sync.bonus_progress('00000000-0000-0000-0000-000000000001','[]'))=1;end$$;
create or replace function private_sync.season_active(p_season text) returns boolean language sql stable set search_path='' as $$select false$$;
set local role authenticated;
do $$declare a jsonb;begin
 a:=public.icmx_season_state('hoodieranger');assert a->'have'->>'rangerseis_l'='1';
 a:=public.icmx_season_action('hoodieranger','00000000-0000-0000-0000-000000000106',2,'open');assert a->>'status'='inactive';
 a:=public.icmx_season_action('hoodieranger','00000000-0000-0000-0000-000000000100',0,'open');assert a->>'status'='duplicate';
end$$;
reset role;
do $$begin
 assert not has_function_privilege('anon','public.icmx_season_state(text)','EXECUTE');
 assert not has_function_privilege('anon','public.icmx_season_action(text,uuid,bigint,text)','EXECUTE');
 assert not has_table_privilege('authenticated','private_sync.season_inventory','INSERT');
 assert not has_table_privilege('authenticated','private_sync.season_inventory','SELECT');
 assert (select state->'data'->'have' from public.player_snapshots where user_id='00000000-0000-0000-0000-000000000001')='{}'::jsonb;
end$$;
rollback;
