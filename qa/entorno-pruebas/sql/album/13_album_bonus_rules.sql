-- PROYECTO DEL ÁLBUM. PENDIENTE DE AUTORIZACIÓN DE JOS. Requiere album_free_shirt.sql y, en la tienda, shop_live_free_prizes.sql.
-- Reglas del 23 dic 2026. No enciende nada: BONUS usa «enabled» y Gratis «free_enabled», cada una por su lado.
-- Apagar cualquiera detiene solo la salida de cartas nuevas; las ya entregadas se respetan.
begin;
-- Diseños por bloque publicado, con el diseño que cada uno reemplazó. Un bloque nuevo solo agrega filas aquí.
create table if not exists private_sync.album_blocks(design text primary key,block integer not null check(block>0),legacy text);
insert into private_sync.album_blocks(design,block,legacy)
select d,1,case d when 'ochentas' then 'invader' when 'blooper' then 'sensei' when 'aku' then 'caritele' when 'bitwars' then 'guardianes' end from unnest(array['arcade','abuket','asteroids','ochentas','controls','collector','gamepop','mainstream','mapa','n64','snes','sonic','samus','hyrule','x','sv001','humangamer','continue','gameover','kame','nerv','gatosamurai','bitwars','blooper','aku']) d
union all
select d,2,case d when 'fatman' then 'bustfiction' when 'zodiac' then 'docecasas' when 'triforce' then 'gunsncontrols' when 'poketaco' then 'keepcalm' when 'virtual' then 'gojira' end from unnest(array['blowme','challenger','neo','polystation','nowloading','levelup','oneplayer','linkfloyd','wirimask','zero','thankyou','triforce','omkami','hipstermario','pikaball','poketaco','tokyo3','zodiac','futbolito','virtual','mrkarate','robogodin','chocarreros','pizzcipher','fatman']) d
on conflict(design) do nothing;
create table if not exists private_sync.bonus_free_excluded(user_id uuid primary key);
insert into private_sync.bonus_free_excluded select user_id from private_sync.sync_lab_allowlist on conflict do nothing; -- cuenta JOS, por id
alter table private_sync.album_blocks enable row level security;alter table private_sync.bonus_free_excluded enable row level security;
revoke all on private_sync.album_blocks,private_sync.bonus_free_excluded from public,anon,authenticated;

alter table private_sync.bonus_config
 add column if not exists wait_hours integer not null default 12 check(wait_hours>=0),
 add column if not exists free_min_cards integer not null default 150 check(free_min_cards>=0),
 add column if not exists free_days integer not null default 7 check(free_days between 1 and 90),
 add column if not exists free_every_days integer not null default 7 check(free_every_days>0),
 add column if not exists free_starts_at timestamptz, -- se fija al encender; sin fecha no sale ninguna
 add column if not exists free_ends_at timestamptz not null default '2027-04-01 00:00 America/Monterrey';
-- [mínimo de diseños, 1 de N para 20%, 30% y 40%]; null = ese descuento no sale.
update private_sync.bonus_config set odds='[[0,10,60,null],[25,10,40,150],[50,10,25,100]]',free_one_in=25;

-- Avance ANTES del sobre p_new. Cartas: como en el ranking, sin repetidas ni Legendary.
create or replace function private_sync.bonus_progress(p_user uuid,p_new jsonb,out designs integer,out first_block boolean,out cards integer)
language sql stable security definer set search_path='' as $$
 with n as (select value k,count(*) c from jsonb_array_elements_text(coalesce(p_new,'[]'::jsonb)) group by 1),
 h as (select e.key k from public.player_snapshots s cross join lateral jsonb_each_text(s.state->'data'->'have') e left join n on n.k=e.key
  where s.user_id=p_user and e.value::integer-coalesce(n.c,0)>0 and exists(select 1 from private_sync.pack_pool p where p.card_key=e.key)),
 b as (select a.block,count(*) total,count(*) filter (where exists(select 1 from h where split_part(h.k,'_',1) in (a.design,a.legacy))) got from private_sync.album_blocks a group by 1)
 select coalesce((select sum(got) from b),0)::integer,coalesce((select got=total from b where block=1),false),
 (select count(*) from (select k from h union select case when e.key like 'ngnavidadgamer\_%' then substring(e.key from 3) else e.key end
  from private_sync.navidad_inventory i cross join lateral jsonb_each_text(i.have) e where i.user_id=p_user and e.value::integer>0 and e.key not like '%\_l') q)::integer
