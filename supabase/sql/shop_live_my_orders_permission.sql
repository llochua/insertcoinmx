-- APLICADO en la tienda real el 25 dic 2026 con el sí de Jos (migración live_my_orders_permission). Se puede aplicar dos veces.
-- «Mis pedidos»: la función corría como service_role, que no puede leer shop_live.orders.
-- Aplicar siempre después de shop_live_v25_bonus_and_history.sql y shop_live_late_transfer.sql: volver a crear la función quita este ajuste.
begin;
alter function public.icmx_live_shop_my_orders_v25(uuid,integer) security definer;
revoke execute on function public.icmx_live_shop_my_orders_v25(uuid,integer) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_my_orders_v25(uuid,integer) to service_role;
commit;
