-- La Playera gratis solo tiene envío a convenir en SLP capital, Villa de Pozos y Soledad. En el resto del país se cobra el envío.
-- Se aplica después de shop_live_free_shipping_tbd.sql y conserva su folio único «SIN COBRO». Idempotente.
begin;
create or replace function shop_live.no_shipping_charge(p_shipping jsonb,p_delivery jsonb) returns boolean
language sql stable set search_path to '' as $$ select shop_live.is_local_delivery(p_shipping,p_delivery) $$;

alter table shop_live.orders drop constraint orders_subtotal_check;
alter table shop_live.orders add constraint orders_subtotal_check check (subtotal>0 or (subtotal=0 and coalesce(coupon_pct=100,false) and discount>0 and (shipping_cost>0 or coalesce(shipping_details->>'rateId'='local',false))));

do $patch$
declare f regprocedure:='public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint)'; def text:=pg_get_functiondef(f);
 old text:=$a$ and not coalesce(p_shipping->>'rateId'='gratis' and jsonb_array_length(p_items)=1 and p_items->0->>'qty'='1',false)$a$;
begin
 if position(old in def)>0 then execute replace(def,old,'');
 elsif position('gratis'' and' in def)>0 then raise exception 'La función cambió. Revisar antes de aplicar.';end if;
end$patch$;
commit;
