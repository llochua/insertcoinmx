-- Staged administrative RPC upgrade. Apply separately after authorized QA; preserves the existing admin guard.
-- Catalog: content/player1-levels.js and Navidad Gamer game manifest. Keep in sync with expansions.
CREATE OR REPLACE FUNCTION private_stats.dashboard()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and u.raw_app_meta_data->>'stats_admin'='true' and exists(select 1 from auth.sessions s where s.user_id=u.id and s.id::text=auth.jwt()->>'session_id')) then
 raise exception 'Acceso reservado' using errcode='42501';
 end if;
 return (with users as (
 select id,created_at,email_confirmed_at,last_sign_in_at,coalesce(is_anonymous,false) as anon from auth.users
), votes as (
 select design_id,count(distinct user_id) as voters,
 count(*) filter(where tier=0) as goty,count(*) filter(where tier=1) as genial,
 count(*) filter(where tier=2) as ok,count(*) filter(where tier=3) as mmm
 from private_community.community_design_votes where tier between 0 and 3 group by design_id
), matches as (
 select b.user_id, x->>'winner' as winner,x->>'loser' as loser
 from private_community.community_reta_ballots b cross join lateral jsonb_array_elements(b.matches) x
 where x->>'winner' is not null and x->>'loser' is not null
), choices as (
 select user_id,winner as design_id,true as chosen from matches
 union all select user_id,loser,false from matches
), reta as (
 select design_id,count(distinct user_id) as reta_voters,count(*) filter(where chosen) as wins,count(*) filter(where not chosen) as losses
 from choices group by design_id
), designs as (
 select coalesce(v.design_id,r.design_id) as id,coalesce(v.voters,0) as voters,coalesce(v.goty,0) as goty,coalesce(v.genial,0) as genial,coalesce(v.ok,0) as ok,coalesce(v.mmm,0) as mmm,coalesce(r.reta_voters,0) as reta_voters,coalesce(r.wins,0) as wins,coalesce(r.losses,0) as losses from votes v full join reta r using(design_id)
), days as (
 select d::date as day from generate_series((now() at time zone 'America/Monterrey')::date-6,(now() at time zone 'America/Monterrey')::date,interval '1 day') d
), growth as (
 select day,(select count(*) from users where not anon and (created_at at time zone 'America/Monterrey')::date<=day) as registered from days
)
, holdings as (
 select s.user_id,h.key,(h.value #>> '{}')::int as quantity,false as event_card
 from public.player_snapshots s cross join lateral jsonb_each(case when jsonb_typeof(s.state->'data'->'have')='object' then s.state->'data'->'have' else '{}'::jsonb end) h
 where h.key ~ '^[a-z0-9]{1,40}_[berfl]$' and h.value::text ~ '^[1-9][0-9]{0,3}$'
 union all
 select i.user_id, h.key,(h.value #>> '{}')::int,true
 from private_sync.navidad_inventory i cross join lateral jsonb_each(i.have) h
 where h.key ~ '^[a-z0-9]{1,40}_[berfl]$' and h.value::text ~ '^[1-9][0-9]{0,3}$'
), catalog(design_id,stage,legacy_id) as (values
 ('abuket',1,null),
 ('arcade',1,null),
 ('asteroids',1,null),
 ('aku',1,'caritele'),
 ('collector',1,null),
 ('continue',1,null),
 ('controls',1,null),
 ('gameover',1,null),
 ('gamepop',1,null),
 ('gatosamurai',1,null),
 ('bitwars',1,'guardianes'),
 ('humangamer',1,null),
 ('hyrule',1,null),
 ('ochentas',1,'invader'),
 ('kame',1,null),
 ('mainstream',1,null),
 ('mapa',1,null),
 ('n64',1,null),
 ('nerv',1,null),
 ('samus',1,null),
 ('blooper',1,'sensei'),
 ('snes',1,null),
 ('sonic',1,null),
 ('sv001',1,null),
 ('x',1,null),
 ('blowme',2,null),
 ('fatman',2,'bustfiction'),
 ('challenger',2,null),
 ('chocarreros',2,null),
 ('zodiac',2,'docecasas'),
 ('futbolito',2,null),
 ('virtual',2,'gojira'),
 ('triforce',2,'gunsncontrols'),
 ('hipstermario',2,null),
 ('poketaco',2,'keepcalm'),
 ('levelup',2,null),
 ('linkfloyd',2,null),
 ('mrkarate',2,null),
 ('neo',2,null),
 ('nowloading',2,null),
 ('omkami',2,null),
 ('oneplayer',2,null),
 ('pikaball',2,null),
 ('pizzcipher',2,null),
 ('polystation',2,null),
 ('robogodin',2,null),
 ('thankyou',2,null),
 ('tokyo3',2,null),
 ('wirimask',2,null),
 ('zero',2,null)
), event_catalog as (
 select 'ng'||d||'_'||v as key from unnest(array['gameover','hyrule','invaderhoodie','mainstream','neo','navidadgamer']) d cross join unnest(array['b','e','r','f','l']) v where v<>'l' or d='navidadgamer'
), regular_slots as (
 select h.user_id,c.design_id,c.stage,
 count(distinct right(h.key,1)) filter(where regexp_replace(h.key,'_[berfl]$','')=c.design_id) as variants
 from holdings h join catalog c on regexp_replace(h.key,'_[berfl]$','') in(c.design_id,c.legacy_id)
 where not h.event_card and right(h.key,1) in ('b','e','r','f') group by h.user_id,c.design_id,c.stage
), regular_progress as (
 select user_id,count(*) as discovered,count(*) filter(where stage=1) as first_block,sum(variants) as variants from regular_slots group by user_id
), regular_legendary as (
 select user_id,count(distinct key) as n from holdings where not event_card and right(key,1)='l' and key not like 'ng%' group by user_id
), event_progress as (
 select h.user_id,count(distinct h.key) as n from holdings h join event_catalog ec on ec.key=h.key where h.event_card group by h.user_id
), recent_issues as (
 select user_id,max(created_at) as last_issue from private_sync.pack_issues group by user_id
), combined as (
 select user_id,case when key ~ '^ngnavidadgamer_[berfl]$' then substring(key from 3) else key end as key,sum(quantity) as quantity,sum(quantity) filter(where event_card) as event_quantity
 from holdings group by user_id,2
), inventories as (
 select user_id,sum(quantity) as cards,count(*) as variants,count(distinct regexp_replace(key,'_[berfl]$','')) as designs,sum(quantity-1) as duplicates,coalesce(sum(event_quantity),0) as event_cards,
 coalesce(sum(quantity) filter(where right(key,1)='b'),0) as base,coalesce(sum(quantity) filter(where right(key,1)='e'),0) as holo,coalesce(sum(quantity) filter(where right(key,1)='r'),0) as gold,coalesce(sum(quantity) filter(where right(key,1)='f'),0) as full_art,coalesce(sum(quantity) filter(where right(key,1)='l'),0) as legendary from combined group by user_id
), earned as (
 select pi.user_id,c.key from private_sync.pack_issues pi cross join lateral jsonb_array_elements_text(pi.cards) c(key) where exists(select 1 from private_sync.pack_pool pool where pool.card_key=c.key)
 union
 select nr.user_id,case when c.key ~ '^ngnavidadgamer_[berfl]$' then substring(c.key from 3) else c.key end from private_sync.navidad_requests nr cross join lateral jsonb_array_elements_text(nr.cards) c(key) where nr.action='open'
), points as (select user_id,sum(case right(key,1) when 'b' then 10 when 'e' then 25 when 'r' then 50 when 'f' then 100 when 'l' then 250 else 0 end) as pts from earned group by user_id),
player_rows as (
 select coalesce(nullif(btrim(p.public_handle),''),nullif(btrim(g.handle),''),nullif(btrim(s.state->'data'->>'ini'),''),nullif(btrim(g.ini),''),'Sin nombre') as name,
 u.anon, u.created_at as joined_at,s.updated_at as last_sync, ri.last_issue,
 case when s.user_id is not null then coalesce(rp.discovered,0) end as album_discovered,
 case when s.user_id is not null then coalesce(rp.first_block,0) end as album_first_block,
 case when s.user_id is not null then coalesce(rp.variants,0) end as album_variants,
 case when s.user_id is not null then coalesce(rl.n,0) end as album_legendary,
 case when ni.user_id is not null then coalesce(ep.n,0) when not u.anon and not exists(select 1 from private_sync.navidad_requests nr where nr.user_id=u.id and nr.action='open') then 0 end as navidad_unique,
 coalesce(i.cards,0) as cards,coalesce(i.variants,0) as variants,coalesce(i.designs,0) as designs,coalesce(i.duplicates,0) as duplicates,coalesce(i.event_cards,0) as event_cards,
 coalesce(i.base,0) as base,coalesce(i.holo,0) as holo,coalesce(i.gold,0) as gold,coalesce(i.full_art,0) as full_art,coalesce(i.legendary,0) as legendary,
 coalesce(pt.pts,0) as points,(select count(*) from private_community.community_design_votes v where v.user_id=u.id and v.tier between 0 and 3) as ratings,
 (select count(*) from matches m where m.user_id=u.id) as reta,
 (select count(*) from private_sync.pack_issues pi where pi.user_id=u.id)+(select count(*) from private_sync.navidad_requests nr where nr.user_id=u.id and nr.action='open') as packs,
 (select count(*) from private_sync.pack_issues pi where pi.user_id=u.id) as packs_regular,
 (select count(*) from private_sync.navidad_requests nr where nr.user_id=u.id and nr.action='open') as packs_navidad,
 (select count(*) from private_sync.pack_exchanges e where e.user_id=u.id)+(select count(*) from private_sync.navidad_requests nr where nr.user_id=u.id and nr.action='trade') as trades
 from users u left join public.player_profiles p on p.user_id=u.id left join public.player_snapshots s on s.user_id=u.id left join private_sync.guest_public_identities g on g.user_id=u.id left join inventories i on i.user_id=u.id left join points pt on pt.user_id=u.id left join regular_progress rp on rp.user_id=u.id left join regular_legendary rl on rl.user_id=u.id left join event_progress ep on ep.user_id=u.id left join private_sync.navidad_inventory ni on ni.user_id=u.id left join recent_issues ri on ri.user_id=u.id
)
select jsonb_build_object(
 'version',4,'cut',now(),
 'community',jsonb_build_object('registered',(select count(*) from users where not anon),'verified',(select count(*) from users where not anon and email_confirmed_at is not null),'anonymous',(select count(*) from users where anon),'new_today',(select count(*) from users where not anon and (created_at at time zone 'America/Monterrey')::date=(now() at time zone 'America/Monterrey')::date),'synced_24h',(select count(*) from public.player_snapshots where updated_at>=now()-interval '24 hours'),'registered_synced_24h',(select count(*) from public.player_snapshots s join users u on u.id=s.user_id where not u.anon and s.updated_at>=now()-interval '24 hours'),'registered_7d',(select count(*) from users where not anon and created_at>=now()-interval '7 days'),'raters',(select count(distinct user_id) from private_community.community_design_votes where tier between 0 and 3)),
 'activity',jsonb_build_object('snapshots',(select count(*) from public.player_snapshots),'ratings',(select coalesce(sum(voters),0) from votes),'rated_designs',(select count(*) from votes),'matches',(select count(*) from matches),'reta_users',(select count(distinct user_id) from matches),'ballots',(select count(*) from private_community.community_reta_ballots),'events',(select count(*) from public.collection_events),'collectors',(select count(*) from public.player_snapshots where jsonb_typeof(state->'data'->'have')='object' and state->'data'->'have'<>'{}'::jsonb),'cards_owned',(select coalesce(sum((select sum(case when jsonb_typeof(v)='number' then v::text::numeric else 0 end) from jsonb_each(case when jsonb_typeof(s.state->'data'->'have')='object' then s.state->'data'->'have' else '{}'::jsonb end) h(k,v))),0) from public.player_snapshots s)),
 'players',(select coalesce(jsonb_agg(to_jsonb(p) order by cards desc,designs desc,joined_at),'[]'::jsonb) from player_rows p),
 'growth',(select jsonb_agg(to_jsonb(g) order by day) from growth g),
 'designs',(select coalesce(jsonb_agg(to_jsonb(d) order by id),'[]'::jsonb) from designs d)
));
end;
$function$
