-- Checkout con reloj. Se aplica después de shop_live_hold_limit.sql. Se puede aplicar más de una vez.
-- 1) Las playeras se apartan 15 minutos al entrar al checkout; el pedido con tarjeta conserva ese mismo reloj.
-- 2) Transferencia o depósito: 2 horas y se liberan solas. Antes eran 24 horas más 24 de revisión.
-- 3) El administrador puede dar 24 horas más a un pedido por transferencia o depósito.
begin;
-- Sin el catálogo completo se rechazarían domicilios y se rompería la entrega local: mejor no aplicar nada.
do $guard$ begin
 if not shop_live.postal_catalog_ok() then raise exception 'Carga y comprueba el catálogo postal antes de aplicar este archivo.';end if;
end $guard$;
create table if not exists shop_live.checkout_holds(
 album_user_id uuid primary key,
 items jsonb,                       -- nulo: no hay nada apartado; el renglón queda para contar intentos
 expires_at timestamptz not null default now(),
 starts integer not null default 0 check(starts>=0),
 window_start timestamptz not null default now()
);
alter table shop_live.checkout_holds add column if not exists held_from timestamptz not null default now(); -- desde cuándo tiene apartado lo actual
alter table shop_live.checkout_holds enable row level security;
revoke all on shop_live.checkout_holds from public,anon,authenticated,service_role;

-- Una pieza (diseño + talla) que vence sin pago queda bloqueada para esa identidad hasta medianoche de México.
create table if not exists shop_live.expired_hold_items(
 album_user_id uuid not null,
 product_id text not null,
 size text not null,
 expiry_day date not null,
 primary key(album_user_id,product_id,size,expiry_day)
);
alter table shop_live.expired_hold_items enable row level security;
revoke all on shop_live.expired_hold_items from public,anon,authenticated,service_role;

-- Tiempo que una identidad tuvo apartada cada pieza y la soltó sin pagar, por día de México. Al juntar 2 horas ya no puede
-- volver a apartarla ese día: así cancelar justo antes de vencer no sirve para acapararla.
create table if not exists shop_live.held_item_time(
 album_user_id uuid not null,
 product_id text not null,
 size text not null,
 day date not null,
 held interval not null,
 primary key(album_user_id,product_id,size,day)
);
alter table shop_live.held_item_time enable row level security;
revoke all on shop_live.held_item_time from public,anon,authenticated,service_role;
create or replace function shop_live.mexico_day(p_at timestamptz) returns date language sql stable set search_path='' as $$select (p_at at time zone 'America/Mexico_City')::date$$;
create or replace function shop_live.remember_held_time(p_user uuid,p_items jsonb,p_from timestamptz,p_to timestamptz) returns void language sql set search_path='' as $$
 insert into shop_live.held_item_time as t(album_user_id,product_id,size,day,held)
 select distinct p_user,x->>'id',x->>'size',shop_live.mexico_day(now()),p_to-p_from
 from pg_catalog.jsonb_array_elements(p_items) x where p_user is not null and p_to>p_from
 on conflict(album_user_id,product_id,size,day) do update set held=t.held+excluded.held
$$;
create or replace function shop_live.remember_expired_items(p_user uuid,p_items jsonb,p_until timestamptz) returns void language sql set search_path='' as $$
 insert into shop_live.expired_hold_items(album_user_id,product_id,size,expiry_day)
 select p_user,x->>'id',x->>'size',shop_live.mexico_day(p_until)
 from pg_catalog.jsonb_array_elements(p_items) x
 where p_user is not null
 on conflict do nothing
$$;
create or replace function shop_live.check_expired_items(p_user uuid,p_items jsonb) returns void language plpgsql set search_path='' as $$
begin
 if exists(select 1 from shop_live.expired_hold_items e
 join pg_catalog.jsonb_array_elements(p_items) x on e.product_id=x->>'id' and e.size=x->>'size'
 where e.album_user_id=p_user and e.expiry_day=shop_live.mexico_day(now())) then
  raise exception 'Este apartado venció. Puedes volver mañana o escríbenos por WhatsApp y te ayudamos.';
 end if;
 if exists(select 1 from shop_live.held_item_time t
 join pg_catalog.jsonb_array_elements(p_items) x on t.product_id=x->>'id' and t.size=x->>'size'
 where t.album_user_id=p_user and t.day=shop_live.mexico_day(now()) and t.held>=interval '2 hours') then
  raise exception 'Ya apartaste esta playera por hoy. Puedes volver mañana o escríbenos por WhatsApp y te ayudamos.';
 end if;
