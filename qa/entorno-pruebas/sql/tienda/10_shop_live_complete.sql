-- Store production candidate, installs ONLY in the existing isolated shop Supabase project. Gate remains closed.
begin;
-- LIVE STORE ONLY. Do not apply to the production album project.
-- Explicit installation into an isolated Supabase project. No recurring costs or live payments.
create schema if not exists shop_live;
revoke all on schema shop_live from public,anon,authenticated;
grant usage on schema shop_live to anon,authenticated;
create table if not exists shop_live.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create unique index shop_live_one_admin on shop_live.admins ((true));
-- A private one-time enrollment configuration; operator sets the approved email separately.
create table shop_live.admin_enrollment (
 singleton boolean primary key default true check(singleton),
 email text not null check(email=lower(btrim(email))),
 consumed boolean not null default false
);
alter table shop_live.admin_enrollment enable row level security;
create table if not exists shop_live.products (
 id text primary key, name text not null, price integer not null check(price between 100 and 10000000),
 offer_price integer check(offer_price is null or (offer_price>=100 and offer_price<price)),
 active boolean not null default true, mockup text
);
create table if not exists shop_live.inventory (
 product_id text references shop_live.products(id), size text check(size in ('S','M','L','XL')),
 on_hand integer not null check(on_hand between 0 and 999), reserved integer not null default 0 check(reserved>=0 and reserved<=on_hand),
 primary key(product_id,size)
);
create table shop_live.orders (
 id uuid primary key, owner_id uuid not null references auth.users(id), method text not null check(method='card'),
 status text not null default 'pending' check(status in ('pending','confirmed','cancelled','expired','shipped')),
 items jsonb not null, subtotal integer not null check(subtotal>0),
 fingerprint jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 expires_at timestamptz not null
);
create index shop_live_orders_owner_idx on shop_live.orders(owner_id);
alter table shop_live.admins enable row level security;
alter table shop_live.products enable row level security;
alter table shop_live.inventory enable row level security;
alter table shop_live.orders enable row level security;
revoke all on all tables in schema shop_live from public,anon,authenticated;
-- One short inventory lock serializes all test reservations/adjustments.
create function shop_live.lock_inventory() returns void language sql set search_path='' as $$select pg_catalog.pg_advisory_xact_lock(260121819)$$;
create function shop_live.require_admin() returns void language plpgsql set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from shop_live.admins where user_id=auth.uid()) then
  raise exception 'Acceso de administrador de tienda requerido' using errcode='42501';
 end if;
end$$;
-- Bind a verified Auth account exactly once. Auth email comes from the server, not JWT metadata.
create function shop_live.claim_admin() returns boolean language plpgsql security definer set search_path='' as $$
declare invited text; already_consumed boolean; actual text;
begin
 if auth.uid() is null then raise exception 'Acceso de administrador de tienda requerido' using errcode='42501';end if;
 perform shop_live.lock_inventory();
 if exists(select 1 from shop_live.admins where user_id=auth.uid()) then return true;end if;
 select email,consumed into invited,already_consumed from shop_live.admin_enrollment where singleton;
 select lower(btrim(email)) into actual from auth.users where id=auth.uid() and email_confirmed_at is not null;
 if invited is null or already_consumed or actual is distinct from invited or exists(select 1 from shop_live.admins) then
  raise exception 'Acceso de administrador de tienda requerido' using errcode='42501';
 end if;
 insert into shop_live.admins(user_id) values(auth.uid());
 update shop_live.admin_enrollment set consumed=true where singleton;
 return true;
end$$;
create function shop_live.expire_orders() returns void language plpgsql set search_path='' as $$
declare r record; x jsonb;
begin
 for r in select * from shop_live.orders where status='pending' and expires_at<=now() loop
  for x in select value from pg_catalog.jsonb_array_elements(r.items) loop
    update shop_live.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_live.orders set status='expired',updated_at=now() where id=r.id;
 end loop;
