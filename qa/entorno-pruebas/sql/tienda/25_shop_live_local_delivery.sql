-- Entrega local a convenir: San Luis Potosí capital, Villa de Pozos y Soledad de Graciano Sánchez.
-- La tienda no cobra envío en estos códigos postales. La entrega y su costo se acuerdan con el comprador.
-- Idempotente. Modifica solo los fragmentos indicados de las funciones vigentes; si alguno no aparece, no aplica nada.
begin;
-- Códigos postales de SEPOMEX: 78000-78399 (capital; 78394 es Villa de Pozos), 78420, 78421, 78423 y 78424 (Villa de Pozos) y 78430-78439 (Soledad).
-- Debe coincidir con isLocal() de supabase/functions/shop-live-shipping/index.ts. Las comunidades rurales 78400-78418 y 78425-78427 siguen con paquetería.
create or replace function shop_live.is_local_delivery(p_shipping jsonb,p_delivery jsonb) returns boolean
language sql immutable set search_path to '' as $$
 select coalesce(p_shipping->>'rateId'='local' and p_delivery->>'postalCode' ~ '^(78[0-3][0-9]{2}|7842[0134]|7843[0-9])$',false)
$$;
revoke all on function shop_live.is_local_delivery(jsonb,jsonb) from public,anon,authenticated;

alter table shop_live.orders drop constraint orders_subtotal_check;
alter table shop_live.orders add constraint orders_subtotal_check check (subtotal>0 or (subtotal=0 and coalesce(coupon_pct=100,false) and discount>0 and (shipping_cost>0 or coalesce(shipping_details->>'rateId'='local',false))));

do $patch$
declare p record; def text;
begin
 for p in select * from (values
  ('public.icmx_live_shop_buyer_place(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb)',
   $a$p_shipping_cost is null or p_shipping_cost<=0 or$a$,
   $b$p_shipping_cost is null or p_shipping_cost<0 or (p_shipping_cost=0) is distinct from shop_live.is_local_delivery(p_shipping,p_delivery) or$b$),
  ('public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint)',
   $a$if coalesce(p_shipping_cost,0)<=0 then$a$,
   $b$if coalesce(p_shipping_cost,0)<=0 and not shop_live.is_local_delivery(p_shipping,p_delivery) then$b$),
  ('shop_live.enforce_sales_gate()',
   $a$new.shipping_cost<=0 or$a$,
   $b$(new.shipping_cost<=0 and not shop_live.is_local_delivery(new.shipping_details,new.delivery)) or$b$),
  -- Reintento de un pedido sin cobro que ya quedó registrado: devuelve el mismo pedido.
  ('public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint)',
   $a$ perform shop_live.expire_orders();
 if p_expires_at_ms$a$,
   $b$ perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=request_id and album_user_id=p_user and bonus_id=p_bonus_id and status in ('confirmed','shipped') and subtotal+shipping_cost=0;
 if found then return shop_live.order_json(o);end if;
 if p_expires_at_ms$b$),
  -- Una Playera gratis con entrega local no tiene nada que cobrar: queda confirmada y descuenta la pieza.
  ('public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint)',
   $a$ exception when unique_violation then raise exception 'Tu carta ya está en uso en otro pedido.';end;
 return shop_live.order_json(o);$a$,
   $b$ exception when unique_violation then raise exception 'Tu carta ya está en uso en otro pedido.';end;
 if o.subtotal+o.shipping_cost=0 then
  if o.method='card' then raise exception 'Pedido inválido';end if;
  update shop_live.inventory i set reserved=i.reserved-(x.value->>'qty')::int,on_hand=i.on_hand-(x.value->>'qty')::int from pg_catalog.jsonb_array_elements(o.items) x where i.product_id=x.value->>'id' and i.size=x.value->>'size';
  update shop_live.orders set status='confirmed',updated_at=now(),manual_confirmed_at=now(),manual_reference='SIN COBRO' where id=o.id returning * into o;
 end if;
 return shop_live.order_json(o);$b$),
  -- La entrega local se registra sin paquetería ni rastreo.
  ('shop_live.record_shipment(uuid,text,text)',
   $a$ p_carrier:=btrim(p_carrier);p_tracking:=btrim(p_tracking);$a$,
   $b$ if shop_live.is_local_delivery(o.shipping_details,o.delivery) then
  if o.status='confirmed' then update shop_live.orders set status='shipped',tracking_carrier='Entrega local',shipped_at=now(),updated_at=now() where id=p_id returning * into o;end if;
  return shop_live.order_json(o);
 end if;
 p_carrier:=btrim(p_carrier);p_tracking:=btrim(p_tracking);$b$)
 ) v(fn,old,new) loop
  def:=pg_get_functiondef(p.fn::regprocedure);
  if position(p.new in def)>0 then continue;end if;
  if position(p.old in def)=0 then raise exception 'La función % cambió. Revisar antes de aplicar.',p.fn;end if;
  execute replace(def,p.old,p.new);
 end loop;
end$patch$;
commit;
