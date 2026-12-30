begin;
create function public.icmx_live_shop_cancel_unpaid_card(p_user uuid,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_live.orders;x jsonb;
begin
 if p_user is null then raise exception 'Identidad requerida';end if;
 perform shop_live.lock_inventory();perform shop_live.expire_orders();
 select * into o from shop_live.orders where id=p_id and album_user_id=p_user and method='card';
 if not found then raise exception 'Pedido no encontrado' using errcode='42501';end if;
 if o.mp_state is not null or o.mp_order_id is not null or o.status not in ('pending','cancelled','expired') then raise exception 'Consulta Mercado Pago antes de cambiar el método.';end if;
 if o.status='pending' then
  for x in select value from jsonb_array_elements(o.items) loop
   update shop_live.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_live.orders set status='cancelled',updated_at=now() where id=p_id returning * into o;
 end if;
 return shop_live.order_json(o)-'delivery';
end$$;
revoke execute on function public.icmx_live_shop_cancel_unpaid_card(uuid,uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_cancel_unpaid_card(uuid,uuid) to service_role;
commit;
