-- PROYECTO DE LA TIENDA. PENDIENTE DE AUTORIZACIÓN DE JOS. Requiere shop_live_free_shirt.sql y shop_live_late_transfer.sql.
-- La tienda conoce las Playeras gratis vigentes y siempre conserva una pieza por cada una (sin fijar diseño ni talla).
begin;
create table if not exists shop_live.free_prizes(
 id uuid primary key, -- mismo id de la carta en el álbum
 album_user_id uuid not null,
 expires_at timestamptz not null,
 registered_at timestamptz not null default now()
);
alter table shop_live.free_prizes enable row level security;
revoke all on shop_live.free_prizes from public,anon,authenticated,service_role;

create or replace function shop_live.free_units() returns bigint language sql stable set search_path='' as $$
 select coalesce(sum(i.on_hand-i.reserved),0) from shop_live.inventory i join shop_live.products p on p.id=i.product_id where p.active
$$;
-- Premios que aún necesitan pieza. Uno con pedido vivo o pagado ya la tiene apartada en ese pedido: no se cuenta dos veces.
create or replace function shop_live.free_outstanding(p_except uuid default null) returns bigint language sql stable set search_path='' as $$
 select count(*) from shop_live.free_prizes f where f.expires_at>now() and f.id is distinct from p_except
 and not exists(select 1 from shop_live.orders o where o.bonus_id=f.id and (o.status in ('confirmed','shipped') or shop_live.order_alive(o)))
$$;
create or replace function shop_live.guard_free_prizes() returns trigger language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 n:=shop_live.free_outstanding(coalesce(new.bonus_id,nullif(current_setting('shop_live.free_prize',true),'')::uuid));
 if n>0 and shop_live.free_units()<n then raise exception 'Inventario cambió: revisa tu carrito';end if;
 return null;
end$$;
drop trigger if exists guard_free_prizes_new on shop_live.orders;
create trigger guard_free_prizes_new after insert on shop_live.orders for each row execute function shop_live.guard_free_prizes();
drop trigger if exists guard_free_prizes_late on shop_live.orders;
create trigger guard_free_prizes_late after update of status on shop_live.orders for each row when (old.status in ('expired','cancelled') and new.status='confirmed') execute function shop_live.guard_free_prizes();

