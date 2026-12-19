-- LAB only: verifies album identity externally; never writes to the album project.
begin;
alter table shop_lab.orders alter column owner_id drop not null, add column album_user_id uuid,
 add constraint shop_lab_order_identity check(num_nonnulls(owner_id,album_user_id)=1);
create index shop_lab_orders_album_user_idx on shop_lab.orders(album_user_id,created_at);
create or replace function shop_lab.place(request_id uuid,p_method text,p_items jsonb,expected_subtotal integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_lab.orders; inserted shop_lab.orders;
begin
 perform shop_lab.require_admin();
 if request_id is null or p_method is null or p_method not in ('card','transfer','deposit') or expected_subtotal is null or expected_subtotal not between 1 and 100000000 then raise exception 'Pedido inválido';end if;
 if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido';end if;
 if pg_catalog.jsonb_array_length(p_items) not between 1 and 116 then raise exception 'Carrito inválido';end if;
 for x in select value from pg_catalog.jsonb_array_elements(p_items) loop
  if pg_catalog.jsonb_typeof(x)<>'object' or coalesce(x->>'id','')='' or coalesce(x->>'size','') not in ('S','M','L','XL') or coalesce(x->>'qty','') !~ '^[1-9][0-9]?$' then raise exception 'Cantidad o talla inválida';end if;
 end loop;
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'size',size,'qty',qty) order by id,size) into normalized
 from (select value->>'id' id,value->>'size' size,sum((value->>'qty')::int)::int qty from pg_catalog.jsonb_array_elements(p_items) group by 1,2) n;
 fingerprint_value:=pg_catalog.jsonb_build_array(p_method,normalized,expected_subtotal);
 perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select * into old from shop_lab.orders where id=request_id;
 if found then
  if old.owner_id is distinct from auth.uid() or old.fingerprint<>fingerprint_value then raise exception 'Identificador ya utilizado';end if;
  return shop_lab.order_json(old);
 end if;
 for x in select value from pg_catalog.jsonb_array_elements(normalized) loop
  select p.name,coalesce(p.offer_price,p.price) price,i.on_hand-i.reserved available into rec from shop_lab.products p join shop_lab.inventory i on i.product_id=p.id where p.id=x->>'id' and i.size=x->>'size' and p.active;
  if not found or (x->>'qty')::int>99 or rec.available<(x->>'qty')::int then raise exception 'Inventario cambió: revisa tu carrito';end if;
  total:=total+rec.price::bigint*(x->>'qty')::int;
  lines:=lines||pg_catalog.jsonb_build_array(x||pg_catalog.jsonb_build_object('name',rec.name,'unitPrice',rec.price));
 end loop;
 if total<>expected_subtotal then raise exception 'El precio cambió: revisa tu carrito';end if;
 for x in select value from pg_catalog.jsonb_array_elements(lines) loop
  update shop_lab.inventory set reserved=reserved+(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
 end loop;
 insert into shop_lab.orders(id,owner_id,method,items,subtotal,fingerprint,expires_at)
 values(request_id,auth.uid(),p_method,lines,total::int,fingerprint_value,now()+case when p_method='card' then interval '15 minutes' else interval '24 hours' end)
 returning * into inserted;
 return shop_lab.order_json(inserted);
end$$;
create or replace function public.icmx_lab_shop_place_shipping(p_user uuid,p_id uuid,p_method text,p_items jsonb,p_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders; old_claim text; j jsonb;
begin
 if p_user is null or not exists(select 1 from shop_lab.admins where user_id=p_user) then raise exception 'Acceso LAB requerido' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<=0 or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'rateId' is null or p_shipping->>'quoteId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
 perform shop_lab.lock_inventory();
 select * into o from shop_lab.orders where id=p_id;
 if found then
  if o.owner_id is distinct from p_user or o.shipping_cost<>p_shipping_cost or o.shipping_details is distinct from p_shipping or o.delivery is distinct from p_delivery then raise exception 'Identificador de pedido ya utilizado';end if;
 end if;
 old_claim:=current_setting('request.jwt.claim.sub',true);
 perform set_config('request.jwt.claim.sub',p_user::text,true);
 j:=shop_lab.place(p_id,p_method,p_items,p_subtotal);
 perform set_config('request.jwt.claim.sub',coalesce(old_claim,''),true);
 update shop_lab.orders set shipping_cost=p_shipping_cost,shipping_details=p_shipping,delivery=p_delivery where id=p_id and owner_id=p_user returning * into o;
 return shop_lab.order_json(o);
end$$;
create function public.icmx_lab_shop_buyer_place(p_user uuid,request_id uuid,p_method text,p_items jsonb,expected_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_lab.orders; inserted shop_lab.orders;
begin
 if p_user is null then raise exception 'Identidad del álbum inválida' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<=0 or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'quoteId' is null or p_shipping->>'rateId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
 if request_id is null or p_method is null or p_method not in ('card','transfer','deposit') or expected_subtotal is null or expected_subtotal not between 1 and 100000000 then raise exception 'Pedido inválido';end if;
 if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido';end if;
 if pg_catalog.jsonb_array_length(p_items) not between 1 and 116 then raise exception 'Carrito inválido';end if;
 for x in select value from pg_catalog.jsonb_array_elements(p_items) loop
  if pg_catalog.jsonb_typeof(x)<>'object' or coalesce(x->>'id','')='' or coalesce(x->>'size','') not in ('S','M','L','XL') or coalesce(x->>'qty','') !~ '^[1-9][0-9]?$' then raise exception 'Cantidad o talla inválida';end if;
 end loop;
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'size',size,'qty',qty) order by id,size) into normalized
 from (select value->>'id' id,value->>'size' size,sum((value->>'qty')::int)::int qty from pg_catalog.jsonb_array_elements(p_items) group by 1,2) n;
 fingerprint_value:=pg_catalog.jsonb_build_array(p_method,normalized,expected_subtotal);
 perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select * into old from shop_lab.orders where id=request_id;
 if found then
  if old.album_user_id is distinct from p_user or old.fingerprint is distinct from fingerprint_value or old.shipping_cost<>p_shipping_cost or old.shipping_details is distinct from p_shipping or old.delivery is distinct from p_delivery then raise exception 'Identificador ya utilizado';end if;
  return shop_lab.order_json(old);
 end if;
 if (select count(*) from shop_lab.orders where album_user_id=p_user and status='pending')>=2 then raise exception 'Tienes pedidos pendientes. Consulta su estado antes de crear otro.';end if;
 if (select count(*) from shop_lab.orders where album_user_id=p_user and created_at>now()-interval '24 hours')>=10 then raise exception 'Límite temporal de pedidos.';end if;
 if (select sum((value->>'qty')::int) from jsonb_array_elements(normalized))>20 then raise exception 'Cantidad inválida';end if;
 for x in select value from pg_catalog.jsonb_array_elements(normalized) loop
  select p.name,coalesce(p.offer_price,p.price) price,i.on_hand-i.reserved available into rec from shop_lab.products p join shop_lab.inventory i on i.product_id=p.id where p.id=x->>'id' and i.size=x->>'size' and p.active;
  if not found or (x->>'qty')::int>99 or rec.available<(x->>'qty')::int then raise exception 'Inventario cambió: revisa tu carrito';end if;
  total:=total+rec.price::bigint*(x->>'qty')::int;
  lines:=lines||pg_catalog.jsonb_build_array(x||pg_catalog.jsonb_build_object('name',rec.name,'unitPrice',rec.price));
 end loop;
 if total<>expected_subtotal then raise exception 'El precio cambió: revisa tu carrito';end if;
 for x in select value from pg_catalog.jsonb_array_elements(lines) loop
  update shop_lab.inventory set reserved=reserved+(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
 end loop;
 insert into shop_lab.orders(id,album_user_id,method,items,subtotal,fingerprint,expires_at,shipping_cost,shipping_details,delivery)
 values(request_id,p_user,p_method,lines,total::int,fingerprint_value,now()+case when p_method='card' then interval '15 minutes' else interval '24 hours' end,p_shipping_cost,p_shipping,p_delivery)
 returning * into inserted;
 return shop_lab.order_json(inserted);
end$$;
create or replace function shop_lab.mp_operation(p_user uuid,p_id uuid,p_action text,p_outcome text,p_remote_id text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders; x jsonb; allowed boolean:=false;
begin
 if p_user is null or not exists(select 1 from shop_lab.admins where user_id=p_user) then raise exception 'Acceso LAB requerido' using errcode='42501';end if;
 perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select * into o from shop_lab.orders where id=p_id and (owner_id=p_user or (album_user_id is not null and p_action<>'start')) and method='card';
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
create function public.icmx_lab_shop_buyer_mp(p_user uuid,p_id uuid,p_action text,p_outcome text,p_remote_id text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders; x jsonb; allowed boolean:=false;
begin
 if p_user is null then raise exception 'Acceso de álbum requerido' using errcode='42501';end if;
 perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select * into o from shop_lab.orders where id=p_id and album_user_id=p_user and method='card';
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
create table shop_lab.buyer_quote_limits (album_user_id uuid primary key, window_start timestamptz not null, attempts integer not null check(attempts>0));
alter table shop_lab.buyer_quote_limits enable row level security;
revoke all on shop_lab.buyer_quote_limits from public,anon,authenticated;
create function public.icmx_lab_shop_buyer_quote_guard(p_user uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_user is null then return false;end if;
 delete from shop_lab.buyer_quote_limits where window_start<now()-interval '1 day';
 insert into shop_lab.buyer_quote_limits(album_user_id,window_start,attempts) values(p_user,now(),1)
 on conflict(album_user_id) do update set attempts=case when shop_lab.buyer_quote_limits.window_start<=now()-interval '10 minutes' then 1 else shop_lab.buyer_quote_limits.attempts+1 end,
 window_start=case when shop_lab.buyer_quote_limits.window_start<=now()-interval '10 minutes' then now() else shop_lab.buyer_quote_limits.window_start end
 returning attempts into n;
 return n<=8;
end$$;

revoke execute on function public.icmx_lab_shop_buyer_place(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb),public.icmx_lab_shop_buyer_mp(uuid,uuid,text,text,text),public.icmx_lab_shop_buyer_quote_guard(uuid) from public,anon,authenticated;
grant execute on function public.icmx_lab_shop_buyer_place(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb),public.icmx_lab_shop_buyer_mp(uuid,uuid,text,text,text),public.icmx_lab_shop_buyer_quote_guard(uuid) to service_role;
commit;
