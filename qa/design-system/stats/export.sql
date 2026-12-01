-- Solo lectura. Ejecutar desde SQL Editor con cuenta autorizada.
-- Descargar resultado JSON e importar en Stats LAB. No publicar el archivo.
with users as (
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
select jsonb_build_object(
 'version',1,'cut',now(),
 'community',jsonb_build_object('registered',(select count(*) from users where not anon),'verified',(select count(*) from users where not anon and email_confirmed_at is not null),'anonymous',(select count(*) from users where anon),'new_today',(select count(*) from users where not anon and (created_at at time zone 'America/Monterrey')::date=(now() at time zone 'America/Monterrey')::date),'synced_24h',(select count(*) from public.player_snapshots where updated_at>=now()-interval '24 hours'),'raters',(select count(distinct user_id) from private_community.community_design_votes where tier between 0 and 3)),
 'activity',jsonb_build_object('snapshots',(select count(*) from public.player_snapshots),'ratings',(select coalesce(sum(voters),0) from votes),'rated_designs',(select count(*) from votes),'matches',(select count(*) from matches),'reta_users',(select count(distinct user_id) from matches),'ballots',(select count(*) from private_community.community_reta_ballots),'events',(select count(*) from public.collection_events)),
 'growth',(select jsonb_agg(to_jsonb(g) order by day) from growth g),
 'designs',(select coalesce(jsonb_agg(to_jsonb(d) order by id),'[]'::jsonb) from designs d)
) as payload;