-- Puente privado con el álbum (misma llave que las BONUS).
-- register: aparta una pieza o responde sin existencias. sync: repone los que falten y pregunta por los dudosos.
-- release: borra solo ids que el álbum confirmó uno por uno que no existen.
create or replace function public.icmx_live_free_prize(p_key text,p_action text,p_items jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare k text; x jsonb; doubt jsonb; n integer;
begin
 select decrypted_secret into k from vault.decrypted_secrets where name='ICMX_BONUS_BRIDGE_KEY' limit 1;
 if k is null or length(k)<64 or p_key is distinct from k or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>100 then
  raise exception 'Acceso interno requerido' using errcode='42501';
 end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 if p_action='register' then
  x:=p_items->0;
  if exists(select 1 from shop_live.free_prizes where id=(x->>'id')::uuid) then return '{"ok":true}';end if;
  if shop_live.free_units()<=shop_live.free_outstanding() then return '{"ok":false,"reason":"stock"}';end if;
  insert into shop_live.free_prizes(id,album_user_id,expires_at) values((x->>'id')::uuid,(x->>'user')::uuid,to_timestamp((x->>'expiresAt')::bigint/1000.0));
  return '{"ok":true}';
 elsif p_action='sync' then
  insert into shop_live.free_prizes(id,album_user_id,expires_at)
   select (v->>'id')::uuid,(v->>'user')::uuid,to_timestamp((v->>'expiresAt')::bigint/1000.0) from jsonb_array_elements(p_items) v on conflict(id) do nothing;
  get diagnostics n=row_count;
  select coalesce(jsonb_agg(f.id),'[]') into doubt from shop_live.free_prizes f where f.registered_at<now()-interval '10 minutes'
   and not exists(select 1 from jsonb_array_elements(p_items) v where (v->>'id')::uuid=f.id)
   and not exists(select 1 from shop_live.orders o where o.bonus_id=f.id and o.status in ('pending','confirmed','shipped'));
  return jsonb_build_object('ok',true,'restored',n,'doubt',doubt);
 elsif p_action='release' then
  delete from shop_live.free_prizes f using jsonb_array_elements_text(p_items) v where f.id=v::uuid and f.registered_at<now()-interval '10 minutes'
   and not exists(select 1 from shop_live.orders o where o.bonus_id=f.id and o.status in ('pending','confirmed','shipped'));
  get diagnostics n=row_count;
  return jsonb_build_object('ok',true,'released',n);
 end if;
 raise exception 'Acción inválida';
end$$;

-- Una por persona: además de la cuenta, se comparan teléfono y correo (sin puntos ni «+etiqueta» en Gmail).
create or replace function shop_live.person_phone(d jsonb) returns text language sql immutable set search_path='' as $$select nullif(right(regexp_replace(coalesce(d->>'phone',''),'\D','','g'),10),'')$$;
create or replace function shop_live.person_email(d jsonb) returns text language sql immutable set search_path='' as $$
 select nullif(case when split_part(e,'@',2) in ('gmail.com','googlemail.com') then replace(split_part(split_part(e,'@',1),'+',1),'.','')||'@gmail.com' else split_part(split_part(e,'@',1),'+',1)||'@'||split_part(e,'@',2) end,'@') from (select lower(btrim(coalesce(d->>'email',''))) e) q
$$;
create or replace function shop_live.person_address(d jsonb) returns text language sql immutable set search_path='' as $$
 select regexp_replace(translate(lower(coalesce(d->>'postalCode','')||'|'||coalesce(d->>'street','')||'|'||coalesce(d->>'number','')),'áéíóúüñ','aeiouun'),'[^a-z0-9|]','','g')
$$;
revoke execute on function shop_live.free_units(),shop_live.free_outstanding(uuid),shop_live.guard_free_prizes(),shop_live.person_phone(jsonb),shop_live.person_email(jsonb),shop_live.person_address(jsonb) from public,anon,authenticated;
revoke execute on function public.icmx_live_free_prize(text,text,jsonb) from public,authenticated;
grant execute on function public.icmx_live_free_prize(text,text,jsonb) to anon; -- como el puente de BONUS: sin la llave no hace nada

create or replace function public.icmx_live_shop_buyer_place_free(p_user uuid,request_id uuid,p_method text,p_items jsonb,expected_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb,p_bonus_id uuid,p_expires_at_ms bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare st text; o shop_live.orders; d integer;
begin
 if p_bonus_id is null or p_user is null then raise exception 'Carta inválida';end if;
 if coalesce(p_shipping_cost,0)<=0 then raise exception 'Cotiza el envío.';end if;
 perform shop_live.lock_inventory();
 perform shop_live.expire_orders();
 if p_expires_at_ms is null or p_expires_at_ms<=(extract(epoch from clock_timestamp())*1000)::bigint then raise exception 'Tu carta de descuento ya no está vigente.';end if;
 st:=shop_live.bonus_state_v25(p_bonus_id);
 if st in ('replaced','used') then raise exception 'Tu carta de descuento ya no está vigente.';end if;
 if st='reserved' and not exists(select 1 from shop_live.orders where id=request_id and album_user_id=p_user and bonus_id=p_bonus_id and status='pending') then raise exception 'Tu carta ya está en uso en otro pedido.';end if;
 if exists(select 1 from shop_live.orders where album_user_id=p_user and bonus_id is not null and status='pending' and id<>request_id) then raise exception 'Tienes una carta reservada en otro pedido.';end if;
 -- Máximo una playera gratis por persona, para siempre.
 if exists(select 1 from shop_live.orders where album_user_id=p_user and coupon_pct=100 and status in ('confirmed','shipped')) then raise exception 'Tu carta de descuento ya no está vigente.';end if;
 if exists(select 1 from shop_live.orders x where x.coupon_pct=100 and x.id<>request_id and x.album_user_id is distinct from p_user and x.status in ('pending','confirmed','shipped')
  and (shop_live.person_phone(x.delivery)=shop_live.person_phone(p_delivery) or shop_live.person_email(x.delivery)=shop_live.person_email(p_delivery))) then raise exception 'La Playera gratis es una por persona.';end if;
 -- El álbum ya validó la carta: si el registro se perdió, el ganador no pierde su premio.
 insert into shop_live.free_prizes(id,album_user_id,expires_at) values(p_bonus_id,p_user,to_timestamp(p_expires_at_ms/1000.0)) on conflict(id) do nothing;
 perform set_config('shop_live.free_prize',p_bonus_id::text,true);
 perform public.icmx_live_shop_buyer_place(p_user,request_id,p_method,p_items,expected_subtotal,p_shipping_cost,p_shipping,p_delivery);
 perform set_config('shop_live.free_prize','',true);
 select * into strict o from shop_live.orders where id=request_id and album_user_id=p_user for update;
 if o.bonus_id is not null then
  if o.bonus_id<>p_bonus_id then raise exception 'Identificador ya utilizado';end if;
  return shop_live.order_json(o);
 end if;
 if o.status<>'pending' or o.mp_state is not null or o.updated_at<now() then raise exception 'Identificador ya utilizado';end if;
 select max((x->>'unitPrice')::integer) into d from pg_catalog.jsonb_array_elements(o.items) x;
 if d is null or d<=0 or d>o.subtotal then raise exception 'Carta inválida';end if;
 begin
  update shop_live.orders set bonus_id=p_bonus_id,coupon_pct=100,discount=d,subtotal=subtotal-d where id=o.id returning * into o;
 exception when unique_violation then raise exception 'Tu carta ya está en uso en otro pedido.';end;
 return shop_live.order_json(o);
end$$;

-- Mismo domicilio que otra Gratis: no se bloquea (puede ser familia); el administrador lo ve antes de enviar.
create or replace function shop_live.admin_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare products jsonb;orders jsonb;
begin
 perform shop_live.require_admin();products:=shop_live.catalog(true);
 select coalesce(pg_catalog.jsonb_agg(shop_live.order_json(o)||pg_catalog.jsonb_build_object('archivedAt',
   case when o.status in ('shipped','cancelled','expired') then (extract(epoch from a.archived_at)*1000)::bigint end,
   'sameAddressPrize',o.coupon_pct is not distinct from 100 and exists(select 1 from shop_live.orders x where x.coupon_pct=100 and x.id<>o.id and x.status in ('pending','confirmed','shipped') and shop_live.person_address(x.delivery)=shop_live.person_address(o.delivery))) order by o.created_at desc),'[]'::jsonb)
  into orders from shop_live.orders o left join shop_live.order_archive a on a.order_id=o.id;
 return pg_catalog.jsonb_build_object('products',products,'orders',orders,'salesEnabled',shop_live.is_open());
end$$;
commit;
