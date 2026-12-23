-- PROYECTO DE LA TIENDA. Carta «Playera gratis»: una playera a elegir en $0; se paga el envío. Aditivo.
-- coupon_pct=100 identifica esta carta: cubre UNA pieza, no 100% del pedido.
begin;
alter table shop_live.orders drop constraint if exists orders_coupon_pct_check;
alter table shop_live.orders add constraint orders_coupon_pct_check check(coupon_pct in (20,30,40,100));
-- Solo un pedido con playera gratis puede quedar en $0 de playeras, y siempre con envío por pagar.
alter table shop_live.orders drop constraint if exists orders_subtotal_check;
alter table shop_live.orders add constraint orders_subtotal_check check(subtotal>0 or (subtotal=0 and coalesce(coupon_pct=100,false) and discount>0 and shipping_cost>0));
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
 perform public.icmx_live_shop_buyer_place(p_user,request_id,p_method,p_items,expected_subtotal,p_shipping_cost,p_shipping,p_delivery);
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
revoke execute on function public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint) to service_role;
commit;
