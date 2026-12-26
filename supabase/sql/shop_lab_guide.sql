-- LAB only: one protected shipment attempt per approved order.
begin;
create table if not exists shop_lab.guides (
 order_id uuid primary key references shop_lab.orders(id) on delete restrict,
 state text not null check(state in ('sending','processing','ready','review')),
 shipment_id uuid unique,
 tracking text,
 label_url text,
 provider_status text,
 updated_at timestamptz not null default now()
);
alter table shop_lab.guides enable row level security;
revoke all on shop_lab.guides from public,anon,authenticated;
create or replace function shop_lab.admin_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare products jsonb; orders jsonb;
begin
 perform shop_lab.require_admin(); products:=shop_lab.catalog(true);
 select coalesce(pg_catalog.jsonb_agg(shop_lab.order_json(o)||pg_catalog.jsonb_build_object('guide',case when g.order_id is null then null else pg_catalog.to_jsonb(g)-'order_id' end) order by o.created_at desc),'[]'::jsonb) into orders
 from shop_lab.orders o left join shop_lab.guides g on g.order_id=o.id;
 return pg_catalog.jsonb_build_object('products',products,'orders',orders);
end$$;
create or replace function public.icmx_lab_shop_guide(p_user uuid,p_id uuid,p_action text,p_data jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders; g shop_lab.guides; can_create boolean:=false;
begin
 if not exists(select 1 from shop_lab.admins a where a.user_id=p_user) then raise exception 'Acceso LAB requerido' using errcode='42501';end if;
 select * into o from shop_lab.orders where id=p_id for update;
 if not found or o.status not in ('confirmed','shipped') or o.method<>'card' or o.mp_state is distinct from 'approved' or o.shipping_cost<=0 or o.shipping_details is null or o.delivery is null then raise exception 'Pedido sin pago aprobado y envío';end if;
 select * into g from shop_lab.guides where order_id=p_id;
 if p_action='begin' and o.status='confirmed' and g.order_id is null then
  insert into shop_lab.guides(order_id,state) values(p_id,'sending') returning * into g;can_create:=true;
 elsif p_action='finish' then
  if g.order_id is null or (p_data->>'state') not in ('processing','ready','review') or (p_data->>'state') is null then raise exception 'Estado de guía inválido';end if;
  if g.shipment_id is not null and p_data->>'shipment_id' is not null and g.shipment_id<>(p_data->>'shipment_id')::uuid then raise exception 'Referencia incompatible';end if;
  if g.state='ready' and p_data->>'state'<>'ready' then raise exception 'Guía ya generada';end if;
  update shop_lab.guides set state=p_data->>'state',shipment_id=coalesce((p_data->>'shipment_id')::uuid,g.shipment_id),
   tracking=coalesce(left(p_data->>'tracking',120),g.tracking),label_url=coalesce(left(p_data->>'label_url',4096),g.label_url),
   provider_status=left(p_data->>'provider_status',100),updated_at=now() where order_id=p_id returning * into g;
 elsif p_action not in ('read','begin') then raise exception 'Acción inválida';end if;
 return pg_catalog.jsonb_build_object('order',shop_lab.order_json(o),'guide',case when g.order_id is null then null else pg_catalog.to_jsonb(g)-'order_id' end,'canCreate',can_create);
end$$;
revoke execute on function public.icmx_lab_shop_guide(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.icmx_lab_shop_guide(uuid,uuid,text,jsonb) to service_role;
commit;
