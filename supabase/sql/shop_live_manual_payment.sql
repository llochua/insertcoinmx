begin;
-- Manual methods: pending stock reservation, admin-only verified receipt, no payment provider or automatic charge.
alter table shop_live.orders drop constraint orders_method_check;
alter table shop_live.orders add constraint orders_method_check check (method in ('card','transfer','deposit')),
 add column manual_confirmed_at timestamptz,
 add column manual_confirmed_by uuid,
 add column manual_reference text;
create unique index shop_live_unique_manual_reference on shop_live.orders(lower(manual_reference)) where manual_reference is not null;
create table shop_live.manual_payment_config(singleton boolean primary key default true check(singleton), bank text not null, beneficiary text not null, account_number text not null, clabe text not null check(clabe ~ '^[0-9]{18}$'));
alter table shop_live.manual_payment_config enable row level security;
revoke all on shop_live.manual_payment_config from public,anon,authenticated;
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
 if (select count(*) from shop_live.orders where album_user_id=p_user and status='pending')>=2 then raise exception 'Tienes pedidos pendientes. Consulta su estado antes de crear otro.';end if;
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
create or replace function shop_live.enforce_sales_gate() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or (tg_op='UPDATE' and old.mp_state is null and new.mp_state='sending') then
  if not shop_live.can_buy(new.album_user_id) then raise exception 'La tienda aún no está abierta.';end if;
  if new.album_user_id is null or new.method not in ('card','transfer','deposit') or new.shipping_cost<=0 or new.delivery is null or new.shipping_details is null then raise exception 'Pedido sin cuenta registrada o sin envío válido.';end if;
  if not shop_live.is_open() then
   if (select coalesce(sum((x->>'qty')::integer),0) from jsonb_array_elements(new.items) x)<>1 then raise exception 'La validación privada permite una sola playera.';end if;
   if exists(select 1 from shop_live.orders where album_user_id=new.album_user_id and id<>new.id and status in ('pending','confirmed','shipped')) then raise exception 'Ya existe una compra de validación. Consulta ese pedido.';end if;
  end if;
 end if;
 return new;
end$$;
create or replace function shop_live.order_json(o shop_live.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,
 'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,'shipping',o.shipping_details,'delivery',o.delivery,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,
 'manualConfirmedAt',(extract(epoch from o.manual_confirmed_at)*1000)::bigint,'manualReference',o.manual_reference,'mpState',o.mp_state,'mpOrderId',o.mp_order_id,'trackingNumber',o.tracking_number,'trackingCarrier',o.tracking_carrier,'shippedAt',(extract(epoch from o.shipped_at)*1000)::bigint)
$$;
create or replace function shop_live.record_shipment(p_id uuid,p_carrier text,p_tracking text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;
begin
 perform shop_live.require_admin();perform shop_live.lock_inventory();
 select * into o from shop_live.orders where id=p_id;
 if not found or (case when o.method='card' then o.mp_state is distinct from 'approved' else o.manual_confirmed_at is null end) or o.status not in ('confirmed','shipped') then raise exception 'El pedido debe estar pagado.';end if;
 p_carrier:=btrim(p_carrier);p_tracking:=btrim(p_tracking);
 if length(coalesce(p_carrier,'')) not between 2 and 80 or length(coalesce(p_tracking,'')) not between 5 and 100 or p_tracking !~ '^[A-Za-z0-9 -]+$' then raise exception 'Completa paquetería y número de rastreo.';end if;
 if o.status='shipped' then
  if o.tracking_number=p_tracking and o.tracking_carrier=p_carrier then return shop_live.order_json(o);end if;
  raise exception 'El pedido ya tiene un envío registrado.';
 end if;
 update shop_live.orders set status='shipped',tracking_number=p_tracking,tracking_carrier=p_carrier,shipped_at=now(),updated_at=now() where id=p_id returning * into o;
 return shop_live.order_json(o);
end$$;
create function public.icmx_live_shop_manual_status(p_user uuid,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; c shop_live.manual_payment_config; result jsonb;
begin
 if p_user is null then raise exception 'Identidad requerida';end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id and album_user_id=p_user and method in ('transfer','deposit');
 if not found then raise exception 'Pedido no encontrado' using errcode='42501';end if;
 result:=shop_live.order_json(o)-'delivery'-'manualReference';
 if o.status='pending' then
  select * into strict c from shop_live.manual_payment_config where singleton;
  result:=result||jsonb_build_object('bankInstructions',jsonb_build_object('bank',c.bank,'beneficiary',c.beneficiary,'account',c.account_number,'clabe',c.clabe));
 end if;
 return result;
end$$;
revoke execute on function public.icmx_live_shop_manual_status(uuid,uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_manual_status(uuid,uuid) to service_role;
create function public.icmx_live_shop_manual_review(p_id uuid,p_status text,p_reference text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;x jsonb;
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
 if o.status<>'pending' then raise exception 'La reserva ya no está pendiente. Revisa el pago antes de tomar otra acción.';end if;
 if p_status='confirmed' and (length(p_reference) not between 3 and 100 or p_reference !~ '^[A-Za-z0-9 ._/-]+$') then raise exception 'Captura la referencia del movimiento bancario.';end if;
 for x in select value from jsonb_array_elements(o.items) loop
  update shop_live.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_status='confirmed' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
 end loop;
 update shop_live.orders set status=p_status,updated_at=now(),manual_confirmed_at=case when p_status='confirmed' then now() end,manual_confirmed_by=case when p_status='confirmed' then auth.uid() end,manual_reference=case when p_status='confirmed' then p_reference end where id=p_id returning * into o;
 return shop_live.order_json(o);
end$$;
revoke execute on function public.icmx_live_shop_manual_review(uuid,text,text) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_manual_review(uuid,text,text) to authenticated;
commit;