end$$;
create or replace function shop_live.expired_items_order_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.status='pending' then perform shop_live.check_expired_items(new.album_user_id,new.items);end if;
 elsif old.status='pending' and new.status='expired' then
  perform shop_live.remember_expired_items(new.album_user_id,new.items,new.expires_at);
 -- Los que el administrador amplió a 24 horas no cuentan.
 elsif old.status='pending' and new.status='cancelled' and new.expires_at-new.created_at<=interval '3 hours' then
  perform shop_live.remember_held_time(new.album_user_id,new.items,new.created_at,least(now(),new.expires_at));
 end if;
 return new;
end$$;
revoke all on function shop_live.mexico_day(timestamptz),shop_live.remember_held_time(uuid,jsonb,timestamptz,timestamptz),shop_live.remember_expired_items(uuid,jsonb,timestamptz),shop_live.check_expired_items(uuid,jsonb),shop_live.expired_items_order_guard() from public,anon,authenticated,service_role;
drop trigger if exists expired_items_order_guard on shop_live.orders;
create trigger expired_items_order_guard before insert or update of status on shop_live.orders
 for each row execute function shop_live.expired_items_order_guard();

create or replace function shop_live.is_local_delivery(p_shipping jsonb,p_delivery jsonb) returns boolean language sql stable set search_path='' as $fn$
 select coalesce(p_shipping->>'rateId'='local' and (shop_live.postal_match(p_delivery->>'postalCode',p_delivery->>'city',p_delivery->>'state')->>'local')::boolean,false)
$fn$;

create or replace function shop_live.manual_grace() returns interval language sql immutable set search_path='' as $$select interval '0'$$;

-- Suelta lo apartado por una persona y devuelve su hora límite si seguía vigente. Quien llama ya tiene el candado de inventario.
create or replace function shop_live.release_hold(p_user uuid) returns timestamptz language plpgsql set search_path='' as $$
declare h shop_live.checkout_holds;
begin
 select * into h from shop_live.checkout_holds where album_user_id=p_user and items is not null for update;
 if not found then return null;end if;
 if h.expires_at<=now() then perform shop_live.remember_expired_items(p_user,h.items,h.expires_at);
 else perform shop_live.remember_held_time(p_user,h.items,h.held_from,now());end if;
 update shop_live.inventory i set reserved=i.reserved-(x->>'qty')::integer from pg_catalog.jsonb_array_elements(h.items) x where i.product_id=x->>'id' and i.size=x->>'size';
 update shop_live.checkout_holds set items=null where album_user_id=p_user;
 return case when h.expires_at>now() then h.expires_at end;
end$$;
revoke all on function shop_live.release_hold(uuid) from public,anon,authenticated;

create or replace function shop_live.expire_orders() returns void language plpgsql set search_path='' as $$
declare r shop_live.orders;x jsonb;u uuid;
begin
 for u in select album_user_id from shop_live.checkout_holds where items is not null and expires_at<=now() loop
  perform shop_live.release_hold(u);
 end loop;
 delete from shop_live.expired_hold_items where expiry_day<shop_live.mexico_day(now())-1;
 delete from shop_live.held_item_time where day<shop_live.mexico_day(now())-1;
 delete from shop_live.checkout_holds where items is null and window_start<now()-interval '1 day';
 for r in select * from shop_live.orders o where o.status='pending' and not shop_live.order_alive(o) loop
  for x in select value from pg_catalog.jsonb_array_elements(r.items) loop
   update shop_live.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_live.orders set status='expired',updated_at=now() where id=r.id;
 end loop;
end$$;

