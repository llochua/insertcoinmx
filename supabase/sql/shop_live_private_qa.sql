begin;
create table shop_live.qa_buyers(album_user_id uuid primary key, expires_at timestamptz not null);
alter table shop_live.qa_buyers enable row level security;
revoke all on shop_live.qa_buyers from public,anon,authenticated;
create function shop_live.can_buy(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
select shop_live.is_open() or exists(select 1 from shop_live.qa_buyers where album_user_id=p_user and expires_at>now())$$;
revoke execute on function shop_live.can_buy(uuid) from public,anon,authenticated;
grant execute on function shop_live.can_buy(uuid) to service_role;
create function public.icmx_live_shop_buyer_access(p_user uuid) returns boolean language sql stable security invoker set search_path='' as $$select shop_live.can_buy(p_user)$$;
revoke execute on function public.icmx_live_shop_buyer_access(uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_buyer_access(uuid) to service_role;
create or replace function shop_live.enforce_sales_gate() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or (tg_op='UPDATE' and old.mp_state is null and new.mp_state='sending') then
  if not shop_live.can_buy(new.album_user_id) then raise exception 'La tienda aún no está abierta.';end if;
  if new.album_user_id is null or new.method is distinct from 'card' or new.shipping_cost<=0 or new.delivery is null or new.shipping_details is null then raise exception 'Pedido sin cuenta registrada o sin envío válido.';end if;
  if not shop_live.is_open() then
   if (select coalesce(sum((x->>'qty')::integer),0) from jsonb_array_elements(new.items) x)<>1 then raise exception 'La validación privada permite una sola playera.';end if;
   if exists(select 1 from shop_live.orders where album_user_id=new.album_user_id and id<>new.id and status in ('pending','confirmed','shipped')) then raise exception 'Ya existe una compra de validación. Consulta ese pedido.';end if;
  end if;
 end if;
 return new;
end$$;
commit;