$$;
create or replace function private_sync.bonus_registered(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false))
$$;

create or replace function private_sync.bonus_on_pack() returns trigger language plpgsql security definer set search_path='' as $$
declare c private_sync.bonus_config; g record; cur private_sync.bonus_cards; o jsonb; n integer; x double precision; p integer; st jsonb; repl jsonb; issued bigint; p20 float;p30 float;p40 float;
begin
 begin
  select * into c from private_sync.bonus_config where singleton;
  if not found or not c.enabled or new.kind not in ('daily','extra') then return new;end if;
  if not private_sync.bonus_registered(new.user_id) then return new;end if;
  -- Nunca en la primera sesión: hacen falta 12 horas desde el primer sobre de la cuenta.
  if not exists(select 1 from private_sync.pack_issues where user_id=new.user_id and created_at<=now()-make_interval(hours=>c.wait_hours)) then return new;end if;
  g:=private_sync.bonus_progress(new.user_id,new.cards);
  n:=case when g.first_block then greatest(g.designs,25) else least(g.designs,24) end;
  select value into o from jsonb_array_elements(c.odds) where (value->>0)::integer<=n order by (value->>0)::integer desc limit 1;
  if o is null then return new;end if;
  p20:=coalesce(1/nullif((o->>1)::float,0),0);p30:=coalesce(1/nullif((o->>2)::float,0),0);p40:=coalesce(1/nullif((o->>3)::float,0),0);
  x:=random();
  p:=case when x<p40 then 40 when x<p40+p30 then 30 when x<p40+p30+p20 then 20 end;
  if p is null then return new;end if;
  st:=private_sync.bonus_current_v25(new.user_id);
  if st->>'state'='none' then
   insert into private_sync.bonus_cards(user_id,pct,pack_id,expires_at) values(new.user_id,p,new.pack_id,now()+interval '30 days');
  elsif st->>'state'='free' and p>(st->>'pct')::integer then
   select * into strict cur from private_sync.bonus_cards where id=(st->>'id')::uuid and ended_at is null for update;
   issued:=(extract(epoch from now())*1000)::bigint;
   repl:=jsonb_build_object('id',gen_random_uuid(),'pct',p,'packId',new.pack_id,'issuedAt',issued,'expiresAt',issued+2592000000);
   st:=private_sync.bonus_bridge_v25(cur.id,new.user_id,repl);
   if st->>'state'='replaced' then perform private_sync.bonus_apply_replacement_v25(cur,st->'replacement');end if;
  end if; -- reservada o desconocida: no se retira ni se emite otra.
 exception when others then null; -- Un fallo aquí nunca debe impedir abrir un sobre.
 end;
 return new;
end$$;

-- La carta entregada vale aunque se apague la promoción.
create or replace function public.icmx_my_bonus() returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare st jsonb;
begin
 if auth.uid() is null then return null;end if;
 st:=private_sync.bonus_current_v25(auth.uid());
 if st->>'state' not in ('free','reserved') or (st->>'expiresAt')::bigint<=(extract(epoch from now())*1000)::bigint then return null;end if;
 return (st-'state')||jsonb_build_object('reserved',st->>'state'='reserved');
end$$;