-- Aparta el carrito al entrar al checkout. Cambiar el carrito no reinicia el reloj mientras siga vigente.
create or replace function public.icmx_live_shop_hold_start(p_user uuid,p_items jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb;normalized jsonb;asked bigint;held bigint;n bigint;until_at timestamptz;h shop_live.checkout_holds;
begin
 if p_user is null then raise exception 'Identidad requerida' using errcode='42501';end if;
 if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido';end if;
 if pg_catalog.jsonb_array_length(p_items) not between 1 and 116 then raise exception 'Carrito inválido';end if;
 for x in select value from pg_catalog.jsonb_array_elements(p_items) loop
  if pg_catalog.jsonb_typeof(x)<>'object' or coalesce(x->>'id','')='' or coalesce(x->>'size','') not in ('S','M','L','XL') or coalesce(x->>'qty','') !~ '^[1-9][0-9]?$' then raise exception 'Cantidad o talla inválida';end if;
 end loop;
 if not shop_live.can_buy(p_user) then raise exception 'La tienda aún no está abierta.';end if;
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'size',size,'qty',qty) order by id,size),sum(qty) into normalized,asked
 from (select value->>'id' id,value->>'size' size,sum((value->>'qty')::int)::int qty from pg_catalog.jsonb_array_elements(p_items) group by 1,2) q;
 if asked>5 then raise exception 'Máximo 5 playeras por pedido.';end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 perform shop_live.check_expired_items(p_user,normalized);
 select coalesce(sum((i->>'qty')::integer),0) into held from shop_live.orders o cross join lateral pg_catalog.jsonb_array_elements(o.items) i where o.album_user_id=p_user and o.status='pending';
 if held+asked>5 then raise exception 'Puedes apartar hasta 5 playeras sin pagar. Paga o cancela tu pedido pendiente.';end if;
 until_at:=shop_live.release_hold(p_user);
 select * into h from shop_live.checkout_holds where album_user_id=p_user for update;
 if until_at is null then
  if found and h.window_start>now()-interval '1 day' and h.starts>=10 then raise exception 'Demasiados intentos por hoy. Escríbenos por WhatsApp y te ayudamos.';end if;
  until_at:=now()+interval '15 minutes';
  insert into shop_live.checkout_holds(album_user_id,starts) values(p_user,1)
  on conflict(album_user_id) do update set starts=case when shop_live.checkout_holds.window_start>now()-interval '1 day' then shop_live.checkout_holds.starts+1 else 1 end,
   window_start=case when shop_live.checkout_holds.window_start>now()-interval '1 day' then shop_live.checkout_holds.window_start else now() end;
 end if;
 for x in select value from pg_catalog.jsonb_array_elements(normalized) loop
  update shop_live.inventory i set reserved=i.reserved+(x->>'qty')::integer from shop_live.products p
   where p.id=i.product_id and p.active and i.product_id=x->>'id' and i.size=x->>'size' and i.on_hand-i.reserved>=(x->>'qty')::integer;
  if not found then raise exception 'Inventario cambió: revisa tu carrito';end if;
 end loop;
 -- Las piezas de los premios vigentes siguen protegidas; el premio propio no se cuenta dos veces.
 n:=shop_live.free_outstanding((select id from shop_live.free_prizes where album_user_id=p_user and expires_at>now() order by expires_at desc limit 1));
 if n>0 and shop_live.free_units()<n then raise exception 'Inventario cambió: revisa tu carrito';end if;
 update shop_live.checkout_holds set items=normalized,expires_at=until_at,held_from=now() where album_user_id=p_user;
 return pg_catalog.jsonb_build_object('items',normalized,'remaining',greatest(0,(extract(epoch from until_at-clock_timestamp())*1000)::bigint));
