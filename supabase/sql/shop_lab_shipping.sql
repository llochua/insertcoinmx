-- Isolated LAB only. Shipping quotes are verified server-side before reserving an order.
begin;
alter table shop_lab.orders add column if not exists shipping_cost integer not null default 0 check(shipping_cost>=0 and shipping_cost<=10000000),
 add column if not exists shipping_details jsonb,
 add column if not exists delivery jsonb;
create or replace function shop_lab.order_json(o shop_lab.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,
 'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,'shipping',o.shipping_details,'delivery',o.delivery,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,
 'mpState',o.mp_state,'mpOrderId',o.mp_order_id)
$$;
-- This function is called only by the authenticated Edge Function after HMAC verification.
create function public.icmx_lab_shop_place_shipping(p_user uuid,p_id uuid,p_method text,p_items jsonb,p_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders; old_claim text; j jsonb;
begin
 if p_user is null or not exists(select 1 from shop_lab.admins where user_id=p_user) then raise exception 'Acceso LAB requerido' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<=0 or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'rateId' is null or p_shipping->>'quoteId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
 perform shop_lab.lock_inventory();
 select * into o from shop_lab.orders where id=p_id;
 if found then
  if o.owner_id<>p_user or o.shipping_cost<>p_shipping_cost or o.shipping_details is distinct from p_shipping or o.delivery is distinct from p_delivery then raise exception 'Identificador de pedido ya utilizado';end if;
 end if;
 old_claim:=current_setting('request.jwt.claim.sub',true);
 perform set_config('request.jwt.claim.sub',p_user::text,true);
 j:=shop_lab.place(p_id,p_method,p_items,p_subtotal);
 perform set_config('request.jwt.claim.sub',coalesce(old_claim,''),true);
 update shop_lab.orders set shipping_cost=p_shipping_cost,shipping_details=p_shipping,delivery=p_delivery where id=p_id and owner_id=p_user returning * into o;
 return shop_lab.order_json(o);
end$$;
revoke execute on function public.icmx_lab_shop_place_shipping(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.icmx_lab_shop_place_shipping(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb) to service_role;
commit;
