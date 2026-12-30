-- PENDING EXPLICIT AUTHORIZATION FROM JOS. Never apply from LAB.
begin;

grant select (id,album_user_id,method,status,items,subtotal,shipping_cost,created_at,updated_at,expires_at,mp_state,tracking_number,tracking_carrier,shipping_details) on shop_live.orders to service_role;
create or replace function public.icmx_live_shop_my_orders(p_user uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
select coalesce(jsonb_agg(q.obj order by q.created_at desc),'[]'::jsonb) from (
 select jsonb_build_object('id',o.id,'method',o.method,
 'status',case when o.status='pending' and o.mp_state is null and o.expires_at<=now() then 'expired' else o.status end,
 'items',o.items,'subtotal',o.subtotal,'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,
 'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,'mpState',o.mp_state,
 'trackingCarrier',coalesce(o.tracking_carrier,o.shipping_details->>'carrier'),'trackingNumber',o.tracking_number) obj,o.created_at
 from shop_live.orders o where p_user is not null and o.album_user_id=p_user
 order by o.created_at desc limit 20
) q
$$;
revoke execute on function public.icmx_live_shop_my_orders(uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_my_orders(uuid) to service_role;

-- Protect new delivery data at the DB boundary without rewriting legacy orders.
create or replace function shop_live.validate_delivery_v23() returns trigger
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
drop trigger if exists validate_delivery_v23 on shop_live.orders;
create trigger validate_delivery_v23 before insert or update of delivery on shop_live.orders for each row execute function shop_live.validate_delivery_v23();

-- Append-only audit with no customer contact fields. Admin must use the RPC, never direct table writes.
create table if not exists shop_live.shipment_corrections (
 id bigint generated always as identity primary key,
 order_id uuid not null references shop_live.orders(id) on delete restrict,
 corrected_by uuid not null,
 corrected_at timestamptz not null default now(),
 previous_carrier text,previous_tracking text,
 new_carrier text not null,new_tracking text not null
);
alter table shop_live.shipment_corrections enable row level security;
revoke all on shop_live.shipment_corrections from public,anon,authenticated;
create or replace function shop_live.correct_shipment(p_id uuid,p_carrier text,p_tracking text,p_previous_carrier text,p_previous_tracking text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; prev_carrier text; prev_tracking text;
begin
 perform shop_live.require_admin();
 select * into o from shop_live.orders where id=p_id for update;
 if not found or o.status<>'shipped' then raise exception 'Solo se puede corregir un pedido enviado';end if;
 p_carrier:=btrim(p_carrier);p_tracking:=btrim(p_tracking);
 if length(coalesce(p_carrier,'')) not between 2 and 80 or length(coalesce(p_tracking,'')) not between 5 and 100 or p_tracking !~ '^[A-Za-z0-9 -]+$' then raise exception 'Completa paquetería y número de rastreo';end if;
 prev_carrier:=coalesce(o.tracking_carrier,o.shipping_details->>'carrier');
 prev_tracking:=o.tracking_number;

 if prev_carrier is distinct from p_previous_carrier or prev_tracking is distinct from p_previous_tracking then raise exception 'El rastreo cambió. Recarga el pedido antes de corregirlo.';end if;
 if (prev_carrier,prev_tracking) is not distinct from (p_carrier,p_tracking) then return jsonb_build_object('changed',false);end if;
 insert into shop_live.shipment_corrections(order_id,corrected_by,previous_carrier,previous_tracking,new_carrier,new_tracking)
 values(p_id,auth.uid(),prev_carrier,prev_tracking,p_carrier,p_tracking);
 update shop_live.orders set tracking_carrier=p_carrier,tracking_number=p_tracking,updated_at=now() where id=p_id;
 return jsonb_build_object('changed',true);
end$$;
revoke execute on function shop_live.correct_shipment(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function shop_live.correct_shipment(uuid,text,text,text,text) to authenticated;
create or replace function public.icmx_live_shop_correct_shipment(p_id uuid,p_carrier text,p_tracking text,p_previous_carrier text,p_previous_tracking text)
returns jsonb language sql security invoker set search_path='' as $$
select shop_live.correct_shipment(p_id,p_carrier,p_tracking,p_previous_carrier,p_previous_tracking)
$$;
revoke execute on function public.icmx_live_shop_correct_shipment(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_correct_shipment(uuid,text,text,text,text) to authenticated;
commit;
