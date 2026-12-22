grant select (id,owner_id,album_user_id,method,status,items,subtotal,shipping_cost,created_at,updated_at,expires_at,mp_state,mp_order_id) on shop_lab.orders to service_role;
create or replace function public.icmx_lab_shop_my_orders(p_user uuid,p_source text)
returns jsonb language sql stable security invoker set search_path='' as $fn$
select coalesce(jsonb_agg(q.obj order by q.pending desc,q.created_at desc),'[]'::jsonb) from (
 select jsonb_build_object(
 'id',o.id,'method',o.method,
 'status',case when o.status='pending' and o.mp_state is null and o.expires_at<=now() then 'expired' else o.status end,
 'items',o.items,'subtotal',o.subtotal,'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,
 'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,'mpState',o.mp_state,'mpOrderId',o.mp_order_id
 ) obj, o.created_at,(o.status='pending' and (o.expires_at>now() or o.mp_state is not null)) pending
 from shop_lab.orders o
 where p_user is not null and ((p_source='album' and o.album_user_id=p_user) or (p_source='lab' and o.owner_id=p_user))
 order by pending desc,o.created_at desc limit 20
) q
$fn$;
revoke execute on function public.icmx_lab_shop_my_orders(uuid,text) from public,anon,authenticated;
grant execute on function public.icmx_lab_shop_my_orders(uuid,text) to service_role;
