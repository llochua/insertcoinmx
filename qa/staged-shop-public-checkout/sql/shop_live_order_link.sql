-- Consulta de un solo pedido desde el enlace privado del correo. Solo la ejecuta el servidor, después de validar la firma.
-- Sin domicilio, teléfono, correo ni datos bancarios. Se puede aplicar más de una vez. No cambia pedidos.
create or replace function public.icmx_live_shop_order_link(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('id',o.id,'method',o.method,
 'status',case when o.status='pending' and not shop_live.order_alive(o) then 'expired' else o.status end,
 'items',o.items,'subtotal',o.subtotal,'discount',o.discount,'couponPct',o.coupon_pct,'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,'mpState',o.mp_state,
 'awaitingReview',o.method<>'card' and o.expires_at<=now() and shop_live.order_alive(o),
 'trackingCarrier',coalesce(o.tracking_carrier,o.shipping_details->>'carrier'),'trackingNumber',o.tracking_number)
from shop_live.orders o where o.id=p_id
$$;
revoke all on function public.icmx_live_shop_order_link(uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_order_link(uuid) to service_role;
-- Reversa: drop function public.icmx_live_shop_order_link(uuid);
