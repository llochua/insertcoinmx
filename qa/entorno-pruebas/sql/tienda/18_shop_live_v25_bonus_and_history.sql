-- PENDIENTE DE AUTORIZACIÓN DE JOS. Solo proyecto TIENDA. No abrir ventas.
-- Requires live_bonus_discount + live_delivery_tracking_review_v23 already installed.
-- Before deployment, put a new shared random >=32-byte hex secret in BOTH project Vaults
-- under ICMX_BONUS_BRIDGE_KEY. Never include the value in SQL files or client code.
begin;
-- Fail rather than silently change data if two bonus reservations already exist.
create unique index if not exists one_pending_bonus_per_buyer_v25
on shop_live.orders(album_user_id) where bonus_id is not null and status='pending';

-- Durable handoff: if Album loses the HTTP response after replacing a card,
-- the old card stays blocked and Album can reconstruct the exact successor on next read.
create table if not exists shop_live.bonus_retirements_v25 (
 old_id uuid primary key,
 album_user_id uuid not null,
 replacement jsonb not null,
 retired_at timestamptz not null default now(),
 check (jsonb_typeof(replacement)='object')
);
alter table shop_live.bonus_retirements_v25 enable row level security;
revoke all on shop_live.bonus_retirements_v25 from public,anon,authenticated;

create or replace function shop_live.bonus_state_v25(p_id uuid)
returns text language sql stable set search_path='' as $$
 select case
 when exists(select 1 from shop_live.bonus_retirements_v25 where old_id=p_id) then 'replaced'
 when exists(select 1 from shop_live.orders where bonus_id=p_id and status in ('confirmed','shipped')) then 'used'
 when exists(select 1 from shop_live.orders where bonus_id=p_id and status='pending' and (mp_state is not null or expires_at>now())) then 'reserved'
 else 'free' end
$$;
revoke execute on function shop_live.bonus_state_v25(uuid) from public,anon,authenticated;

-- Only the trusted shipping Edge Function needs this read.
create or replace function public.icmx_live_bonus_state(p_id uuid)
returns text language sql stable security definer set search_path='' as $$
 select shop_live.bonus_state_v25(p_id)
$$;
revoke execute on function public.icmx_live_bonus_state(uuid) from public,anon,authenticated;
grant execute on function public.icmx_live_bonus_state(uuid) to service_role;

