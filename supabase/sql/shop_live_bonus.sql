-- PROYECTO DE LA TIENDA. Descuento de una carta en UNA playera por pedido. Aditivo.
begin;
alter table shop_live.orders add column if not exists discount integer not null default 0 check(discount>=0), add column if not exists bonus_id uuid, add column if not exists coupon_pct integer check(coupon_pct in (20,30,40));
-- Una carta solo puede estar en un pedido vivo. Si vence o se cancela, vuelve a quedar libre sola.
create unique index if not exists one_live_order_per_bonus on shop_live.orders(bonus_id) where bonus_id is not null and status in ('pending','confirmed','shipped');
grant select (discount,coupon_pct) on shop_live.orders to service_role;
create or replace function public.icmx_live_bonus_used(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from shop_live.orders where bonus_id=p_id and status in ('confirmed','shipped'))$$;
revoke execute on function public.icmx_live_bonus_used(uuid) from public;
grant execute on function public.icmx_live_bonus_used(uuid) to anon,authenticated,service_role;
create or replace function public.icmx_live_bonus_state(p_id uuid) returns text language sql stable security definer set search_path='' as $$select case when status='pending' then 'reserved' else 'used' end from shop_live.orders where bonus_id=p_id and status in ('pending','confirmed','shipped')$$;
revoke execute on function public.icmx_live_bonus_state(uuid) from public,anon,authenticated;grant execute on function public.icmx_live_bonus_state(uuid) to service_role;

create or replace function shop_live.order_json(o shop_live.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,'discount',o.discount,'couponPct',o.coupon_pct,
 'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,'shipping',o.shipping_details,'delivery',o.delivery,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,
 'manualConfirmedAt',(extract(epoch from o.manual_confirmed_at)*1000)::bigint,'manualReference',o.manual_reference,'mpState',o.mp_state,'mpOrderId',o.mp_order_id,'trackingNumber',o.tracking_number,'trackingCarrier',o.tracking_carrier,'shippedAt',(extract(epoch from o.shipped_at)*1000)::bigint)
$$;
-- Misma compra de siempre; el descuento se aplica en la misma transacción sobre la playera de mayor precio.
create or replace function public.icmx_live_shop_buyer_place_bonus(p_user uuid,request_id uuid,p_method text,p_items jsonb,expected_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb,p_bonus_id uuid,p_pct integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; d integer;
begin
 if p_bonus_id is null or p_pct is null or p_pct not in (20,30,40) then raise exception 'Carta inválida';end if;
 perform public.icmx_live_shop_buyer_place(p_user,request_id,p_method,p_items,expected_subtotal,p_shipping_cost,p_shipping,p_delivery);
 select * into strict o from shop_live.orders where id=request_id and album_user_id=p_user for update;
 if o.bonus_id is not null then
  if o.bonus_id<>p_bonus_id then raise exception 'Identificador ya utilizado';end if;
  return shop_live.order_json(o);
 end if;
 if o.status<>'pending' or o.mp_state is not null or o.updated_at<now() then raise exception 'Identificador ya utilizado';end if;
 select round(max((x->>'unitPrice')::integer)*p_pct/100.0)::integer into d from jsonb_array_elements(o.items) x;
 begin
  update shop_live.orders set bonus_id=p_bonus_id,coupon_pct=p_pct,discount=d,subtotal=subtotal-d where id=o.id returning * into o;
 exception when unique_violation then raise exception 'Tu carta ya está en uso en otro pedido.';end;
 return shop_live.order_json(o);
end$$;
revoke execute on function public.icmx_live_shop_buyer_place_bonus(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,integer) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_buyer_place_bonus(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,integer) to service_role;
create or replace function public.icmx_live_shop_my_orders(p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $$
select coalesce(jsonb_agg(q.obj order by q.created_at desc),'[]'::jsonb) from (
 select jsonb_build_object('id',o.id,'method',o.method,
 'status',case when o.status='pending' and o.mp_state is null and o.expires_at<=now() then 'expired' else o.status end,
 'items',o.items,'subtotal',o.subtotal,'discount',o.discount,'couponPct',o.coupon_pct,'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,
 'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,'mpState',o.mp_state,
 'trackingCarrier',coalesce(o.tracking_carrier,o.shipping_details->>'carrier'),'trackingNumber',o.tracking_number) obj,o.created_at
 from shop_live.orders o where p_user is not null and o.album_user_id=p_user order by o.created_at desc limit 20) q
$$;
commit;
