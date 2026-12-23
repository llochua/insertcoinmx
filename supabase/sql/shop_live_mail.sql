-- Correos automáticos de la tienda. Aditivo: no cambia precios, inventario ni la apertura de ventas.
-- Las direcciones de operación viven en shop_live.mail_config, nunca en este repositorio público.
begin;
create table if not exists shop_live.mail_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 from_address text not null check(from_address ~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$'),
 ops_to text not null, ops_cc text
);
alter table shop_live.mail_config enable row level security;
revoke all on shop_live.mail_config from public,anon,authenticated;
create table if not exists shop_live.mail_outbox (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references shop_live.orders(id) on delete restrict,
 event text not null check(event in ('manual_pending','payment_confirmed','shipped','tracking_updated','expired','cancelled')),
 audience text not null check(audience in ('buyer','operations')),
 event_key text not null default '',
 state text not null default 'queued' check(state in ('queued','sending','sent','failed','skipped')),
 attempts integer not null default 0,
 next_attempt_at timestamptz not null default now(),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 provider_id text, last_error text,
 unique(order_id,event,audience,event_key)
);
create index if not exists mail_outbox_due on shop_live.mail_outbox(next_attempt_at) where state in ('queued','sending');
alter table shop_live.mail_outbox enable row level security;
revoke all on shop_live.mail_outbox from public,anon,authenticated;

create or replace function shop_live.enqueue_mail() returns trigger language plpgsql security definer set search_path='' as $$
declare kind text; k text:=''; a text; paid boolean:=new.method in ('transfer','deposit') or new.mp_state='approved';
begin
 if tg_op='INSERT' then
  if new.status='pending' and new.method in ('transfer','deposit') then kind:='manual_pending';end if;
 elsif new.status is distinct from old.status then
  kind:=case when new.status='confirmed' and paid then 'payment_confirmed' when new.status='shipped' and paid then 'shipped'
   when new.status in ('expired','cancelled') and new.method in ('transfer','deposit') then new.status end;
 elsif new.status='shipped' and (new.tracking_number,new.tracking_carrier) is distinct from (old.tracking_number,old.tracking_carrier) then
  kind:='tracking_updated';k:=coalesce(new.tracking_carrier,'')||' '||coalesce(new.tracking_number,'');
 end if;
 if kind is null then return new;end if;
 foreach a in array case when kind in ('manual_pending','payment_confirmed') then array['buyer','operations'] else array['buyer'] end loop
  insert into shop_live.mail_outbox(order_id,event,audience,event_key) values(new.id,kind,a,k) on conflict do nothing;
 end loop;
 return new;
end$$;
revoke execute on function shop_live.enqueue_mail() from public,anon,authenticated;
drop trigger if exists enqueue_mail on shop_live.orders;
create trigger enqueue_mail after insert or update on shop_live.orders for each row execute function shop_live.enqueue_mail();

-- Toma correos pendientes con los datos vigentes del pedido. Solo el servidor puede llamarla.
create or replace function public.icmx_live_mail_claim(p_limit integer default 10) returns jsonb language plpgsql security definer set search_path='' as $$
declare c shop_live.mail_config; m shop_live.mail_outbox; o shop_live.orders; j jsonb; bank jsonb; result jsonb:='[]';
begin
 select * into c from shop_live.mail_config where singleton;
 if not found or not c.enabled then return result;end if;
 update shop_live.mail_outbox set state='failed',last_error='attempts',updated_at=now() where state='sending' and attempts>=6 and updated_at<now()-interval '10 minutes';
 for m in select * from shop_live.mail_outbox where attempts<6 and ((state='queued' and next_attempt_at<=now()) or (state='sending' and updated_at<now()-interval '10 minutes')) order by created_at limit least(greatest(coalesce(p_limit,10),1),20) for update skip locked loop
  select * into o from shop_live.orders where id=m.order_id;
  if m.event='manual_pending' and o.status<>'pending' then
   update shop_live.mail_outbox set state='skipped',updated_at=now() where id=m.id;continue;
  end if;
  update shop_live.mail_outbox set state='sending',attempts=attempts+1,updated_at=now() where id=m.id;
  j:=to_jsonb(o);bank:=null;
  if m.event='manual_pending' and m.audience='buyer' then select jsonb_build_object('bank',b.bank,'beneficiary',b.beneficiary,'number',case when o.method='transfer' then b.clabe else b.account_number end) into bank from shop_live.manual_payment_config b where singleton;end if;
  result:=result||jsonb_build_array(jsonb_build_object('id',m.id,'event',m.event,'audience',m.audience,
   'from',c.from_address,'to',case when m.audience='buyer' then o.delivery->>'email' else c.ops_to end,'cc',case when m.audience='operations' then c.ops_cc end,'replyTo',c.ops_to,
   'order',jsonb_build_object('id',o.id,'method',o.method,'items',o.items,'subtotal',o.subtotal,'discount',coalesce((j->>'discount')::integer,0),'couponPct',j->'coupon_pct','shipping',o.shipping_cost,'total',o.subtotal+o.shipping_cost,
    'expiresAt',o.expires_at,'name',o.delivery->>'name','carrier',coalesce(o.tracking_carrier,o.shipping_details->>'carrier'),'service',o.shipping_details->>'service','tracking',o.tracking_number,
    'address',case when m.audience='operations' or m.event='payment_confirmed' then o.delivery-'email' end,'bank',bank)));
 end loop;
 return result;
end$$;
create or replace function public.icmx_live_mail_finish(p_id uuid,p_provider_id text,p_error text,p_permanent boolean default false) returns void language sql security definer set search_path='' as $$
 update shop_live.mail_outbox set updated_at=now(),provider_id=coalesce(p_provider_id,provider_id),last_error=left(p_error,80),
  state=case when p_provider_id is not null then 'sent' when p_permanent or attempts>=6 then 'failed' else 'queued' end,
  next_attempt_at=now()+make_interval(mins=>least(60,(2^attempts)::integer)) where id=p_id and state='sending'
$$;
revoke execute on function public.icmx_live_mail_claim(integer),public.icmx_live_mail_finish(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.icmx_live_mail_claim(integer),public.icmx_live_mail_finish(uuid,text,text,boolean) to service_role;

-- Cada minuto: vence reservas y, si hay correos por salir, despierta la función de envío.
create or replace function shop_live.mail_due() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from shop_live.orders where status='pending' and expires_at<=now()) then perform shop_live.lock_inventory();perform shop_live.expire_orders();end if;
 return exists(select 1 from shop_live.mail_config where enabled) and exists(select 1 from shop_live.mail_outbox where attempts<6 and ((state='queued' and next_attempt_at<=now()) or (state='sending' and updated_at<now()-interval '10 minutes')));
end$$;
revoke execute on function shop_live.mail_due() from public,anon,authenticated;
commit;
