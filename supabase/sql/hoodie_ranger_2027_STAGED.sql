-- APLICADO en producción el 29 dic 2026 (hora de Monterrey) con el sí de Jos: migración season_collections_hoodie_ranger_2027.
-- Colecciones de temporada con inventario propio. Primera: Hoodie Ranger (1 al 31 de enero de 2027). No toca Navidad Gamer ni el sobre original.
-- Otra colección: insertar una fila en private_sync.seasons; no hacen falta tablas ni funciones nuevas.
-- Reglas (las de Navidad, confirmadas el 29 dic 2026): 3 cartas por sobre, un sobre cada 6 horas,
-- 15 repetidas por un sobre extra; por carta 49.7 / 25 / 15 / 10 / 0.3 %.
begin;
create table private_sync.seasons (
 season text primary key check(season ~ '^[a-z0-9]{1,24}$'),
 starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at),
 designs text[] not null check(cardinality(designs)>0),
 legendary text not null check(legendary ~ '^[a-z0-9]{1,40}$')
);
insert into private_sync.seasons values('hoodieranger','2027-01-01 00:00:00 America/Monterrey','2027-02-01 00:00:00 America/Monterrey',
 array['rangeramarilla','rangerazul','rangernegra','rangerroja','rangerrosa','rangerverde'],'rangerseis');