-- Puente de premios con la tienda. null = sin respuesta: nunca se interpreta como «no existe».
create or replace function private_sync.bonus_free_bridge(p_action text,p_items jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare k text; res extensions.http_response; body jsonb;
begin
 select decrypted_secret into k from vault.decrypted_secrets where name='ICMX_BONUS_BRIDGE_KEY' limit 1;
 if k is null or length(k)<64 then return null;end if;
 perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','2500');
 perform extensions.http_set_curlopt('CURLOPT_CONNECTTIMEOUT_MS','1000');
 select * into res from extensions.http(('POST','https://ncsloozpsjhflujpwqoi.supabase.co/rest/v1/rpc/icmx_live_free_prize',
 array[extensions.http_header('apikey','sb_publishable_PPGKmfFIRCeGddg91hX1QA__4TOC3HP')],'application/json',
 jsonb_build_object('p_key',k,'p_action',p_action,'p_items',p_items)::text)::extensions.http_request);
 if res.status<>200 then return null;end if;
 body:=res.content::jsonb;
 return case when body ? 'ok' then body end;
exception when others then return null;
end$$;

create or replace function private_sync.bonus_free_on_pack() returns trigger language plpgsql security definer set search_path='' as $$
declare c private_sync.bonus_config; f private_sync.bonus_free_cards; st text; open_now integer; v_id uuid; v_exp timestamptz;
begin
 begin
  select * into c from private_sync.bonus_config where singleton;
  if not found or not c.free_enabled or c.free_one_in is null or c.free_starts_at is null or new.kind not in ('daily','extra') then return new;end if;
  if now()<c.free_starts_at or now()>=c.free_ends_at or random()>=1.0/c.free_one_in then return new;end if;
  if exists(select 1 from private_sync.bonus_free_excluded where user_id=new.user_id) or not private_sync.bonus_registered(new.user_id) then return new;end if;
  if (private_sync.bonus_progress(new.user_id,new.cards)).cards<c.free_min_cards then return new;end if;
  perform pg_advisory_xact_lock(hashtextextended('icmx-free-shirt',0));
  if exists(select 1 from private_sync.bonus_free_cards where user_id=new.user_id) then return new;end if;
  -- Se libera una por periodo; nunca más que el tope entre usadas y vigentes.
  open_now:=least(c.free_cap,1+floor(extract(epoch from now()-c.free_starts_at)/(86400.0*c.free_every_days))::integer);
  if (select count(*) from private_sync.bonus_free_cards where ended_reason is distinct from 'expired')>=open_now then
   for f in select * from private_sync.bonus_free_cards where ended_at is null and expires_at<=now() order by expires_at for update loop
    st:=private_sync.bonus_bridge_v25(f.id,f.user_id)->>'state';
    if st in ('free','used') then update private_sync.bonus_free_cards set ended_at=now(),ended_reason=case st when 'used' then 'used' else 'expired' end where id=f.id;end if;
    exit when st='free';
   end loop;
   if (select count(*) from private_sync.bonus_free_cards where ended_reason is distinct from 'expired')>=open_now then return new;end if;
  end if;
  -- Primero la tienda aparta una pieza. Sin piezas libres o sin respuesta no sale: es una pausa, no un cierre.
  v_id:=gen_random_uuid();v_exp:=date_trunc('milliseconds',now()+make_interval(days=>c.free_days));
  if coalesce((private_sync.bonus_free_bridge('register',jsonb_build_array(jsonb_build_object('id',v_id,'user',new.user_id,'expiresAt',(extract(epoch from v_exp)*1000)::bigint)))->>'ok')::boolean,false) then
   insert into private_sync.bonus_free_cards(id,user_id,pack_id,expires_at) values(v_id,new.user_id,new.pack_id,v_exp);
  end if;
 exception when others then null; -- Un fallo aquí nunca debe impedir abrir un sobre.
 end;
 return new;
end$$;

-- Conciliación: repone en la tienda los premios vigentes que falten y libera solo los que el álbum confirma, uno por uno, que no entregó.
create or replace function private_sync.bonus_free_reconcile() returns jsonb language plpgsql security definer set search_path='' as $$
declare items jsonb; r jsonb; gone jsonb;
begin
 if not exists(select 1 from private_sync.bonus_free_cards where ended_at is null) and not exists(select 1 from private_sync.bonus_config where free_enabled) then return '{"skipped":true}';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'user',user_id,'expiresAt',(extract(epoch from expires_at)*1000)::bigint)),'[]') into items from private_sync.bonus_free_cards where ended_at is null;
 r:=private_sync.bonus_free_bridge('sync',items);
 if r is null then return '{"ok":false}';end if;
 -- Se vuelve a leer la tabla: una carta entregada mientras tanto no se toca.
 select jsonb_agg(d) into gone from jsonb_array_elements_text(r->'doubt') d where not exists(select 1 from private_sync.bonus_free_cards where id=d::uuid and ended_reason is distinct from 'expired');
 if gone is not null then r:=r||coalesce(private_sync.bonus_free_bridge('release',gone),'{"released":null}');end if;
 return r-'doubt';
end$$;
drop function if exists private_sync.bonus_designs(uuid);
revoke execute on function private_sync.bonus_progress(uuid,jsonb),private_sync.bonus_registered(uuid),private_sync.bonus_on_pack(),public.icmx_my_bonus(),private_sync.bonus_free_bridge(text,jsonb),private_sync.bonus_free_on_pack(),private_sync.bonus_free_reconcile() from public,anon,authenticated;
grant execute on function public.icmx_my_bonus() to authenticated;
commit;
