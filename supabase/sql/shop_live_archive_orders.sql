-- Archivar pedidos terminados desde el administrador (shop_live).
-- Tabla aparte: no actualiza shop_live.orders, así no dispara correos ni cambia estados, inventario o «Mis pedidos».
begin;
create table if not exists shop_live.order_archive(
 order_id uuid primary key references shop_live.orders(id) on delete cascade,
 archived_at timestamptz not null default now(),
 archived_by uuid not null
);
alter table shop_live.order_archive enable row level security;
revoke all on shop_live.order_archive from public,anon,authenticated,service_role;

create or replace function shop_live.archive_order(p_id uuid,p_archived boolean)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare o shop_live.orders;
begin
 perform shop_live.require_admin();
 if p_archived is null then raise exception 'Indica si se archiva el pedido';end if;
 select * into o from shop_live.orders where id=p_id for update;
 if not found then raise exception 'Pedido no encontrado';end if;
 if p_archived then
  if o.status not in ('shipped','cancelled','expired') then raise exception 'Solo se archivan pedidos enviados, cancelados o vencidos';end if;
  insert into shop_live.order_archive(order_id,archived_by) values(p_id,auth.uid()) on conflict do nothing;
 else
  delete from shop_live.order_archive where order_id=p_id;
 end if;
 return pg_catalog.jsonb_build_object('archived',p_archived);
end$function$;
revoke all on function shop_live.archive_order(uuid,boolean) from public,anon,service_role;
grant execute on function shop_live.archive_order(uuid,boolean) to authenticated;

create or replace function public.icmx_live_shop_archive_order(p_id uuid,p_archived boolean)
returns jsonb language sql set search_path to '' as $function$select shop_live.archive_order(p_id,p_archived)$function$;
revoke all on function public.icmx_live_shop_archive_order(uuid,boolean) from public,anon,service_role;
grant execute on function public.icmx_live_shop_archive_order(uuid,boolean) to authenticated;

-- Igual que antes, más archivedAt. Si un pedido archivado vuelve a moverse (p. ej. pago tardío), reaparece en la lista.
create or replace function shop_live.admin_snapshot()
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare products jsonb;orders jsonb;
begin
 perform shop_live.require_admin();products:=shop_live.catalog(true);
 select coalesce(pg_catalog.jsonb_agg(shop_live.order_json(o)||pg_catalog.jsonb_build_object('archivedAt',
   case when o.status in ('shipped','cancelled','expired') then (extract(epoch from a.archived_at)*1000)::bigint end) order by o.created_at desc),'[]'::jsonb)
  into orders from shop_live.orders o left join shop_live.order_archive a on a.order_id=o.id;
 return pg_catalog.jsonb_build_object('products',products,'orders',orders,'salesEnabled',shop_live.is_open());
end$function$;
commit;
