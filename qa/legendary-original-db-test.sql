-- Base local desechable: funciones de producción + legendary_original_STAGED.sql aplicado dos veces.
\set ON_ERROR_STOP on
insert into auth.users(id) values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.player_profiles values('00000000-0000-0000-0000-000000000001','jos',true);
insert into private_sync.sync_lab_allowlist values('00000000-0000-0000-0000-000000000001');
create function mk(u uuid,h jsonb) returns void language sql as $$
 insert into public.player_snapshots values(u,2,jsonb_build_object('app','insertcoinmx-album','format',2,'data',
 jsonb_build_object('have',h,'rate','{}'::jsonb,'pk','[]'::jsonb,'fg',1,'ini','JOS','extra',999,'welcomeLeft',0,'freeUsed',2,'freeCycle',floor(extract(epoch from now())/21600))),1,now())
 on conflict(user_id) do update set state=excluded.state,revision=1 $$;
create function abrir(u uuid,n int) returns table(leg bigint,total bigint,malas bigint) language plpgsql as $$
declare r jsonb;rv bigint;h0 jsonb;c text;begin
 leg:=0;total:=0;malas:=0;perform set_config('t.uid',u::text,false);
 for k in 1..n loop
  update public.player_snapshots set state=jsonb_set(state,'{data,extra}','999') where user_id=u returning revision,state->'data'->'have' into rv,h0;
  r:=public.issue_player_pack(gen_random_uuid(),rv);
  if r->>'status'<>'issued' or jsonb_array_length(r->'cards')<>5 then raise exception 'sobre %',r->>'status';end if;
  for c in select jsonb_array_elements_text(r->'cards') loop total:=total+1;
   if right(c,2)='_l' then leg:=leg+1;
    if not(h0 ?& array[left(c,-1)||'b',left(c,-1)||'e',left(c,-1)||'r',left(c,-1)||'f']) then malas:=malas+1;end if;end if;
  end loop;
  if exists(select 1 from jsonb_object_keys(r->'state'->'data'->'have') q where q like '%\_l') then raise exception 'Legendary en have';end if;
 end loop;return next;end $$;
\set A '''00000000-0000-0000-0000-000000000001'''
do $$declare a uuid:='00000000-0000-0000-0000-000000000001';x record;s jsonb;rv bigint;b jsonb;
 full4 jsonb:='{"aku_b":1,"aku_e":1,"aku_f":1,"aku_r":1}';begin
 perform mk(a,full4);select * into x from abrir(a,400);if x.leg<>0 then raise exception 'apagado emitió';end if;
 update private_sync.legendary_config set enabled=true;
 perform mk(a,'{}');select * into x from abrir(a,1);if x.leg<>0 then raise exception 'sin 4/4 emitió';end if;
 perform mk(a,'{"gameover_b":1,"gameover_e":1,"gameover_r":1,"gameover_f":1}');
 perform mk(a,full4);select * into x from abrir(a,6000);
 raise notice 'legendary % de % cartas = % %%, no elegibles %',x.leg,x.total,round(100.0*x.leg/x.total,2),x.malas;
 if x.malas>0 or x.leg::numeric/x.total not between .008 and .012 then raise exception 'tasa o elegibilidad';end if;
 select state,revision into s,rv from public.player_snapshots where user_id=a;
 begin perform public.sync_player_snapshot(rv,jsonb_set(s,'{data,leg,sonic_l}','50'));raise exception 'falsificó';exception when insufficient_privilege then null;end;
 if public.sync_player_snapshot(rv,jsonb_set(s,'{data,rate,aku}','1'))->>'status'<>'updated' then raise exception 'sync normal';end if;
 b:=public.icmx_player_leaderboards();raise notice 'ranking pts %',b->'pts'->0->>'score';
 if (b->'pts'->0->>'score')::int<>(select sum(case right(k,1) when 'b' then 10 when 'e' then 25 when 'r' then 50 when 'f' then 100 else 250 end) from (select distinct jsonb_array_elements_text(cards) k from private_sync.pack_issues where user_id=a) q) then raise exception 'puntos';end if;
end $$;
select 'LEGENDARY SQL OK' resultado;
