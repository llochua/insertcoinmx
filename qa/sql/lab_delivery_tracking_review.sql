-- Draft for LAB only. Do not run against shop_live or apply automatically.
begin;
alter table shop_lab.guides add column if not exists rejection_details jsonb;
alter table shop_lab.orders add column if not exists tracking_carrier text, add column if not exists tracking_number text;
CREATE OR REPLACE FUNCTION public.icmx_lab_shop_guide(p_user uuid, p_id uuid, p_action text, p_data jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   provider_status=left(p_data->>'provider_status',100),
   rejection_details=case when p_data ? 'rejection_details' then p_data->'rejection_details' else g.rejection_details end,updated_at=now() where order_id=p_id returning * into g;
 elsif p_action not in ('read','begin') then raise exception 'Acción inválida';end if;
 return pg_catalog.jsonb_build_object('order',shop_lab.order_json(o),'guide',case when g.order_id is null then null else pg_catalog.to_jsonb(g)-'order_id' end,'canCreate',can_create);
end$function$

;
revoke execute on function public.icmx_lab_shop_guide(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.icmx_lab_shop_guide(uuid,uuid,text,jsonb) to service_role;
-- Only the authenticated admin snapshot exposes the diagnostics.
create or replace function shop_lab.admin_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare products jsonb; orders jsonb;
begin
 perform shop_lab.require_admin(); products:=shop_lab.catalog(true);
 select coalesce(pg_catalog.jsonb_agg(shop_lab.order_json(o)||pg_catalog.jsonb_build_object('trackingCarrier',coalesce(o.tracking_carrier,o.shipping_details->>'carrier'),'trackingNumber',coalesce(o.tracking_number,g.tracking),'guide',case when g.order_id is null then null else pg_catalog.to_jsonb(g)-'order_id' end) order by o.created_at desc),'[]'::jsonb) into orders
 from shop_lab.orders o left join shop_lab.guides g on g.order_id=o.id;
 return pg_catalog.jsonb_build_object('products',products,'orders',orders);
end$$;
grant select (tracking_carrier,tracking_number,shipping_details) on shop_lab.orders to service_role;
grant select (order_id,tracking) on shop_lab.guides to service_role;
CREATE OR REPLACE FUNCTION public.icmx_lab_shop_my_orders(p_user uuid, p_source text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select coalesce(jsonb_agg(q.obj order by q.pending desc,q.created_at desc),'[]'::jsonb) from (
 select jsonb_build_object(
 'id',o.id,'method',o.method,
 'status',case when o.status='pending' and o.mp_state is null and o.expires_at<=now() then 'expired' else o.status end,
 'trackingCarrier',coalesce(o.tracking_carrier,o.shipping_details->>'carrier'),'trackingNumber',coalesce(o.tracking_number,g.tracking),'items',o.items,'subtotal',o.subtotal,'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,
 'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,'mpState',o.mp_state,'mpOrderId',o.mp_order_id
 ) obj, o.created_at,(o.status='pending' and (o.expires_at>now() or o.mp_state is not null)) pending
 from shop_lab.orders o left join shop_lab.guides g on g.order_id=o.id
 where p_user is not null and ((p_source='album' and o.album_user_id=p_user) or (p_source='lab' and o.owner_id=p_user))
 order by pending desc,o.created_at desc limit 20
) q
$function$

;
revoke execute on function public.icmx_lab_shop_my_orders(uuid,text) from public,anon,authenticated;
grant execute on function public.icmx_lab_shop_my_orders(uuid,text) to service_role;

-- Protect new delivery data at the DB boundary without rewriting legacy orders.
create or replace function shop_lab.validate_delivery_v23() returns trigger
language plpgsql set search_path='' as $$
declare d jsonb; n text; r text; st text; no text; i text;
begin
 if tg_op='UPDATE' and new.delivery is not distinct from old.delivery then return new; end if;
 if new.delivery is null then return new; end if;
 d:=new.delivery;
 n:=btrim(coalesce(d->>'name',''));r:=btrim(coalesce(d->>'reference',''));
 st:=btrim(coalesce(d->>'street',''));no:=btrim(coalesce(d->>'number',''));i:=btrim(coalesce(d->>'interior',''));
 if jsonb_typeof(d->'name') is distinct from 'string' or length(n) not between 3 and 30 then raise exception 'Nombre: de 3 a 30 caracteres';end if;
 if jsonb_typeof(d->'reference') is distinct from 'string' or length(r) not between 1 and 40 then raise exception 'Referencias: de 1 a 40 caracteres';end if;
 if jsonb_typeof(d->'street') is distinct from 'string' or jsonb_typeof(d->'number') is distinct from 'string' or (d ? 'interior' and jsonb_typeof(d->'interior') is distinct from 'string') or st='' or no='' or length(st||' '||no||case when i<>'' then ' Int. '||i else '' end)>45 then raise exception 'Domicilio: máximo 45 caracteres';end if;
 return new;
end$$;
drop trigger if exists validate_delivery_v23 on shop_lab.orders;
create trigger validate_delivery_v23 before insert or update of delivery on shop_lab.orders for each row execute function shop_lab.validate_delivery_v23();

-- Append-only audit with no customer contact fields. Admin must use the RPC, never direct table writes.
create table if not exists shop_lab.shipment_corrections (
 id bigint generated always as identity primary key,
 order_id uuid not null references shop_lab.orders(id) on delete restrict,
 corrected_by uuid not null,
 corrected_at timestamptz not null default now(),
 previous_carrier text,previous_tracking text,
 new_carrier text not null,new_tracking text not null
);
alter table shop_lab.shipment_corrections enable row level security;
revoke all on shop_lab.shipment_corrections from public,anon,authenticated;
create or replace function shop_lab.correct_shipment(p_id uuid,p_carrier text,p_tracking text,p_previous_carrier text,p_previous_tracking text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders; prev_carrier text; prev_tracking text;
begin
 perform shop_lab.require_admin();
 select * into o from shop_lab.orders where id=p_id for update;
 if not found or o.status<>'shipped' then raise exception 'Solo se puede corregir un pedido enviado';end if;
 p_carrier:=btrim(p_carrier);p_tracking:=btrim(p_tracking);
 if length(coalesce(p_carrier,'')) not between 2 and 80 or length(coalesce(p_tracking,'')) not between 5 and 100 or p_tracking !~ '^[A-Za-z0-9 -]+$' then raise exception 'Completa paquetería y número de rastreo';end if;
 prev_carrier:=coalesce(o.tracking_carrier,o.shipping_details->>'carrier');
 select coalesce(o.tracking_number,g.tracking) into prev_tracking from (select 1) x left join shop_lab.guides g on g.order_id=o.id;

 if prev_carrier is distinct from p_previous_carrier or prev_tracking is distinct from p_previous_tracking then raise exception 'El rastreo cambió. Recarga el pedido antes de corregirlo.';end if;
 if (prev_carrier,prev_tracking) is not distinct from (p_carrier,p_tracking) then return jsonb_build_object('changed',false);end if;
 insert into shop_lab.shipment_corrections(order_id,corrected_by,previous_carrier,previous_tracking,new_carrier,new_tracking)
 values(p_id,auth.uid(),prev_carrier,prev_tracking,p_carrier,p_tracking);
 update shop_lab.orders set tracking_carrier=p_carrier,tracking_number=p_tracking,updated_at=now() where id=p_id;
 return jsonb_build_object('changed',true);
end$$;
revoke execute on function shop_lab.correct_shipment(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function shop_lab.correct_shipment(uuid,text,text,text,text) to authenticated;
create or replace function public.icmx_lab_shop_correct_shipment(p_id uuid,p_carrier text,p_tracking text,p_previous_carrier text,p_previous_tracking text)
returns jsonb language sql security invoker set search_path='' as $$
select shop_lab.correct_shipment(p_id,p_carrier,p_tracking,p_previous_carrier,p_previous_tracking)
$$;
revoke execute on function public.icmx_lab_shop_correct_shipment(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.icmx_lab_shop_correct_shipment(uuid,text,text,text,text) to authenticated;
commit;
