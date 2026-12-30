-- Playera gratis: envío a convenir en toda la República cuando el pedido es solo la playera gratis.
-- Con otras playeras en el mismo pedido, el envío se cotiza y se cobra como siempre. Requiere shop_live_local_delivery.sql. Idempotente.
begin;
-- «gratis» solo vale dentro de icmx_live_shop_buyer_place_free, que fija shop_live.free_prize en la transacción.
create or replace function shop_live.no_shipping_charge(p_shipping jsonb,p_delivery jsonb) returns boolean
language sql stable set search_path to '' as $$
 select shop_live.is_local_delivery(p_shipping,p_delivery) or coalesce(p_shipping->>'rateId'='gratis' and nullif(current_setting('shop_live.free_prize',true),'') is not null,false)
$$;
revoke all on function shop_live.no_shipping_charge(jsonb,jsonb) from public,anon,authenticated;

alter table shop_live.orders drop constraint orders_subtotal_check;
alter table shop_live.orders add constraint orders_subtotal_check check (subtotal>0 or (subtotal=0 and coalesce(coupon_pct=100,false) and discount>0 and (shipping_cost>0 or coalesce(shipping_details->>'rateId' in ('local','gratis'),false))));

do $patch$
declare p record; def text;
begin
 for p in select * from (values
  ('public.icmx_live_shop_buyer_place(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb)',
   $a$is distinct from shop_live.is_local_delivery(p_shipping,p_delivery)$a$,
   $b$is distinct from shop_live.no_shipping_charge(p_shipping,p_delivery)$b$),
  ('shop_live.enforce_sales_gate()',
   $a$not shop_live.is_local_delivery(new.shipping_details,new.delivery)$a$,
   $b$not shop_live.no_shipping_charge(new.shipping_details,new.delivery)$b$),
  ('public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint)',
   $a$if coalesce(p_shipping_cost,0)<=0 and not shop_live.is_local_delivery(p_shipping,p_delivery) then$a$,
   $b$if coalesce(p_shipping_cost,0)<=0 and not shop_live.is_local_delivery(p_shipping,p_delivery) and not coalesce(p_shipping->>'rateId'='gratis' and jsonb_array_length(p_items)=1 and p_items->0->>'qty'='1',false) then$b$),
  -- La referencia manual es única: cada pedido sin cobro lleva su folio.
  ('public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint)',
   $a$manual_reference='SIN COBRO' where$a$,
   $b$manual_reference='SIN COBRO '||upper(o.id::text) where$b$)
 ) v(fn,old,new) loop
  def:=pg_get_functiondef(p.fn::regprocedure);
  if position(p.new in def)>0 then continue;end if;
  if position(p.old in def)=0 then raise exception 'La función % cambió. Revisar antes de aplicar.',p.fn;end if;
  execute replace(def,p.old,p.new);
 end loop;
end$patch$;
commit;