-- Internal authenticated bridge via the high-entropy Vault secret; not a browser API.
-- A replacement and a reservation take the SAME inventory lock, so one must win.
create or replace function public.icmx_live_bonus_bridge_v25(p_id uuid,p_user uuid,p_key text,p_replacement jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare secret_value text; st text; handoff jsonb;
begin
 select decrypted_secret into secret_value from vault.decrypted_secrets where name='ICMX_BONUS_BRIDGE_KEY' limit 1;
 if secret_value is null or length(secret_value)<64 or p_key is distinct from secret_value or p_id is null or p_user is null then
  raise exception 'Acceso interno requerido' using errcode='42501';
 end if;
 if p_replacement is not null then
  perform shop_live.lock_inventory();
  perform shop_live.expire_orders();
 end if;
 -- Never return a successor belonging to a different account.
 if exists(select 1 from shop_live.orders where bonus_id=p_id and album_user_id is distinct from p_user)
 or exists(select 1 from shop_live.bonus_retirements_v25 where old_id=p_id and album_user_id<>p_user) then
  raise exception 'Carta inválida' using errcode='42501';
 end if;
 st:=shop_live.bonus_state_v25(p_id);
 if st='replaced' then
  select replacement into handoff from shop_live.bonus_retirements_v25 where old_id=p_id and album_user_id=p_user;
  return jsonb_build_object('state','replaced','replacement',handoff);
 end if;
 if st<>'free' or p_replacement is null then return jsonb_build_object('state',st);end if;
 if jsonb_typeof(p_replacement) is distinct from 'object'
 or coalesce(p_replacement->>'id','') !~ '^[0-9a-f-]{36}$'
 or (p_replacement->>'id')::uuid=p_id
 or coalesce(p_replacement->>'pct','') not in ('20','30','40')
 or coalesce(p_replacement->>'packId','')=''
 or length(p_replacement->>'packId')>256
 or coalesce(p_replacement->>'issuedAt','') !~ '^[0-9]{13}$'
 or coalesce(p_replacement->>'expiresAt','') !~ '^[0-9]{13}$'
 or (p_replacement->>'expiresAt')::bigint<=(extract(epoch from clock_timestamp())*1000)::bigint
 or (p_replacement->>'expiresAt')::bigint-(p_replacement->>'issuedAt')::bigint<>2592000000
 then raise exception 'Reemplazo inválido';end if;
 insert into shop_live.bonus_retirements_v25(old_id,album_user_id,replacement) values(p_id,p_user,p_replacement);
 return jsonb_build_object('state','replaced','replacement',p_replacement);
end$$;
revoke execute on function public.icmx_live_bonus_bridge_v25(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.icmx_live_bonus_bridge_v25(uuid,uuid,text,jsonb) to anon,service_role;

-- New service-only RPC. A stale checkout cannot claim a retired or expired card.
-- The original operation remains internal and performs the atomic inventory/price calculation.
create or replace function public.icmx_live_shop_buyer_place_bonus_v25(p_user uuid,request_id uuid,p_method text,p_items jsonb,expected_subtotal integer,p_shipping_cost integer,p_shipping jsonb,p_delivery jsonb,p_bonus_id uuid,p_pct integer,p_expires_at_ms bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare st text;
begin
 perform shop_live.lock_inventory();
 perform shop_live.expire_orders();
 if p_expires_at_ms is null or p_expires_at_ms<=(extract(epoch from clock_timestamp())*1000)::bigint then raise exception 'Tu carta de descuento ya no está vigente.';end if;
 st:=shop_live.bonus_state_v25(p_bonus_id);
 if st='replaced' or st='used' then raise exception 'Tu carta de descuento ya no está vigente.';end if;
 if st='reserved' and not exists(select 1 from shop_live.orders where id=request_id and album_user_id=p_user and bonus_id=p_bonus_id and status='pending') then raise exception 'Tu carta ya está en uso en otro pedido.';end if;
 if exists(select 1 from shop_live.orders where album_user_id=p_user and bonus_id is not null and status='pending' and id<>request_id) then raise exception 'Tienes una carta reservada en otro pedido.';end if;
 return public.icmx_live_shop_buyer_place_bonus(p_user,request_id,p_method,p_items,expected_subtotal,p_shipping_cost,p_shipping,p_delivery,p_bonus_id,p_pct);
end$$;
revoke execute on function public.icmx_live_shop_buyer_place_bonus_v25(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,integer,bigint) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_buyer_place_bonus_v25(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,integer,bigint) to service_role;
-- Legacy Edge version must not bypass the replacement guard after deployment.
revoke execute on function public.icmx_live_shop_buyer_place_bonus(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,integer) from public,anon,authenticated,service_role;

-- Bounded pagination; private data never leaves the trusted service-only RPC.
create or replace function public.icmx_live_shop_my_orders_v25(p_user uuid,p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
select coalesce(jsonb_agg(q.obj order by q.created_at desc,q.id desc),'[]'::jsonb) from (
 select jsonb_build_object('id',o.id,'method',o.method,
 'status',case when o.status='pending' and o.mp_state is null and o.expires_at<=now() then 'expired' else o.status end,
 'items',o.items,'subtotal',o.subtotal,'discount',o.discount,'couponPct',o.coupon_pct,'shippingCost',o.shipping_cost,'total',o.subtotal+o.shipping_cost,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,
 'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint,'mpState',o.mp_state,
 'trackingCarrier',coalesce(o.tracking_carrier,o.shipping_details->>'carrier'),'trackingNumber',o.tracking_number) obj,o.created_at,o.id
 from shop_live.orders o where p_user is not null and o.album_user_id=p_user
 order by o.created_at desc,o.id desc limit 20 offset least(greatest(coalesce(p_offset,0),0),10000)) q
$$;
revoke execute on function public.icmx_live_shop_my_orders_v25(uuid,integer) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_my_orders_v25(uuid,integer) to service_role;
commit;