end$$;
create function shop_live.catalog(include_admin boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if include_admin then perform shop_live.require_admin(); end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select coalesce(pg_catalog.jsonb_agg(
  pg_catalog.jsonb_build_object('id',p.id,'name',p.name,'price',p.price,'offerPrice',p.offer_price,'effectivePrice',coalesce(p.offer_price,p.price),'active',p.active,'mockup',p.mockup,'stock',i.stock)
  ||case when include_admin then pg_catalog.jsonb_build_object('onHand',i.on_hand,'reserved',i.reserved) else '{}'::jsonb end order by p.name),'[]'::jsonb) into result
 from shop_live.products p cross join lateral (
  select pg_catalog.jsonb_object_agg(size,on_hand-reserved) stock,pg_catalog.jsonb_object_agg(size,on_hand) on_hand,pg_catalog.jsonb_object_agg(size,reserved) reserved
  from shop_live.inventory where product_id=p.id
 ) i where p.active or include_admin;
 return result;
end$$;
create function shop_live.order_json(o shop_live.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint)
$$;
-- Test reservations are restricted to allowlisted LAB operators, not public guests.
create function shop_live.place(request_id uuid,p_method text,p_items jsonb,expected_subtotal integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_live.orders; inserted shop_live.orders;
begin
 perform shop_live.require_admin();
 if request_id is null or p_method is null or p_method<>'card' or expected_subtotal is null or expected_subtotal not between 1 and 100000000 then raise exception 'Pedido inválido';end if;
 if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido';end if;
 if pg_catalog.jsonb_array_length(p_items) not between 1 and 116 then raise exception 'Carrito inválido';end if;
 for x in select value from pg_catalog.jsonb_array_elements(p_items) loop
  if pg_catalog.jsonb_typeof(x)<>'object' or coalesce(x->>'id','')='' or coalesce(x->>'size','') not in ('S','M','L','XL') or coalesce(x->>'qty','') !~ '^[1-9][0-9]?$' then raise exception 'Cantidad o talla inválida';end if;
 end loop;
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'size',size,'qty',qty) order by id,size) into normalized
 from (select value->>'id' id,value->>'size' size,sum((value->>'qty')::int)::int qty from pg_catalog.jsonb_array_elements(p_items) group by 1,2) n;
 fingerprint_value:=pg_catalog.jsonb_build_array(p_method,normalized,expected_subtotal);
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into old from shop_live.orders where id=request_id;
 if found then
  if old.owner_id<>auth.uid() or old.fingerprint<>fingerprint_value then raise exception 'Identificador ya utilizado';end if;
  return shop_live.order_json(old);
 end if;
 for x in select value from pg_catalog.jsonb_array_elements(normalized) loop
  select p.name,coalesce(p.offer_price,p.price) price,i.on_hand-i.reserved available into rec from shop_live.products p join shop_live.inventory i on i.product_id=p.id where p.id=x->>'id' and i.size=x->>'size' and p.active;
  if not found or (x->>'qty')::int>99 or rec.available<(x->>'qty')::int then raise exception 'Inventario cambió: revisa tu carrito';end if;
  total:=total+rec.price::bigint*(x->>'qty')::int;
  lines:=lines||pg_catalog.jsonb_build_array(x||pg_catalog.jsonb_build_object('name',rec.name,'unitPrice',rec.price));
 end loop;
 if total<>expected_subtotal then raise exception 'El precio cambió: revisa tu carrito';end if;
 for x in select value from pg_catalog.jsonb_array_elements(lines) loop
  update shop_live.inventory set reserved=reserved+(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
 end loop;
 insert into shop_live.orders(id,owner_id,method,items,subtotal,fingerprint,expires_at)
 values(request_id,auth.uid(),p_method,lines,total::int,fingerprint_value,now()+case when p_method='card' then interval '15 minutes' else interval '24 hours' end)
 returning * into inserted;
 return shop_live.order_json(inserted);
end$$;
create function shop_live.admin_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare products jsonb; orders jsonb;
begin
 perform shop_live.require_admin(); products:=shop_live.catalog(true);
 select coalesce(pg_catalog.jsonb_agg(shop_live.order_json(o) order by o.created_at desc),'[]'::jsonb) into orders from shop_live.orders o;
 return pg_catalog.jsonb_build_object('products',products,'orders',orders);
end$$;
create function shop_live.save_product(p_id text,p_price integer,p_active boolean,p_on_hand jsonb,p_offer_price integer default null) returns void language plpgsql security definer set search_path='' as $$
declare s text; n integer; r integer;
begin
 perform shop_live.require_admin();perform shop_live.lock_inventory();perform shop_live.expire_orders();
 if p_price is null or p_price not between 100 and 10000000 or p_active is null or p_on_hand is null or pg_catalog.jsonb_typeof(p_on_hand)<>'object' then raise exception 'Precio o estado inválido';end if;
 if p_offer_price is not null and (p_offer_price<100 or p_offer_price>=p_price) then raise exception 'La oferta debe ser menor al precio normal y de al menos $1 MXN';end if;
 if not exists(select 1 from shop_live.products where id=p_id) then raise exception 'Diseño no disponible';end if;
 foreach s in array ARRAY['S','M','L','XL'] loop
  if coalesce(p_on_hand->>s,'') !~ '^[0-9]{1,3}$' then raise exception 'Existencia inválida';end if;
  n:=(p_on_hand->>s)::int;
  select reserved into r from shop_live.inventory where product_id=p_id and size=s;
  if n<r then raise exception 'La existencia no puede quedar por debajo de la reserva';end if;
  update shop_live.inventory set on_hand=n where product_id=p_id and size=s;
 end loop;
 update shop_live.products set price=p_price,offer_price=p_offer_price,active=p_active where id=p_id;
end$$;
create function shop_live.transition(p_id uuid,p_status text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;x jsonb;
begin
 perform shop_live.require_admin();perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id;
 if not found then raise exception 'Pedido no encontrado';end if;
 if o.status=p_status then return shop_live.order_json(o);end if;
 if o.status='pending' and p_status in ('confirmed','cancelled') then
  for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
   update shop_live.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_status='confirmed' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
  end loop;
 elsif not (o.status='confirmed' and p_status='shipped') or p_status is null then raise exception 'Cambio de estado no permitido';
 end if;
 update shop_live.orders set status=p_status,updated_at=now() where id=p_id returning * into o;
 return shop_live.order_json(o);
end$$;
-- Wrappers are invoker functions in the exposed schema, privileged functions stay in private schema.
create function public.icmx_live_shop_claim_admin() returns boolean language sql security invoker set search_path='' as $$select shop_live.claim_admin()$$;
create function public.icmx_live_shop_catalog() returns jsonb language sql security invoker set search_path='' as $$select shop_live.catalog(false)$$;
create function public.icmx_live_shop_place(request_id uuid,p_method text,p_items jsonb,expected_subtotal integer) returns jsonb language sql security invoker set search_path='' as $$select shop_live.place(request_id,p_method,p_items,expected_subtotal)$$;
create function public.icmx_live_shop_admin() returns jsonb language sql security invoker set search_path='' as $$select shop_live.admin_snapshot()$$;
create function public.icmx_live_shop_save(p_id text,p_price integer,p_active boolean,p_on_hand jsonb,p_offer_price integer default null) returns void language sql security invoker set search_path='' as $$select shop_live.save_product(p_id,p_price,p_active,p_on_hand,p_offer_price)$$;
create function public.icmx_live_shop_transition(p_id uuid,p_status text) returns jsonb language sql security invoker set search_path='' as $$select shop_live.transition(p_id,p_status)$$;
revoke execute on all functions in schema shop_live from public,anon,authenticated;
grant execute on function shop_live.catalog(boolean) to anon,authenticated;
grant execute on function shop_live.claim_admin(),shop_live.place(uuid,text,jsonb,integer),shop_live.admin_snapshot(),shop_live.save_product(text,integer,boolean,jsonb,integer),shop_live.transition(uuid,text) to authenticated;
revoke execute on function public.icmx_live_shop_claim_admin(),public.icmx_live_shop_catalog(),public.icmx_live_shop_place(uuid,text,jsonb,integer),public.icmx_live_shop_admin(),public.icmx_live_shop_save(text,integer,boolean,jsonb,integer),public.icmx_live_shop_transition(uuid,text) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_catalog() to anon,authenticated;
grant execute on function public.icmx_live_shop_claim_admin(),public.icmx_live_shop_place(uuid,text,jsonb,integer),public.icmx_live_shop_admin(),public.icmx_live_shop_save(text,integer,boolean,jsonb,integer),public.icmx_live_shop_transition(uuid,text) to authenticated;


























































-- Apply exclusively to insertcoinmx-shop-lab. No production credentials.
alter table shop_live.orders add column if not exists mp_state text check (mp_state in ('sending','review','approved','rejected')),
 add column if not exists mp_order_id text unique;
create or replace function shop_live.expire_orders() returns void language plpgsql set search_path='' as $$
declare r record;x jsonb;
begin
 for r in select * from shop_live.orders where status='pending' and expires_at<=now() and mp_state is null loop
  for x in select value from pg_catalog.jsonb_array_elements(r.items) loop
   update shop_live.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_live.orders set status='expired',updated_at=now() where id=r.id;
 end loop;
end$$;
create or replace function shop_live.order_json(o shop_live.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,
 'mpState',o.mp_state,'mpOrderId',o.mp_order_id)
$$;
create or replace function shop_live.transition(p_id uuid,p_status text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;x jsonb;
begin
 perform shop_live.require_admin();perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id;
 if not found then raise exception 'Pedido no encontrado';end if;
 if o.status=p_status then return shop_live.order_json(o);end if;
 if o.method='card' and o.status='pending' and (p_status='confirmed' or o.mp_state is not null) then
  raise exception 'Consulta el resultado de Mercado Pago. No se permite confirmar ni cancelar un pago en revisión.';
 end if;
 if o.status='pending' and p_status in ('confirmed','cancelled') then
  for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
   update shop_live.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_status='confirmed' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
  end loop;
 elsif not (o.status='confirmed' and p_status='shipped') or p_status is null then raise exception 'Cambio de estado no permitido';
 end if;
 update shop_live.orders set status=p_status,updated_at=now() where id=p_id returning * into o;
 return shop_live.order_json(o);
end$$;
-- Only the Edge Function (service_role) may call this. It authenticates the user before passing the verified UID.
create function shop_live.mp_operation(p_user uuid,p_id uuid,p_action text,p_outcome text,p_remote_id text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; x jsonb; allowed boolean:=false;
begin
 if p_user is null or not exists(select 1 from shop_live.admins where user_id=p_user) then raise exception 'Acceso de tienda requerido' using errcode='42501';end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id and owner_id=p_user and method='card';
 if not found then raise exception 'Pedido de tarjeta no encontrado';end if;
 if p_action='start' then
  if o.status='pending' and o.mp_state is null then
   update shop_live.orders set mp_state='sending',updated_at=now() where id=p_id returning * into o;
   allowed:=true;
  end if;
 elsif p_action='result' then
  if o.status='pending' and o.mp_state in ('sending','review') then
   if p_remote_id is not null and o.mp_order_id is not null and o.mp_order_id<>p_remote_id then raise exception 'Referencia incompatible';end if;
   if p_outcome not in ('review','approved','rejected') or p_outcome is null or (p_outcome in ('approved','rejected') and p_remote_id is null) then raise exception 'Resultado inválido';end if;
   if p_outcome in ('approved','rejected') then
    for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
     update shop_live.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_outcome='approved' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
    end loop;
   end if;
   update shop_live.orders set mp_state=p_outcome,mp_order_id=coalesce(p_remote_id,mp_order_id),
    status=case p_outcome when 'approved' then 'confirmed' when 'rejected' then 'cancelled' else status end,updated_at=now()
    where id=p_id returning * into o;
  end if;
 elsif p_action<>'status' or p_action is null then raise exception 'Operación inválida';
 end if;
 return shop_live.order_json(o)||pg_catalog.jsonb_build_object('canSubmit',allowed);
end$$;
create function public.icmx_live_shop_mp(p_user uuid,p_id uuid,p_action text,p_outcome text default null,p_remote_id text default null)
 returns jsonb language sql security invoker set search_path='' as $$select shop_live.mp_operation(p_user,p_id,p_action,p_outcome,p_remote_id)$$;
revoke execute on function shop_live.mp_operation(uuid,uuid,text,text,text),public.icmx_live_shop_mp(uuid,uuid,text,text,text) from public,anon,authenticated;
grant usage on schema shop_live to service_role;
grant execute on function shop_live.mp_operation(uuid,uuid,text,text,text),public.icmx_live_shop_mp(uuid,uuid,text,text,text) to service_role;
-- Isolated LIVE STORE ONLY. Shipping quotes are verified server-side before reserving an order.
alter table shop_live.orders add column if not exists shipping_cost integer not null default 0 check(shipping_cost>=0 and shipping_cost<=10000000),
 add column if not exists shipping_details jsonb,
 add column if not exists delivery jsonb;
create or replace function shop_live.order_json(o shop_live.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,
 'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,'shipping',o.shipping_details,'delivery',o.delivery,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,
 'mpState',o.mp_state,'mpOrderId',o.mp_order_id)
$$;
-- This function is called only by the authenticated Edge Function after HMAC verification.
create function public.icmx_live_shop_place_shipping(p_user uuid,p_id uuid,p_method text,p_items jsonb,p_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; old_claim text; j jsonb;
begin
 if p_user is null or not exists(select 1 from shop_live.admins where user_id=p_user) then raise exception 'Acceso de tienda requerido' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<=0 or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'rateId' is null or p_shipping->>'quoteId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
 perform shop_live.lock_inventory();
 select * into o from shop_live.orders where id=p_id;
 if found then
  if o.owner_id<>p_user or o.shipping_cost<>p_shipping_cost or o.shipping_details is distinct from p_shipping or o.delivery is distinct from p_delivery then raise exception 'Identificador de pedido ya utilizado';end if;
 end if;
 old_claim:=current_setting('request.jwt.claim.sub',true);
 perform set_config('request.jwt.claim.sub',p_user::text,true);
 j:=shop_live.place(p_id,p_method,p_items,p_subtotal);
 perform set_config('request.jwt.claim.sub',coalesce(old_claim,''),true);
 update shop_live.orders set shipping_cost=p_shipping_cost,shipping_details=p_shipping,delivery=p_delivery where id=p_id and owner_id=p_user returning * into o;
 return shop_live.order_json(o);
end$$;
revoke execute on function public.icmx_live_shop_place_shipping(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_place_shipping(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb) to service_role;
-- LIVE STORE ONLY: verifies album identity externally; never writes to the album project.
alter table shop_live.orders alter column owner_id drop not null, add column album_user_id uuid,
 add constraint shop_live_order_identity check(num_nonnulls(owner_id,album_user_id)=1);
create index shop_live_orders_album_user_idx on shop_live.orders(album_user_id,created_at);
create or replace function shop_live.place(request_id uuid,p_method text,p_items jsonb,expected_subtotal integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_live.orders; inserted shop_live.orders;
begin
 perform shop_live.require_admin();
 if request_id is null or p_method is null or p_method<>'card' or expected_subtotal is null or expected_subtotal not between 1 and 100000000 then raise exception 'Pedido inválido';end if;
 if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido';end if;
 if pg_catalog.jsonb_array_length(p_items) not between 1 and 116 then raise exception 'Carrito inválido';end if;
 for x in select value from pg_catalog.jsonb_array_elements(p_items) loop
  if pg_catalog.jsonb_typeof(x)<>'object' or coalesce(x->>'id','')='' or coalesce(x->>'size','') not in ('S','M','L','XL') or coalesce(x->>'qty','') !~ '^[1-9][0-9]?$' then raise exception 'Cantidad o talla inválida';end if;
 end loop;
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'size',size,'qty',qty) order by id,size) into normalized
 from (select value->>'id' id,value->>'size' size,sum((value->>'qty')::int)::int qty from pg_catalog.jsonb_array_elements(p_items) group by 1,2) n;
 fingerprint_value:=pg_catalog.jsonb_build_array(p_method,normalized,expected_subtotal);
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into old from shop_live.orders where id=request_id;
 if found then
  if old.owner_id is distinct from auth.uid() or old.fingerprint<>fingerprint_value then raise exception 'Identificador ya utilizado';end if;
  return shop_live.order_json(old);
 end if;
 for x in select value from pg_catalog.jsonb_array_elements(normalized) loop
  select p.name,coalesce(p.offer_price,p.price) price,i.on_hand-i.reserved available into rec from shop_live.products p join shop_live.inventory i on i.product_id=p.id where p.id=x->>'id' and i.size=x->>'size' and p.active;
  if not found or (x->>'qty')::int>99 or rec.available<(x->>'qty')::int then raise exception 'Inventario cambió: revisa tu carrito';end if;
  total:=total+rec.price::bigint*(x->>'qty')::int;
  lines:=lines||pg_catalog.jsonb_build_array(x||pg_catalog.jsonb_build_object('name',rec.name,'unitPrice',rec.price));
 end loop;
 if total<>expected_subtotal then raise exception 'El precio cambió: revisa tu carrito';end if;
 for x in select value from pg_catalog.jsonb_array_elements(lines) loop
  update shop_live.inventory set reserved=reserved+(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
 end loop;
 insert into shop_live.orders(id,owner_id,method,items,subtotal,fingerprint,expires_at)
 values(request_id,auth.uid(),p_method,lines,total::int,fingerprint_value,now()+case when p_method='card' then interval '15 minutes' else interval '24 hours' end)
 returning * into inserted;
 return shop_live.order_json(inserted);
end$$;
create or replace function public.icmx_live_shop_place_shipping(p_user uuid,p_id uuid,p_method text,p_items jsonb,p_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; old_claim text; j jsonb;
begin
 if p_user is null or not exists(select 1 from shop_live.admins where user_id=p_user) then raise exception 'Acceso de tienda requerido' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<=0 or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'rateId' is null or p_shipping->>'quoteId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
 perform shop_live.lock_inventory();
 select * into o from shop_live.orders where id=p_id;
 if found then
  if o.owner_id is distinct from p_user or o.shipping_cost<>p_shipping_cost or o.shipping_details is distinct from p_shipping or o.delivery is distinct from p_delivery then raise exception 'Identificador de pedido ya utilizado';end if;
 end if;
 old_claim:=current_setting('request.jwt.claim.sub',true);
 perform set_config('request.jwt.claim.sub',p_user::text,true);
 j:=shop_live.place(p_id,p_method,p_items,p_subtotal);
 perform set_config('request.jwt.claim.sub',coalesce(old_claim,''),true);
 update shop_live.orders set shipping_cost=p_shipping_cost,shipping_details=p_shipping,delivery=p_delivery where id=p_id and owner_id=p_user returning * into o;
 return shop_live.order_json(o);
end$$;
create function public.icmx_live_shop_buyer_place(p_user uuid,request_id uuid,p_method text,p_items jsonb,expected_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_live.orders; inserted shop_live.orders;
begin
 if p_user is null then raise exception 'Identidad del álbum inválida' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<=0 or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'quoteId' is null or p_shipping->>'rateId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
 if request_id is null or p_method is null or p_method<>'card' or expected_subtotal is null or expected_subtotal not between 1 and 100000000 then raise exception 'Pedido inválido';end if;
 if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido';end if;
 if pg_catalog.jsonb_array_length(p_items) not between 1 and 116 then raise exception 'Carrito inválido';end if;
 for x in select value from pg_catalog.jsonb_array_elements(p_items) loop
  if pg_catalog.jsonb_typeof(x)<>'object' or coalesce(x->>'id','')='' or coalesce(x->>'size','') not in ('S','M','L','XL') or coalesce(x->>'qty','') !~ '^[1-9][0-9]?$' then raise exception 'Cantidad o talla inválida';end if;
 end loop;
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'size',size,'qty',qty) order by id,size) into normalized
 from (select value->>'id' id,value->>'size' size,sum((value->>'qty')::int)::int qty from pg_catalog.jsonb_array_elements(p_items) group by 1,2) n;
 fingerprint_value:=pg_catalog.jsonb_build_array(p_method,normalized,expected_subtotal);
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into old from shop_live.orders where id=request_id;
 if found then
  if old.album_user_id is distinct from p_user or old.fingerprint is distinct from fingerprint_value or old.shipping_cost<>p_shipping_cost or old.shipping_details is distinct from p_shipping or old.delivery is distinct from p_delivery then raise exception 'Identificador ya utilizado';end if;
  return shop_live.order_json(old);
 end if;
 if (select count(*) from shop_live.orders where album_user_id=p_user and status='pending')>=2 then raise exception 'Tienes pedidos pendientes. Consulta su estado antes de crear otro.';end if;
 if (select count(*) from shop_live.orders where album_user_id=p_user and created_at>now()-interval '24 hours')>=10 then raise exception 'Límite temporal de pedidos.';end if;
 if (select sum((value->>'qty')::int) from jsonb_array_elements(normalized))>20 then raise exception 'Cantidad inválida';end if;
 for x in select value from pg_catalog.jsonb_array_elements(normalized) loop
  select p.name,coalesce(p.offer_price,p.price) price,i.on_hand-i.reserved available into rec from shop_live.products p join shop_live.inventory i on i.product_id=p.id where p.id=x->>'id' and i.size=x->>'size' and p.active;
  if not found or (x->>'qty')::int>99 or rec.available<(x->>'qty')::int then raise exception 'Inventario cambió: revisa tu carrito';end if;
  total:=total+rec.price::bigint*(x->>'qty')::int;
  lines:=lines||pg_catalog.jsonb_build_array(x||pg_catalog.jsonb_build_object('name',rec.name,'unitPrice',rec.price));
 end loop;
 if total<>expected_subtotal then raise exception 'El precio cambió: revisa tu carrito';end if;
 for x in select value from pg_catalog.jsonb_array_elements(lines) loop
  update shop_live.inventory set reserved=reserved+(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
 end loop;
 insert into shop_live.orders(id,album_user_id,method,items,subtotal,fingerprint,expires_at,shipping_cost,shipping_details,delivery)
 values(request_id,p_user,p_method,lines,total::int,fingerprint_value,now()+case when p_method='card' then interval '15 minutes' else interval '24 hours' end,p_shipping_cost,p_shipping,p_delivery)
 returning * into inserted;
 return shop_live.order_json(inserted);
end$$;
create or replace function shop_live.mp_operation(p_user uuid,p_id uuid,p_action text,p_outcome text,p_remote_id text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; x jsonb; allowed boolean:=false;
begin
 if p_user is null or not exists(select 1 from shop_live.admins where user_id=p_user) then raise exception 'Acceso de tienda requerido' using errcode='42501';end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id and (owner_id=p_user or (album_user_id is not null and p_action<>'start')) and method='card';
 if not found then raise exception 'Pedido de tarjeta no encontrado';end if;
 if p_action='start' then
  if o.status='pending' and o.mp_state is null then
   update shop_live.orders set mp_state='sending',updated_at=now() where id=p_id returning * into o;
   allowed:=true;
  end if;
 elsif p_action='result' then
  if o.status='pending' and o.mp_state in ('sending','review') then
   if p_remote_id is not null and o.mp_order_id is not null and o.mp_order_id<>p_remote_id then raise exception 'Referencia incompatible';end if;
   if p_outcome not in ('review','approved','rejected') or p_outcome is null or (p_outcome in ('approved','rejected') and p_remote_id is null) then raise exception 'Resultado inválido';end if;
   if p_outcome in ('approved','rejected') then
    for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
     update shop_live.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_outcome='approved' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
    end loop;
   end if;
   update shop_live.orders set mp_state=p_outcome,mp_order_id=coalesce(p_remote_id,mp_order_id),
    status=case p_outcome when 'approved' then 'confirmed' when 'rejected' then 'cancelled' else status end,updated_at=now()
    where id=p_id returning * into o;
  end if;
 elsif p_action<>'status' or p_action is null then raise exception 'Operación inválida';
 end if;
 return shop_live.order_json(o)||pg_catalog.jsonb_build_object('canSubmit',allowed);
end$$;
create function public.icmx_live_shop_buyer_mp(p_user uuid,p_id uuid,p_action text,p_outcome text,p_remote_id text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare o shop_live.orders; x jsonb; allowed boolean:=false;
begin
 if p_user is null then raise exception 'Acceso de álbum requerido' using errcode='42501';end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id and album_user_id=p_user and method='card';
 if not found then raise exception 'Pedido de tarjeta no encontrado';end if;
 if p_action='start' then
  if o.status='pending' and o.mp_state is null then
   update shop_live.orders set mp_state='sending',updated_at=now() where id=p_id returning * into o;
   allowed:=true;
  end if;
 elsif p_action='result' then
  if o.status='pending' and o.mp_state in ('sending','review') then
   if p_remote_id is not null and o.mp_order_id is not null and o.mp_order_id<>p_remote_id then raise exception 'Referencia incompatible';end if;
   if p_outcome not in ('review','approved','rejected') or p_outcome is null or (p_outcome in ('approved','rejected') and p_remote_id is null) then raise exception 'Resultado inválido';end if;
   if p_outcome in ('approved','rejected') then
    for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
     update shop_live.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_outcome='approved' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
    end loop;
   end if;
   update shop_live.orders set mp_state=p_outcome,mp_order_id=coalesce(p_remote_id,mp_order_id),
    status=case p_outcome when 'approved' then 'confirmed' when 'rejected' then 'cancelled' else status end,updated_at=now()
    where id=p_id returning * into o;
  end if;
 elsif p_action<>'status' or p_action is null then raise exception 'Operación inválida';
 end if;
 return shop_live.order_json(o)||pg_catalog.jsonb_build_object('canSubmit',allowed);
end$$;
create table shop_live.buyer_quote_limits (album_user_id uuid primary key, window_start timestamptz not null, attempts integer not null check(attempts>0));
alter table shop_live.buyer_quote_limits enable row level security;
revoke all on shop_live.buyer_quote_limits from public,anon,authenticated;
create function public.icmx_live_shop_buyer_quote_guard(p_user uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_user is null then return false;end if;
 delete from shop_live.buyer_quote_limits where window_start<now()-interval '1 day';
 insert into shop_live.buyer_quote_limits(album_user_id,window_start,attempts) values(p_user,now(),1)
 on conflict(album_user_id) do update set attempts=case when shop_live.buyer_quote_limits.window_start<=now()-interval '10 minutes' then 1 else shop_live.buyer_quote_limits.attempts+1 end,
 window_start=case when shop_live.buyer_quote_limits.window_start<=now()-interval '10 minutes' then now() else shop_live.buyer_quote_limits.window_start end
 returning attempts into n;
 return n<=8;
end$$;

revoke execute on function public.icmx_live_shop_buyer_place(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb),public.icmx_live_shop_buyer_mp(uuid,uuid,text,text,text),public.icmx_live_shop_buyer_quote_guard(uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_buyer_place(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb),public.icmx_live_shop_buyer_mp(uuid,uuid,text,text,text),public.icmx_live_shop_buyer_quote_guard(uuid) to service_role;

-- Live configuration: never activate sales merely by installing this schema.
create table if not exists shop_live.settings(singleton boolean primary key default true check(singleton), sales_enabled boolean not null default false);

alter table shop_live.settings enable row level security;
revoke all on shop_live.settings from public,anon,authenticated;
create function shop_live.is_open() returns boolean language sql stable security definer set search_path='' as $$select coalesce((select sales_enabled from shop_live.settings where singleton),false)$$;
revoke execute on function shop_live.is_open() from public,anon,authenticated;
grant execute on function shop_live.is_open() to anon,authenticated,service_role;
create function public.icmx_live_shop_status() returns boolean language sql stable security invoker set search_path='' as $$select shop_live.is_open()$$;
revoke execute on function public.icmx_live_shop_status() from public,anon,authenticated;
grant execute on function public.icmx_live_shop_status() to anon,authenticated,service_role;
create function shop_live.enforce_sales_gate() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or (tg_op='UPDATE' and old.mp_state is null and new.mp_state='sending') then
  if not shop_live.is_open() then raise exception 'La tienda aún no está abierta.';end if;
  if new.album_user_id is null or new.method is distinct from 'card' or new.shipping_cost<=0 or new.delivery is null or new.shipping_details is null then raise exception 'Pedido sin cuenta registrada o sin envío válido.';end if;
 end if;
 return new;
end$$;
revoke execute on function shop_live.enforce_sales_gate() from public,anon,authenticated;
create trigger live_sales_gate before insert or update of mp_state on shop_live.orders for each row execute function shop_live.enforce_sales_gate();
-- No client or administrator can reserve an order bypassing the trusted shipping function.
revoke execute on function shop_live.place(uuid,text,jsonb,integer),public.icmx_live_shop_place(uuid,text,jsonb,integer) from public,anon,authenticated;
revoke execute on function public.icmx_live_shop_place_shipping(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb) from service_role,public,anon,authenticated;
-- Reuse the already verified shop administrator account. Never copy orders or test stock.
insert into shop_live.admins(user_id) select user_id from shop_lab.admins on conflict do nothing;
-- Manual fulfillment: no Skydropx shipment purchase endpoint is deployed for live sales.
alter table shop_live.orders add column tracking_number text, add column tracking_carrier text, add column shipped_at timestamptz;
create or replace function shop_live.order_json(o shop_live.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,
 'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,'shipping',o.shipping_details,'delivery',o.delivery,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,
 'mpState',o.mp_state,'mpOrderId',o.mp_order_id,'trackingNumber',o.tracking_number,'trackingCarrier',o.tracking_carrier,'shippedAt',(extract(epoch from o.shipped_at)*1000)::bigint)
$$;
create or replace function shop_live.admin_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare products jsonb;orders jsonb;
begin
 perform shop_live.require_admin();products:=shop_live.catalog(true);
 select coalesce(pg_catalog.jsonb_agg(shop_live.order_json(o) order by o.created_at desc),'[]'::jsonb) into orders from shop_live.orders o;
 return pg_catalog.jsonb_build_object('products',products,'orders',orders,'salesEnabled',shop_live.is_open());
end$$;
create function shop_live.record_shipment(p_id uuid,p_carrier text,p_tracking text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;
begin
 perform shop_live.require_admin();perform shop_live.lock_inventory();
 select * into o from shop_live.orders where id=p_id;
 if not found or o.mp_state is distinct from 'approved' or o.status not in ('confirmed','shipped') then raise exception 'El pedido debe estar pagado.';end if;
 p_carrier:=btrim(p_carrier);p_tracking:=btrim(p_tracking);
 if length(coalesce(p_carrier,'')) not between 2 and 80 or length(coalesce(p_tracking,'')) not between 5 and 100 or p_tracking !~ '^[A-Za-z0-9 -]+$' then raise exception 'Completa paquetería y número de rastreo.';end if;
 if o.status='shipped' then
  if o.tracking_number=p_tracking and o.tracking_carrier=p_carrier then return shop_live.order_json(o);end if;
  raise exception 'El pedido ya tiene un envío registrado.';
 end if;
 update shop_live.orders set status='shipped',tracking_number=p_tracking,tracking_carrier=p_carrier,shipped_at=now(),updated_at=now() where id=p_id returning * into o;
 return shop_live.order_json(o);
end$$;
revoke execute on function shop_live.record_shipment(uuid,text,text) from public,anon,authenticated;
grant execute on function shop_live.record_shipment(uuid,text,text) to authenticated;
create function public.icmx_live_shop_record_shipment(p_id uuid,p_carrier text,p_tracking text) returns jsonb language sql security invoker set search_path='' as $$select shop_live.record_shipment(p_id,p_carrier,p_tracking)$$;
revoke execute on function public.icmx_live_shop_record_shipment(uuid,text,text) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_record_shipment(uuid,text,text) to authenticated;
-- Remove raw transition entirely: paid orders are changed by Mercado Pago reconciliation, not a button.
revoke execute on function shop_live.transition(uuid,text),public.icmx_live_shop_transition(uuid,text) from public,anon,authenticated;

commit;
