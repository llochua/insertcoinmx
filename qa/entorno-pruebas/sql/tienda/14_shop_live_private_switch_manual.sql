begin;
create or replace function public.icmx_live_shop_buyer_place(p_user uuid,request_id uuid,p_method text,p_items jsonb,expected_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_live.orders; inserted shop_live.orders;
begin
 if p_user is null then raise exception 'Identidad del álbum inválida' using errcode='42501';end if;
 if p_shipping_cost is null or p_shipping_cost<=0 or p_shipping_cost>10000000 or jsonb_typeof(p_shipping) is distinct from 'object' or jsonb_typeof(p_delivery) is distinct from 'object' or p_shipping->>'quoteId' is null or p_shipping->>'rateId' is null or coalesce(p_delivery->>'postalCode','') !~ '^[0-9]{5}$' then raise exception 'Cotización inválida';end if;
 if request_id is null or p_method is null or p_method not in ('card','transfer','deposit') or expected_subtotal is null or expected_subtotal not between 1 and 100000000 then raise exception 'Pedido inválido';end if;
 if p_method in ('transfer','deposit') and not exists(select 1 from shop_live.manual_payment_config where singleton) then raise exception 'Pago manual no configurado';end if;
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
 -- In private QA, a new manual checkout replaces only an unpaid card reservation.
 -- Incoming payment is never touched; this is atomic with the new reservation.
 if not shop_live.is_open() and p_method in ('transfer','deposit') then
  for old in select * from shop_live.orders where album_user_id=p_user and method='card' and status='pending' and mp_state is null and mp_order_id is null loop
   perform public.icmx_live_shop_cancel_unpaid_card(p_user,old.id);
  end loop;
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
commit;
