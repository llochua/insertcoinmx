-- Versión vigente en producción (consulta de solo lectura, 29 dic 2026): suma también las cartas de los eventos de temporada.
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
