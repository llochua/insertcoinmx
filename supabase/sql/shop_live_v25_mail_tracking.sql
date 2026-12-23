-- PENDIENTE DE AUTORIZACIÓN DE JOS. Solo TIENDA; corrige la deduplicación de revisiones.
begin;
create or replace function shop_live.enqueue_mail() returns trigger language plpgsql security definer set search_path='' as $$
declare kind text; k text:=''; a text; paid boolean:=new.method in ('transfer','deposit') or new.mp_state='approved';
begin
 if tg_op='INSERT' then
  if new.status='pending' and new.method in ('transfer','deposit') then kind:='manual_pending';end if;
 elsif new.status is distinct from old.status then
  kind:=case when new.status='confirmed' and paid then 'payment_confirmed' when new.status='shipped' and paid then 'shipped'
   when new.status in ('expired','cancelled') and new.method in ('transfer','deposit') then new.status end;
 elsif new.status='shipped' and (new.tracking_number,new.tracking_carrier) is distinct from (old.tracking_number,old.tracking_carrier) then
  kind:='tracking_updated';SELECT 'revision:'||id::text INTO k FROM shop_live.shipment_corrections WHERE order_id=new.id ORDER BY id DESC LIMIT 1;
  IF k IS NULL THEN k:='update:'||gen_random_uuid()::text;END IF;
 end if;
 if kind is null then return new;end if;
 foreach a in array case when kind in ('manual_pending','payment_confirmed') then array['buyer','operations'] else array['buyer'] end loop
  insert into shop_live.mail_outbox(order_id,event,audience,event_key) values(new.id,kind,a,k) on conflict do nothing;
 end loop;
 return new;
end$$;
revoke execute on function shop_live.enqueue_mail() from public,anon,authenticated;
commit;
