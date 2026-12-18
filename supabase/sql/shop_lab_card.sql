-- Apply exclusively to insertcoinmx-shop-lab. No production credentials.
begin;
alter table shop_lab.orders add column if not exists mp_state text check (mp_state in ('sending','review','approved','rejected')),
 add column if not exists mp_order_id text unique;
create or replace function shop_lab.expire_orders() returns void language plpgsql set search_path='' as $$
declare r record;x jsonb;
begin
 for r in select * from shop_lab.orders where status='pending' and expires_at<=now() and mp_state is null loop
  for x in select value from pg_catalog.jsonb_array_elements(r.items) loop
   update shop_lab.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_lab.orders set status='expired',updated_at=now() where id=r.id;
 end loop;
end$$;
create or replace function shop_lab.order_json(o shop_lab.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,
 'mpState',o.mp_state,'mpOrderId',o.mp_order_id)
$$;
create or replace function shop_lab.transition(p_id uuid,p_status text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders;x jsonb;
begin
 perform shop_lab.require_admin();perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select * into o from shop_lab.orders where id=p_id;
 if not found then raise exception 'Pedido no encontrado';end if;
 if o.status=p_status then return shop_lab.order_json(o);end if;
 if o.method='card' and o.status='pending' and (p_status='confirmed' or o.mp_state is not null) then
  raise exception 'Consulta el resultado de Mercado Pago. No se permite confirmar ni cancelar un pago en revisión.';
 end if;
 if o.status='pending' and p_status in ('confirmed','cancelled') then
  for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
   update shop_lab.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_status='confirmed' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
  end loop;
 elsif not (o.status='confirmed' and p_status='shipped') or p_status is null then raise exception 'Cambio de estado no permitido';
 end if;
 update shop_lab.orders set status=p_status,updated_at=now() where id=p_id returning * into o;
 return shop_lab.order_json(o);
end$$;
-- Only the Edge Function (service_role) may call this. It authenticates the user before passing the verified UID.
create function shop_lab.mp_operation(p_user uuid,p_id uuid,p_action text,p_outcome text,p_remote_id text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders; x jsonb; allowed boolean:=false;
begin
 if p_user is null or not exists(select 1 from shop_lab.admins where user_id=p_user) then raise exception 'Acceso LAB requerido' using errcode='42501';end if;
 perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select * into o from shop_lab.orders where id=p_id and owner_id=p_user and method='card';
 if not found then raise exception 'Pedido de tarjeta no encontrado';end if;
 if p_action='start' then
  if o.status='pending' and o.mp_state is null then
   update shop_lab.orders set mp_state='sending',updated_at=now() where id=p_id returning * into o;
   allowed:=true;
  end if;
 elsif p_action='result' then
  if o.status='pending' and o.mp_state in ('sending','review') then
   if p_remote_id is not null and o.mp_order_id is not null and o.mp_order_id<>p_remote_id then raise exception 'Referencia incompatible';end if;
   if p_outcome not in ('review','approved','rejected') or p_outcome is null or (p_outcome in ('approved','rejected') and p_remote_id is null) then raise exception 'Resultado inválido';end if;
   if p_outcome in ('approved','rejected') then
    for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
     update shop_lab.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_outcome='approved' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
    end loop;
   end if;
   update shop_lab.orders set mp_state=p_outcome,mp_order_id=coalesce(p_remote_id,mp_order_id),
    status=case p_outcome when 'approved' then 'confirmed' when 'rejected' then 'cancelled' else status end,updated_at=now()
    where id=p_id returning * into o;
  end if;
 elsif p_action<>'status' or p_action is null then raise exception 'Operación inválida';
 end if;
 return shop_lab.order_json(o)||pg_catalog.jsonb_build_object('canSubmit',allowed);
end$$;
create function public.icmx_lab_shop_mp(p_user uuid,p_id uuid,p_action text,p_outcome text default null,p_remote_id text default null)
 returns jsonb language sql security invoker set search_path='' as $$select shop_lab.mp_operation(p_user,p_id,p_action,p_outcome,p_remote_id)$$;
revoke execute on function shop_lab.mp_operation(uuid,uuid,text,text,text),public.icmx_lab_shop_mp(uuid,uuid,text,text,text) from public,anon,authenticated;
grant usage on schema shop_lab to service_role;
grant execute on function shop_lab.mp_operation(uuid,uuid,text,text,text),public.icmx_lab_shop_mp(uuid,uuid,text,text,text) to service_role;
commit;