end$$;
create or replace function public.icmx_live_shop_hold_release(p_user uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_user is null then raise exception 'Identidad requerida' using errcode='42501';end if;
 perform shop_live.lock_inventory();perform shop_live.release_hold(p_user);return '{"released":true}'::jsonb;
end$$;
revoke all on function public.icmx_live_shop_hold_start(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.icmx_live_shop_hold_release(uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_hold_start(uuid,jsonb) to service_role;
grant execute on function public.icmx_live_shop_hold_release(uuid) to service_role;

-- Administrador: 24 horas más, contadas desde ahora.
create or replace function public.icmx_live_shop_extend_manual(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;
begin
 perform shop_live.require_admin();perform shop_live.lock_inventory();perform shop_live.expire_orders();
 update shop_live.orders set expires_at=now()+interval '24 hours',updated_at=now() where id=p_id and method in ('transfer','deposit') and status='pending' returning * into o;
 if not found then raise exception 'Este apartado ya terminó. Si ya pagó, usa «Sí llegó el pago».';end if;
 return shop_live.order_json(o);
end$$;
revoke all on function public.icmx_live_shop_extend_manual(uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_extend_manual(uuid) to authenticated;

-- Igual a la función vigente, con tres cambios: hold_until, release_hold y el plazo de cada método.
CREATE OR REPLACE FUNCTION public.icmx_live_shop_buyer_place(p_user uuid, request_id uuid, p_method text, p_items jsonb, expected_subtotal integer, p_shipping_cost integer, p_shipping jsonb, p_delivery jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_live.orders; inserted shop_live.orders; hold_until timestamptz;
begin
 if p_user is null then raise exception 'Identidad del álbum inválida' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<0 or (p_shipping_cost=0) is distinct from shop_live.no_shipping_charge(p_shipping,p_delivery) or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'quoteId' is null or p_shipping->>'rateId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
 if request_id is null or p_method is null or p_method not in ('card','transfer','deposit') or expected_subtotal is null or expected_subtotal not between 1 and 100000000 then raise exception 'Pedido inválido';end if;
 if p_method in ('transfer','deposit') and not exists(select 1 from shop_live.manual_payment_config where singleton) then raise exception 'Pago manual no configurado';end if;
 if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido';end if;
 if pg_catalog.jsonb_array_length(p_items) not between 1 and 116 then raise exception 'Carrito inválido';end if;
 for x in select value from pg_catalog.jsonb_array_elements(p_items) loop
  if pg_catalog.jsonb_typeof(x)<>'object' or coalesce(x->>'id','')='' or coalesce(x->>'size','') not in ('S','M','L','XL') or coalesce(x->>'qty','') !~ '^[1-9][0-9]?$' then raise exception 'Cantidad o talla inválida';end if;
 end loop;
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'size',size,'qty',qty) order by id,size) into normalized
 from (select value->>'id' id,value->>'size' size,sum((value->>'qty')::int)::int qty from pg_catalog.jsonb_array_elements(p_items) group by 1,2) n;
 fingerprint_value:=pg_catalog.jsonb_build_array(p_method,normalized,expected_subtotal);
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into old from shop_live.orders where id=request_id;
 if found then
  if old.album_user_id is distinct from p_user or old.fingerprint is distinct from fingerprint_value or old.shipping_cost<>p_shipping_cost or old.shipping_details is distinct from p_shipping or old.delivery is distinct from p_delivery then raise exception 'Identificador ya utilizado';end if;
  return shop_live.order_json(old);
 end if;
 -- In private QA, a new manual checkout replaces only an unpaid card reservation.
 -- Incoming payment is never touched; this is atomic with the new reservation.
 if not shop_live.is_open() and p_method in ('transfer','deposit') then
  for old in select * from shop_live.orders where album_user_id=p_user and method='card' and status='pending' and mp_state is null and mp_order_id is null loop
   perform public.icmx_live_shop_cancel_unpaid_card(p_user,old.id);
  end loop;
 end if;
 if (select count(*) from shop_live.orders where album_user_id=p_user and status='pending' and (mp_state is not null or expires_at>now()))>=2 then raise exception 'Tienes pedidos pendientes. Consulta su estado antes de crear otro.';end if;
 if (select count(*) from shop_live.orders where album_user_id=p_user and created_at>now()-interval '24 hours')>=10 then raise exception 'Límite temporal de pedidos.';end if;
 if (select sum((value->>'qty')::int) from jsonb_array_elements(normalized))>20 then raise exception 'Cantidad inválida';end if;
 -- Lo apartado al entrar al checkout pasa a este pedido. Si algo falla después, todo se deshace y sigue apartado.
 hold_until:=shop_live.release_hold(p_user);
 for x in select value from pg_catalog.jsonb_array_elements(normalized) loop
  select p.name,coalesce(p.offer_price,p.price) price,i.on_hand-i.reserved available into rec from shop_live.products p join shop_live.inventory i on i.product_id=p.id where p.id=x->>'id' and i.size=x->>'size' and p.active;
  if not found or (x->>'qty')::int>99 or rec.available<(x->>'qty')::int then raise exception 'Inventario cambió: revisa tu carrito';end if;
  total:=total+rec.price::bigint*(x->>'qty')::int;
  lines:=lines||pg_catalog.jsonb_build_array(x||pg_catalog.jsonb_build_object('name',rec.name,'unitPrice',rec.price));
 end loop;
 if total<>expected_subtotal then raise exception 'El precio cambió: revisa tu carrito';end if;
 for x in select value from pg_catalog.jsonb_array_elements(lines) loop
  update shop_live.inventory set reserved=reserved+(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
 end loop;
 insert into shop_live.orders(id,album_user_id,method,items,subtotal,fingerprint,expires_at,shipping_cost,shipping_details,delivery)
 values(request_id,p_user,p_method,lines,total::int,fingerprint_value,case when p_method='card' then coalesce(hold_until,now()+interval '15 minutes') else now()+interval '2 hours' end,p_shipping_cost,p_shipping,p_delivery)
 returning * into inserted;
 return shop_live.order_json(inserted);
end$function$;
commit;
-- Reversa: soltar los apartados vigentes con shop_live.release_hold, reinstalar expire_orders, manual_grace e icmx_live_shop_buyer_place
-- desde qa/entorno-pruebas/sql/tienda/, y después borrar las tres funciones nuevas y shop_live.checkout_holds.
