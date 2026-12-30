-- PROYECTO DE LA TIENDA. PENDIENTE DE AUTORIZACIÓN DE JOS. Aditivo; se puede aplicar dos veces.
-- Transferencia o depósito: el cliente tiene 24 horas para pagar (expires_at no cambia) y la pieza se
-- conserva 24 horas más para que el administrador revise: 48 en total (Jos, 23 dic). Después se libera y un pago hecho a tiempo
-- todavía se puede confirmar si quedan piezas.
begin;
create or replace function shop_live.manual_grace() returns interval language sql immutable set search_path='' as $$select interval '24 hours'$$;
-- Un pedido sigue vivo mientras todavía pueda confirmarse su pago.
create or replace function shop_live.order_alive(o shop_live.orders) returns boolean language sql stable set search_path='' as $$
 select o.status='pending' and (o.mp_state is not null or o.expires_at+case when o.method='card' then interval '0' else shop_live.manual_grace() end>now())
$$;
revoke execute on function shop_live.manual_grace(),shop_live.order_alive(shop_live.orders) from public,anon,authenticated;

create or replace function shop_live.expire_orders() returns void language plpgsql set search_path='' as $$
declare r shop_live.orders;x jsonb;
begin
 for r in select * from shop_live.orders o where o.status='pending' and not shop_live.order_alive(o) loop
  for x in select value from pg_catalog.jsonb_array_elements(r.items) loop
   update shop_live.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_live.orders set status='expired',updated_at=now() where id=r.id;
 end loop;
end$$;

create or replace function shop_live.bonus_state_v25(p_id uuid) returns text language sql stable set search_path='' as $$
 select case
 when exists(select 1 from shop_live.bonus_retirements_v25 where old_id=p_id) then 'replaced'
 when exists(select 1 from shop_live.orders where bonus_id=p_id and status in ('confirmed','shipped')) then 'used'
 when exists(select 1 from shop_live.orders o where o.bonus_id=p_id and shop_live.order_alive(o)) then 'reserved'
 else 'free' end
$$;

-- «awaitingReview»: ya no debe pagar, pero si pagó a tiempo su pedido sigue apartado.
create or replace function shop_live.order_json(o shop_live.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,'discount',o.discount,'couponPct',o.coupon_pct,
 'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,'shipping',o.shipping_details,'delivery',o.delivery,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,
 'manualConfirmedAt',(extract(epoch from o.manual_confirmed_at)*1000)::bigint,'manualReference',o.manual_reference,'mpState',o.mp_state,'mpOrderId',o.mp_order_id,'trackingNumber',o.tracking_number,'trackingCarrier',o.tracking_carrier,'shippedAt',(extract(epoch from o.shipped_at)*1000)::bigint,
 'awaitingReview',o.method<>'card' and o.expires_at<=now() and shop_live.order_alive(o))
$$;

create or replace function public.icmx_live_shop_my_orders_v25(p_user uuid,p_offset integer default 0) returns jsonb language sql stable set search_path='' as $$
select coalesce(jsonb_agg(q.obj order by q.created_at desc,q.id desc),'[]'::jsonb) from (
 select jsonb_build_object('id',o.id,'method',o.method,
 'status',case when o.status='pending' and not shop_live.order_alive(o) then 'expired' else o.status end,
 'items',o.items,'subtotal',o.subtotal,'discount',o.discount,'couponPct',o.coupon_pct,'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,
 'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,'mpState',o.mp_state,
 'awaitingReview',o.method<>'card' and o.expires_at<=now() and shop_live.order_alive(o),
 'trackingCarrier',coalesce(o.tracking_carrier,o.shipping_details->>'carrier'),'trackingNumber',o.tracking_number) obj,o.created_at,o.id
 from shop_live.orders o where p_user is not null and o.album_user_id=p_user
 order by o.created_at desc,o.id desc limit 20 offset least(greatest(coalesce(p_offset,0),0),10000)) q
$$;

