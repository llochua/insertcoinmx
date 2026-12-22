do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
n int; old_count int; buyer uuid:=gen_random_uuid();
begin
  select count(*) into old_count from shop_lab.order_notification_outbox;
  begin
    insert into shop_lab.orders (id,album_user_id,method,status,items,subtotal,fingerprint,shipping_cost,delivery,expires_at)
      values(a,buyer,'transfer','pending','[{"id":"qa","name":"QA","size":"M","qty":1,"unitPrice":29900}]',29900,'{}',11369,'{"email":"fixture@example.invalid","street":"Private test address"}',now()+interval '1 hour');
    if (select count(*) from shop_lab.order_notification_outbox where order_id=a and event='manual_pending')<>2 then raise exception 'manual event missing'; end if;
    update shop_lab.orders set status='pending' where id=a;
    update shop_lab.orders set status='confirmed' where id=a;
    update shop_lab.orders set status='confirmed' where id=a;
    update shop_lab.orders set status='shipped' where id=a;
    if (select count(*) from shop_lab.order_notification_outbox where order_id=a)<>5 then raise exception 'duplicates or missing manual lifecycle';end if;
    insert into shop_lab.orders (id,album_user_id,method,status,items,subtotal,fingerprint,shipping_cost,expires_at)
      values(b,buyer,'card','pending','[]',29900,'{}',11369,now()+interval '1 hour'),
      (c,buyer,'deposit','pending','[]',29900,'{}',11369,now()+interval '1 hour'),
      (d,buyer,'card','pending','[]',29900,'{}',11369,now()+interval '1 hour');
    if exists(select 1 from shop_lab.order_notification_outbox where order_id=b) then raise exception 'premature card email';end if;
    update shop_lab.orders set status='confirmed',mp_state='approved' where id=b;
    update shop_lab.orders set status='confirmed',mp_state='approved' where id=b;
    if (select count(*) from shop_lab.order_notification_outbox where order_id=b)<>2 then raise exception 'card approval duplicate/missing';end if;
    update shop_lab.orders set status='expired' where id=c;
    update shop_lab.orders set status='cancelled' where id=d;
    if (select count(*) from shop_lab.order_notification_outbox where order_id=c and event='expired')<>1 then raise exception 'expiry missing';end if;
    if (select count(*) from shop_lab.order_notification_outbox where order_id=d and event='cancelled')<>1 then raise exception 'cancel missing';end if;
    select count(*) into n from shop_lab.order_notification_outbox where order_id in(a,b,c,d);
    if n<>11 then raise exception 'expected 11 events, found %',n;end if;
    if exists(select 1 from shop_lab.order_notification_outbox where order_id in(a,b,c,d) and (state<>'held' or provider_id is not null or attempts<>0 or payload::text like '%fixture@example.invalid%' or payload::text like '%Private test address%')) then raise exception 'delivery not disabled or PII present';end if;
    if not exists(select 1 from shop_lab.order_notification_outbox where order_id=a and (payload->>'total')::int=41269 and (payload->>'shipping_cost')::int=11369) then raise exception 'wrong totals';end if;
    raise exception 'ROLLBACK_NOTIFICATIONS' using errcode='ZX011';
  exception when sqlstate 'ZX011' then null;
  end;
  if (select count(*) from shop_lab.order_notification_outbox)<>old_count then raise exception 'fixtures not rolled back';end if;
end
$$;
select 'PASS: notification events, deduplication, no recipients/addresses, no sends, rollback' as result,
  (select count(*) from shop_lab.order_notification_outbox) as remaining_events,
  (select sales_enabled from shop_live.settings) as sales_enabled,
  (select sum(on_hand) from shop_live.inventory) as stock, 
  (select sum(reserved) from shop_live.inventory) as reserved;
