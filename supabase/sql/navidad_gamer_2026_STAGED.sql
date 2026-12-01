-- STAGED: Navidad Gamer, independent server-owned collection. Do not apply before preflight.
-- No changes to original snapshots, Auth users or standard pack quotas.
begin;
create table private_sync.navidad_inventory (
 user_id uuid primary key references auth.users(id) on delete cascade,
 have jsonb not null default '{}'::jsonb check (jsonb_typeof(have)='object'),
 next_at timestamptz not null default '-infinity',
 extra integer not null default 0 check(extra between 0 and 999),
 revision bigint not null default 0
);
create table private_sync.navidad_requests (
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, action text not null check(action in ('open','trade')),
 cards jsonb not null default '[]'::jsonb,
 new_cards jsonb not null default '[]'::jsonb,
 primary key(user_id,request_id)
);
alter table private_sync.navidad_inventory enable row level security;
alter table private_sync.navidad_requests enable row level security;
revoke all on private_sync.navidad_inventory,private_sync.navidad_requests from public,anon,authenticated;
create function private_sync.navidad_active() returns boolean language sql stable set search_path='' as $$
 select now() >= timestamptz '2026-12-01 00:00:00 America/Monterrey'
 and now() < timestamptz '2027-01-01 00:00:00 America/Monterrey'
$$;
create function private_sync.navidad_payload(p_user uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('active',private_sync.navidad_active(),'have',coalesce(i.have,'{}'::jsonb),
 'next',case when i.next_at is null or i.next_at='-infinity' then 0 else floor(extract(epoch from i.next_at)*1000)::bigint end,
 'extra',coalesce(i.extra,0),'revision',coalesce(i.revision,0),
 'serverNow',floor(extract(epoch from now())*1000)::bigint)
 from (select p_user as user_id) u left join private_sync.navidad_inventory i using(user_id)
$$;
create function public.icmx_navidad_state() returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare uid uuid := auth.uid();
 begin
 if not coalesce(private_sync.can_access_game(uid),false) then raise exception 'unauthorized' using errcode='42501'; end if;
 return private_sync.navidad_payload(uid);
 end $$;
create function public.icmx_navidad_action(p_request_id uuid,p_expected_revision bigint,p_action text) returns jsonb
 language plpgsql security definer set search_path='' as $$
 declare
 uid uuid := auth.uid(); rowdata private_sync.navidad_inventory%rowtype;
 previous private_sync.navidad_requests%rowtype; cards jsonb := '[]'::jsonb; new_cards jsonb := '[]'::jsonb;
 designs constant text[] := array['ngnavidadgamer','nggameover','nghyrule','nginvaderhoodie','ngmainstream','ngneo'];
 roll double precision; variant text; card text; n integer; need integer; i integer;
 begin
 if not coalesce(private_sync.can_access_game(uid),false) then raise exception 'unauthorized' using errcode='42501'; end if;
 if p_request_id is null or p_expected_revision is null or p_expected_revision<0 or p_action is null or p_action not in ('open','trade') then raise exception 'invalid request' using errcode='22023'; end if;
 -- No rows or quotas are created before the event starts.
 select * into previous from private_sync.navidad_requests where user_id=uid and request_id=p_request_id;
 if found then
 if previous.action<>p_action then raise exception 'request reused' using errcode='22023'; end if;
 return jsonb_build_object('status','duplicate','cards',previous.cards,'new_cards',previous.new_cards,'state',private_sync.navidad_payload(uid));
 end if;
 if not private_sync.navidad_active() then return jsonb_build_object('status','inactive','state',private_sync.navidad_payload(uid)); end if;
 insert into private_sync.navidad_inventory(user_id) values(uid) on conflict do nothing;
 select * into rowdata from private_sync.navidad_inventory where user_id=uid for update;
 select * into previous from private_sync.navidad_requests where user_id=uid and request_id=p_request_id;
 if found then
 if previous.action<>p_action then raise exception 'request reused' using errcode='22023'; end if;
 return jsonb_build_object('status','duplicate','cards',previous.cards,'new_cards',previous.new_cards,'state',private_sync.navidad_payload(uid));
 end if;
 if rowdata.revision<>p_expected_revision then return jsonb_build_object('status','conflict','state',private_sync.navidad_payload(uid)); end if;
 if p_action='open' then
 if rowdata.next_at<=now() then rowdata.next_at:=now()+interval '6 hours';
 elsif rowdata.extra>0 then rowdata.extra:=rowdata.extra-1;
 else return jsonb_build_object('status','no_packs','state',private_sync.navidad_payload(uid)); end if;
 for i in 1..3 loop
 roll:=random();
 variant:=case when roll<.497 then 'b' when roll<.747 then 'e' when roll<.897 then 'r' when roll<.997 then 'f' else 'l' end;
 card:=(case when variant='l' then designs[1] else designs[1+floor(random()*6)::integer] end)||'_'||variant;
 n:=coalesce((rowdata.have->>card)::integer,0)+1;
 if n=1 then new_cards:=new_cards||jsonb_build_array(card); end if;
 if n>9999 then raise exception 'card limit' using errcode='22023'; end if;
 rowdata.have:=jsonb_set(rowdata.have,array[card],to_jsonb(n),true);
 cards:=cards||jsonb_build_array(card);
 end loop;
 else
 if rowdata.extra>=999 then return jsonb_build_object('status','extra_limit','state',private_sync.navidad_payload(uid)); end if;
 if (select coalesce(sum(greatest(value::integer-1,0)),0) from jsonb_each_text(rowdata.have))<15 then return jsonb_build_object('status','not_enough_duplicates','state',private_sync.navidad_payload(uid)); end if;
 need:=15;
 for card,n in select key,value::integer from jsonb_each_text(rowdata.have) order by key loop
 i:=least(need,greatest(n-1,0));rowdata.have:=jsonb_set(rowdata.have,array[card],to_jsonb(n-i),true);need:=need-i;exit when need=0;
 end loop;
 rowdata.extra:=rowdata.extra+1;
 end if;
 update private_sync.navidad_inventory set have=rowdata.have,next_at=rowdata.next_at,extra=rowdata.extra,revision=revision+1 where user_id=uid;
 insert into private_sync.navidad_requests(user_id,request_id,action,cards,new_cards) values(uid,p_request_id,p_action,cards,new_cards);
 return jsonb_build_object('status',case when p_action='open' then 'issued' else 'exchanged' end,'cards',cards,'new_cards',new_cards,'state',private_sync.navidad_payload(uid));
 end $$;
revoke all on function private_sync.navidad_active(),private_sync.navidad_payload(uuid) from public,anon,authenticated;
revoke all on function public.icmx_navidad_state(),public.icmx_navidad_action(uuid,bigint,text) from public,anon;
grant execute on function public.icmx_navidad_state(),public.icmx_navidad_action(uuid,bigint,text) to authenticated;
-- Ranking: preserve eligibility checks; union earned identities and holdings, deduplicating the same original Christmas design.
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
-- Standard pack issuance is intentionally unchanged in this seasonal release.
commit;