-- Pasado el plazo ya no se muestran los datos para pagar.
create or replace function public.icmx_live_shop_manual_status(p_user uuid,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; c shop_live.manual_payment_config; result jsonb;
begin
 if p_user is null then raise exception 'Identidad requerida';end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id and album_user_id=p_user and method in ('transfer','deposit');
 if not found then raise exception 'Pedido no encontrado' using errcode='42501';end if;
 result:=shop_live.order_json(o)-'delivery'-'manualReference';
 if o.status='pending' and o.expires_at>now() then
  select * into strict c from shop_live.manual_payment_config where singleton;
  result:=result||jsonb_build_object('bankInstructions',jsonb_build_object('bank',c.bank,'beneficiary',c.beneficiary,'account',c.account_number,'clabe',c.clabe));
 end if;
 return result;
end$$;

-- El comprador libera su propia reserva si no pagó (podría querer otra forma de pago).
create or replace function public.icmx_live_shop_cancel_unpaid_manual(p_user uuid,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;x jsonb;
begin
 if p_user is null then raise exception 'Identidad requerida';end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id and album_user_id=p_user and method in ('transfer','deposit');
 if not found then raise exception 'Pedido no encontrado' using errcode='42501';end if;
 if o.status not in ('pending','cancelled','expired') then raise exception 'Este pedido ya no se puede cancelar.';end if;
 if o.status='pending' then
  for x in select value from jsonb_array_elements(o.items) loop
   update shop_live.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_live.orders set status='cancelled',updated_at=now() where id=p_id returning * into o;
 end if;
 return shop_live.order_json(o)-'delivery'-'manualReference';
end$$;
revoke execute on function public.icmx_live_shop_cancel_unpaid_manual(uuid,uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_cancel_unpaid_manual(uuid,uuid) to service_role;

-- El administrador también puede recuperar un pedido vencido o cancelado si el pago llegó y todavía hay piezas.
create or replace function public.icmx_live_shop_manual_review(p_id uuid,p_status text,p_reference text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;x jsonb;late boolean;
begin
 perform shop_live.require_admin();perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id and method in ('transfer','deposit');
 if not found then raise exception 'Pedido manual no encontrado';end if;
 if p_status not in ('confirmed','cancelled') or p_status is null then raise exception 'Estado inválido';end if;
 p_reference:=btrim(coalesce(p_reference,''));
 if o.status=p_status then
  if p_status='confirmed' and o.manual_reference is distinct from p_reference then raise exception 'El pago ya fue confirmado con otra referencia';end if;
  return shop_live.order_json(o);
 end if;
 late:=o.status in ('expired','cancelled') and p_status='confirmed';
 if o.status<>'pending' and not late then raise exception 'La reserva ya no está pendiente. Revisa el pago antes de tomar otra acción.';end if;
 if p_status='confirmed' and (length(p_reference) not between 3 and 100 or p_reference !~ '^[A-Za-z0-9 ._/-]+$') then raise exception 'Captura la referencia del movimiento bancario.';end if;
 if late and o.bonus_id is not null and exists(select 1 from shop_live.orders where bonus_id=o.bonus_id and id<>o.id and status in ('pending','confirmed','shipped')) then
  raise exception 'La carta de este pedido ya se usó en otro. Contacta al cliente antes de continuar.';
 end if;
 for x in select value from jsonb_array_elements(o.items) loop
  update shop_live.inventory set reserved=reserved-case when late then 0 else (x->>'qty')::int end,on_hand=on_hand-case when p_status='confirmed' then (x->>'qty')::int else 0 end
   where product_id=x->>'id' and size=x->>'size' and (not late or on_hand-reserved>=(x->>'qty')::int);
  if late and not found then raise exception 'Ya no hay piezas para este pedido. Contacta al cliente para cambiarlo o devolverle su pago.';end if;
 end loop;
 update shop_live.orders set status=p_status,updated_at=now(),manual_confirmed_at=case when p_status='confirmed' then now() end,manual_confirmed_by=case when p_status='confirmed' then auth.uid() end,manual_reference=case when p_status='confirmed' then p_reference end where id=p_id returning * into o;
 return shop_live.order_json(o);
end$$;

-- Igual que la vigente (shop_live_private_switch_manual.sql). Único cambio: el límite de 2 pendientes no cuenta los que solo esperan revisión.
create or replace function public.icmx_live_shop_buyer_place(p_user uuid,request_id uuid,p_method text,p_items jsonb,expected_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_live.orders; inserted shop_live.orders;
begin
 if p_user is null then raise exception 'Identidad del álbum inválida' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<=0 or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'quoteId' is null or p_shipping->>'rateId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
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
 values(request_id,p_user,p_method,lines,total::int,fingerprint_value,now()+case when p_method='card' then interval '15 minutes' else interval '24 hours' end,p_shipping_cost,p_shipping,p_delivery)
 returning * into inserted;
 return shop_live.order_json(inserted);
end$$;
commit;
