-- LAB only. No backfill, no network calls, no email destinations, no automatic dispatch.
-- Future delivery worker must explicitly enable sending, verify destinations, and
-- use the durable event ID as the Resend idempotency key.
create table shop_lab.order_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references shop_lab.orders(id) on delete cascade,
  event text not null check (event in ('manual_pending','payment_confirmed','shipped','expired','cancelled')),
  audience text not null check (audience in ('buyer','operations')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  state text not null default 'held' check (state in ('held','queued','sending','accepted','delivered','failed','skipped')),
  attempts integer not null default 0 check (attempts >= 0),
  provider_id text,
  last_error_code text,
  accepted_at timestamptz,
  delivered_at timestamptz,
  unique(order_id,event,audience)
);
alter table shop_lab.order_notification_outbox enable row level security;
revoke all on shop_lab.order_notification_outbox from public, anon, authenticated, service_role;
create index shop_lab_notification_state_idx on shop_lab.order_notification_outbox(state,created_at);

create function shop_lab.enqueue_order_notification() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  kind text;
  audiences text[];
  recipient text;
  snapshot jsonb;
begin
  -- Ignore any update that does not change the order's lifecycle.
  if tg_op='UPDATE' then
    if new.status is not distinct from old.status then return new; end if;
  end if;
  if new.status='pending' and tg_op='INSERT' and new.method in ('transfer','deposit') then
    kind:='manual_pending'; audiences:=array['buyer','operations'];
  elsif new.status='confirmed' and (new.method in ('transfer','deposit') or (new.method='card' and new.mp_state='approved')) then
    kind:='payment_confirmed'; audiences:=array['buyer','operations'];
  elsif new.status='shipped' and (new.method in ('transfer','deposit') or (new.method='card' and new.mp_state='approved')) then
    kind:='shipped'; audiences:=array['buyer'];
  elsif new.status='expired' then
    kind:='expired'; audiences:=array['buyer'];
  elsif new.status='cancelled' then
    kind:='cancelled'; audiences:=array['buyer'];
  else return new;
  end if;
  -- Only approved non-contact fields are retained; never copy delivery, owner email,
  -- payment tokens, fingerprint, or any arbitrary client-provided JSON.
  snapshot:=jsonb_build_object(
    'order_id',new.id,'method',new.method,'subtotal',new.subtotal,
    'shipping_cost',new.shipping_cost,'total',new.subtotal+new.shipping_cost,
    'expires_at',new.expires_at,
    'items',coalesce((select jsonb_agg(jsonb_build_object(
      'name',x->>'name','size',x->>'size','qty',x->'qty','unit_price',x->'unitPrice'))
      from jsonb_array_elements(new.items) as x),'[]'::jsonb));
  foreach recipient in array audiences loop
    insert into shop_lab.order_notification_outbox(order_id,event,audience,payload)
      values(new.id,kind,recipient,snapshot)
      on conflict(order_id,event,audience) do nothing;
  end loop;
  return new;
end;
$$;
revoke all on function shop_lab.enqueue_order_notification() from public, anon, authenticated, service_role;
create trigger lab_order_notification_after_change
after insert or update of status on shop_lab.orders
for each row execute function shop_lab.enqueue_order_notification();
