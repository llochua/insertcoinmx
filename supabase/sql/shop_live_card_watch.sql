-- Vigilancia de pagos con tarjeta: consulta sola a Mercado Pago los pedidos sin resultado.
-- Aplicar después de shop_live_free_shipping_tbd.sql / live_free_local_only. Se puede repetir.
create or replace function shop_live.card_due() returns boolean language sql stable set search_path to '' as $$
 select exists(select 1 from shop_live.orders where method='card' and status='pending' and mp_state in ('sending','review') and album_user_id is not null
  and updated_at<now()-case when created_at>now()-interval '2 hours' then interval '60 seconds' else interval '15 minutes' end)
$$;
-- Toma los pedidos por revisar y marca la hora: dos llamadas seguidas no repiten la consulta.
create or replace function public.icmx_live_shop_card_claim(p_limit integer default 10) returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb;
begin
 with due as (select id from shop_live.orders where method='card' and status='pending' and mp_state in ('sending','review') and album_user_id is not null
   and updated_at<now()-case when created_at>now()-interval '2 hours' then interval '60 seconds' else interval '15 minutes' end
   order by updated_at limit least(greatest(p_limit,1),20) for update skip locked),
 t as (update shop_live.orders o set updated_at=now() from due where o.id=due.id returning o.id,o.album_user_id)
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'user',album_user_id)),'[]'::jsonb) into r from t;
 return r;
end$$;
-- Mercado Pago no aceptó la solicitud (error 400): no existe cobro. Suelta piezas y carta.
create or replace function public.icmx_live_shop_card_not_sent(p_user uuid,p_id uuid) returns jsonb language plpgsql security definer set search_path to '' as $$
declare o shop_live.orders;x jsonb;
begin
 if p_user is null then raise exception 'Identidad requerida';end if;
 perform shop_live.lock_inventory();
 select * into o from shop_live.orders where id=p_id and album_user_id=p_user and method='card' for update;
 if not found then raise exception 'Pedido no encontrado' using errcode='42501';end if;
 if o.status='pending' and o.mp_state='sending' and o.mp_order_id is null then
  for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
   update shop_live.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_live.orders set status='cancelled',mp_state='rejected',updated_at=now() where id=p_id returning * into o;
 end if;
 return shop_live.order_json(o);
end$$;
revoke all on function shop_live.card_due() from public,anon,authenticated;
revoke all on function public.icmx_live_shop_card_claim(integer),public.icmx_live_shop_card_not_sent(uuid,uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_card_claim(integer),public.icmx_live_shop_card_not_sent(uuid,uuid) to service_role;