create table private_sync.season_inventory (
 season text not null references private_sync.seasons(season),
 user_id uuid not null references auth.users(id) on delete cascade,
 have jsonb not null default '{}'::jsonb check(jsonb_typeof(have)='object'),
 next_at timestamptz not null default '-infinity',
 extra integer not null default 0 check(extra between 0 and 999),
 revision bigint not null default 0,
 primary key(season,user_id)
);
create table private_sync.season_requests (
 season text not null references private_sync.seasons(season),
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, action text not null check(action in ('open','trade')),
 cards jsonb not null default '[]'::jsonb, new_cards jsonb not null default '[]'::jsonb,
 primary key(season,user_id,request_id)
);
create index season_inventory_user on private_sync.season_inventory(user_id);
create index season_requests_user on private_sync.season_requests(user_id);
alter table private_sync.seasons enable row level security;
alter table private_sync.season_inventory enable row level security;
alter table private_sync.season_requests enable row level security;
revoke all on private_sync.seasons,private_sync.season_inventory,private_sync.season_requests from public,anon,authenticated;
create function private_sync.season_active(p_season text) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from private_sync.seasons where season=p_season and now()>=starts_at and now()<ends_at)
$$;
create function private_sync.season_payload(p_season text,p_user uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('season',p_season,'active',private_sync.season_active(p_season),'have',coalesce(i.have,'{}'::jsonb),
 'next',case when i.next_at is null or i.next_at='-infinity' then 0 else floor(extract(epoch from i.next_at)*1000)::bigint end,
 'extra',coalesce(i.extra,0),'revision',coalesce(i.revision,0),
 'serverNow',floor(extract(epoch from now())*1000)::bigint)
 from (select p_user as user_id) u left join private_sync.season_inventory i on i.user_id=u.user_id and i.season=p_season
$$;
create function public.icmx_season_state(p_season text) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare uid uuid := auth.uid();
 begin
 if not coalesce(private_sync.can_access_game(uid),false) then raise exception 'unauthorized' using errcode='42501'; end if;
 if p_season is null or not exists(select 1 from private_sync.seasons where season=p_season) then raise exception 'invalid season' using errcode='22023'; end if;
 return private_sync.season_payload(p_season,uid);
 end $$;
create function public.icmx_season_action(p_season text,p_request_id uuid,p_expected_revision bigint,p_action text) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare
 uid uuid := auth.uid(); conf private_sync.seasons%rowtype; rowdata private_sync.season_inventory%rowtype;
 previous private_sync.season_requests%rowtype; cards jsonb := '[]'::jsonb; new_cards jsonb := '[]'::jsonb;
 roll double precision; variant text; card text; n integer; need integer; i integer;
 begin
 if not coalesce(private_sync.can_access_game(uid),false) then raise exception 'unauthorized' using errcode='42501'; end if;
 if p_request_id is null or p_expected_revision is null or p_expected_revision<0 or p_action is null or p_action not in ('open','trade') then raise exception 'invalid request' using errcode='22023'; end if;
 select * into conf from private_sync.seasons where season=p_season;
 if not found then raise exception 'invalid season' using errcode='22023'; end if;
 select * into previous from private_sync.season_requests where season=conf.season and user_id=uid and request_id=p_request_id;
 if found then
 if previous.action<>p_action then raise exception 'request reused' using errcode='22023'; end if;
 return jsonb_build_object('status','duplicate','cards',previous.cards,'new_cards',previous.new_cards,'state',private_sync.season_payload(conf.season,uid));
 end if;
 -- Antes y después del evento no se crean filas ni cuotas.
 if not private_sync.season_active(conf.season) then return jsonb_build_object('status','inactive','state',private_sync.season_payload(conf.season,uid)); end if;
 insert into private_sync.season_inventory(season,user_id) values(conf.season,uid) on conflict do nothing;
 select * into rowdata from private_sync.season_inventory where season=conf.season and user_id=uid for update;
 -- Otra pestaña pudo terminar la misma solicitud mientras se esperaba el candado.
 select * into previous from private_sync.season_requests where season=conf.season and user_id=uid and request_id=p_request_id;
 if found then
 if previous.action<>p_action then raise exception 'request reused' using errcode='22023'; end if;
 return jsonb_build_object('status','duplicate','cards',previous.cards,'new_cards',previous.new_cards,'state',private_sync.season_payload(conf.season,uid));
 end if;
 if rowdata.revision<>p_expected_revision then return jsonb_build_object('status','conflict','state',private_sync.season_payload(conf.season,uid)); end if;
 if p_action='open' then
 if rowdata.next_at<=now() then rowdata.next_at:=now()+interval '6 hours';
 elsif rowdata.extra>0 then rowdata.extra:=rowdata.extra-1;
 else return jsonb_build_object('status','no_packs','state',private_sync.season_payload(conf.season,uid)); end if;
 for i in 1..3 loop
 roll:=random();
 variant:=case when roll<.497 then 'b' when roll<.747 then 'e' when roll<.897 then 'r' when roll<.997 then 'f' else 'l' end;
 card:=(case when variant='l' then conf.legendary else conf.designs[1+floor(random()*cardinality(conf.designs))::integer] end)||'_'||variant;
 n:=coalesce((rowdata.have->>card)::integer,0)+1;
 if n=1 then new_cards:=new_cards||jsonb_build_array(card); end if;
 if n>9999 then raise exception 'card limit' using errcode='22023'; end if;
 rowdata.have:=jsonb_set(rowdata.have,array[card],to_jsonb(n),true);
 cards:=cards||jsonb_build_array(card);
 end loop;
 else
 if rowdata.extra>=999 then return jsonb_build_object('status','extra_limit','state',private_sync.season_payload(conf.season,uid)); end if;
 if (select coalesce(sum(greatest(value::integer-1,0)),0) from jsonb_each_text(rowdata.have))<15 then return jsonb_build_object('status','not_enough_duplicates','state',private_sync.season_payload(conf.season,uid)); end if;
 need:=15;
 for card,n in select key,value::integer from jsonb_each_text(rowdata.have) order by key loop
 i:=least(need,greatest(n-1,0));rowdata.have:=jsonb_set(rowdata.have,array[card],to_jsonb(n-i),true);need:=need-i;exit when need=0;
 end loop;
 rowdata.extra:=rowdata.extra+1;
 end if;
 update private_sync.season_inventory set have=rowdata.have,next_at=rowdata.next_at,extra=rowdata.extra,revision=revision+1 where season=conf.season and user_id=uid;
 insert into private_sync.season_requests(season,user_id,request_id,action,cards,new_cards) values(conf.season,uid,p_request_id,p_action,cards,new_cards);
 return jsonb_build_object('status',case when p_action='open' then 'issued' else 'exchanged' end,'cards',cards,'new_cards',new_cards,'state',private_sync.season_payload(conf.season,uid));
 end $$;
revoke all on function private_sync.season_active(text),private_sync.season_payload(text,uuid) from public,anon,authenticated;
revoke all on function public.icmx_season_state(text),public.icmx_season_action(text,uuid,bigint,text) from public,anon;
grant execute on function public.icmx_season_state(text),public.icmx_season_action(text,uuid,bigint,text) to authenticated;
-- Ranking: la función vigente (comprobada en producción el 29 dic 2026) más las cartas de temporada.
CREATE OR REPLACE FUNCTION public.icmx_player_leaderboards()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_metric text;
 v_rows jsonb;
 v_result jsonb := '{}'::jsonb;
BEGIN
 FOR v_metric IN
  SELECT pg_catalog.unnest(ARRAY['pts','cards','designs','duplicates','ratings']::text[])
 LOOP
  WITH identities AS (
   SELECT s.user_id,s.state,
    CASE WHEN s.state->'data'->>'ini' ~ '^[A-Z0-9!?*+.@#$%-]{3}$'
         THEN s.state->'data'->>'ini'
         ELSE u.raw_user_meta_data->>'icmx_initials' END AS ini,
    pg_catalog.lower(p.public_handle) AS handle
   FROM public.player_snapshots s
   JOIN auth.users u ON u.id=s.user_id
   JOIN public.player_profiles p ON p.user_id=s.user_id
   WHERE s.game_format=2
     AND s.state->>'app'='insertcoinmx-album'
     AND s.state->>'format'='2'
     -- Solo cuentas permanentes con correo confirmado y perfil público.
     -- Invitados verificados pueden opinar, pero no ocupar rankings.
     AND u.is_anonymous IS FALSE
     AND u.email_confirmed_at IS NOT NULL
     AND p.is_public IS TRUE
  ),
  eligible AS (
   SELECT * FROM identities
   WHERE ini ~ '^[A-Z0-9!?*+.@#$%-]{3}$'
     AND handle ~ '^[a-z0-9_]{3,20}$'
  ),
  holdings AS (
   SELECT e.user_id,c.key,(c.value #>> '{}')::integer AS quantity
   FROM eligible e CROSS JOIN LATERAL pg_catalog.jsonb_each(coalesce(e.state->'data'->'have','{}'::jsonb)) c(key,value)
   WHERE c.key ~ '^[a-z0-9]{1,40}_[berf]$' AND c.value::text ~ '^[1-9][0-9]{0,3}$'
     AND EXISTS(SELECT 1 FROM private_sync.pack_pool pool WHERE pool.card_key=c.key)
   UNION ALL
   SELECT i.user_id,CASE WHEN c.key ~ '^ngnavidadgamer_[berf]$' THEN substring(c.key from 3) ELSE c.key END,(c.value #>> '{}')::integer
   FROM private_sync.navidad_inventory i JOIN eligible e ON e.user_id=i.user_id
   CROSS JOIN LATERAL pg_catalog.jsonb_each(i.have) c(key,value)
   UNION ALL
   SELECT i.user_id,c.key,(c.value #>> '{}')::integer
   FROM private_sync.season_inventory i JOIN eligible e ON e.user_id=i.user_id
   CROSS JOIN LATERAL pg_catalog.jsonb_each(i.have) c(key,value)
  ),
  combined AS (
   SELECT user_id,key,sum(quantity) AS quantity FROM holdings GROUP BY user_id,key
  ),
  cards AS (
   SELECT user_id,count(*)::integer AS cards,
    count(DISTINCT regexp_replace(regexp_replace(key,'_[berfl]$',''),'^ngnavidadgamer$','navidadgamer'))::integer AS designs,
    coalesce(sum(greatest(quantity-1,0)),0)::integer AS duplicates
   FROM combined GROUP BY user_id
  ),
  rated AS (
   SELECT e.user_id,pg_catalog.count(*)::integer AS ratings
   FROM eligible e
   CROSS JOIN LATERAL pg_catalog.jsonb_each(
    coalesce(e.state->'data'->'rate','{}'::jsonb)
   ) AS k(design,level)
   WHERE k.design ~ '^[a-z0-9]{1,40}$'
     AND k.level::text ~ '^[0-3]$'
     AND EXISTS(
      SELECT 1 FROM private_sync.pack_pool pool
      WHERE pg_catalog.left(pool.card_key,pg_catalog.length(pool.card_key)-2)=k.design
     )
   GROUP BY e.user_id
  ),
  earned AS (
   SELECT pi.user_id,card.key
   FROM private_sync.pack_issues pi CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(pi.cards) AS card(key)
   WHERE card.key ~ '^[a-z0-9]{1,40}_[berf]$'
   AND EXISTS(SELECT 1 FROM private_sync.pack_pool pool WHERE pool.card_key=card.key)
   UNION
   SELECT nr.user_id, CASE WHEN card.key ~ '^ngnavidadgamer_[berf]$' THEN substring(card.key from 3) ELSE card.key END
   FROM private_sync.navidad_requests nr CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(nr.cards) AS card(key)
   WHERE nr.action='open'
   UNION
   SELECT sr.user_id,card.key
   FROM private_sync.season_requests sr CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(sr.cards) AS card(key)
   WHERE sr.action='open'
  ),
  points AS (
   SELECT user_id,pg_catalog.sum(
    CASE pg_catalog.right(key,1)
     WHEN 'b' THEN 10 WHEN 'e' THEN 25
     WHEN 'r' THEN 50 WHEN 'f' THEN 100 WHEN 'l' THEN 250 ELSE 0 END
   )::integer AS pts
   FROM earned GROUP BY user_id
  ),
  metrics AS (
   SELECT e.user_id,e.ini,e.handle,
    coalesce(c.cards,0) AS cards,
    coalesce(c.designs,0) AS designs,
    coalesce(c.duplicates,0) AS duplicates,
    coalesce(r.ratings,0) AS ratings,
    coalesce(p.pts,0) AS pts
   FROM eligible e
   LEFT JOIN cards c ON c.user_id=e.user_id
   LEFT JOIN rated r ON r.user_id=e.user_id
   LEFT JOIN points p ON p.user_id=e.user_id
  )
  SELECT coalesce(pg_catalog.jsonb_agg(
   pg_catalog.jsonb_build_object(
    'ini',t.ini,'handle',t.handle,'score',t.score,
    'mine',t.user_id=auth.uid()
   ) || CASE WHEN v_metric='pts' THEN pg_catalog.jsonb_build_object('cards',t.cards) ELSE '{}'::jsonb END ORDER BY t.score DESC,t.handle,t.user_id
  ),'[]'::jsonb) INTO v_rows
  FROM (
   SELECT m.user_id,m.ini,m.handle,m.cards,
    CASE v_metric WHEN 'pts' THEN m.pts
     WHEN 'cards' THEN m.cards WHEN 'designs' THEN m.designs
     WHEN 'duplicates' THEN m.duplicates WHEN 'ratings' THEN m.ratings END AS score
   FROM metrics m
   WHERE CASE v_metric WHEN 'pts' THEN m.pts
    WHEN 'cards' THEN m.cards WHEN 'designs' THEN m.designs
    WHEN 'duplicates' THEN m.duplicates WHEN 'ratings' THEN m.ratings END > 0
   ORDER BY score DESC,m.handle,m.user_id
   LIMIT 10
  ) t;
  v_result:=pg_catalog.jsonb_set(v_result,ARRAY[v_metric],v_rows,true);
 END LOOP;
 RETURN v_result;
END;
$function$;
-- Descuentos por avance: la función vigente (leída de producción el 29 dic 2026) más las cartas de temporada, igual que Navidad.
CREATE OR REPLACE FUNCTION private_sync.bonus_progress(p_user uuid, p_new jsonb, OUT designs integer, OUT first_block boolean, OUT cards integer)
 RETURNS record
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with n as (select value k,count(*) c from jsonb_array_elements_text(coalesce(p_new,'[]'::jsonb)) group by 1),
 h as (select e.key k from public.player_snapshots s cross join lateral jsonb_each_text(s.state->'data'->'have') e left join n on n.k=e.key
  where s.user_id=p_user and e.value::integer-coalesce(n.c,0)>0 and exists(select 1 from private_sync.pack_pool p where p.card_key=e.key)),
 b as (select a.block,count(*) total,count(*) filter (where exists(select 1 from h where split_part(h.k,'_',1) in (a.design,a.legacy))) got from private_sync.album_blocks a group by 1)
 select coalesce((select sum(got) from b),0)::integer,coalesce((select got=total from b where block=1),false),
 (select count(*) from (select k from h union select case when e.key like 'ngnavidadgamer\_%' then substring(e.key from 3) else e.key end
  from private_sync.navidad_inventory i cross join lateral jsonb_each_text(i.have) e where i.user_id=p_user and e.value::integer>0 and e.key not like '%\_l'
  union select e.key from private_sync.season_inventory i cross join lateral jsonb_each_text(i.have) e where i.user_id=p_user and e.value::integer>0 and e.key not like '%\_l') q)::integer
$function$;
commit;
