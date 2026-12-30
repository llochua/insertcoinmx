-- Máximo 5 playeras apartadas sin pagar por cuenta, sumando todos sus pedidos pendientes.
-- Aplica a tarjeta, transferencia, depósito y cartas: todos los caminos insertan en shop_live.orders.
-- Los pedidos pendientes que ya existan no se tocan. Se puede aplicar más de una vez.
begin;
create or replace function shop_live.enforce_hold_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare held bigint;asked bigint;
begin
 perform shop_live.lock_inventory();
 select coalesce(sum((x->>'qty')::integer),0) into asked from pg_catalog.jsonb_array_elements(new.items) x;
 if asked>5 then raise exception 'Máximo 5 playeras por pedido.';end if;
 select coalesce(sum((x->>'qty')::integer),0) into held from shop_live.orders o cross join lateral pg_catalog.jsonb_array_elements(o.items) x
  where o.album_user_id=new.album_user_id and o.id<>new.id and o.status='pending';
 if held+asked>5 then raise exception 'Puedes apartar hasta 5 playeras sin pagar. Paga o cancela tu pedido pendiente.';end if;
 return new;
end$$;
revoke all on function shop_live.enforce_hold_limit() from public,anon,authenticated;
drop trigger if exists hold_limit on shop_live.orders;
create trigger hold_limit before insert on shop_live.orders for each row when (new.status='pending') execute function shop_live.enforce_hold_limit();
commit;
-- Reversa: drop trigger hold_limit on shop_live.orders; drop function shop_live.enforce_hold_limit();
