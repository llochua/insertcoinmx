begin;
do $qa$
declare a uuid;u uuid:=gen_random_uuid();v uuid:=gen_random_uuid();x uuid:=gen_random_uuid();y uuid:=gen_random_uuid();p record;o jsonb;items jsonb;n integer;r integer;
 shipping jsonb:='{"quoteId":"qa-manual","rateId":"qa-manual-rate","carrier":"FedEx","service":"QA"}';d jsonb:='{"postalCode":"78000"}';
begin
 select user_id into a from shop_live.admins limit 1;
 insert into shop_live.qa_buyers values(u,now()+interval '5 minutes'),(v,now()+interval '5 minutes');
 perform shop_live.lock_inventory();
 select i.product_id,i.size,i.on_hand,i.reserved,coalesce(pr.offer_price,pr.price) price into strict p from shop_live.inventory i join shop_live.products pr on pr.id=i.product_id where pr.active and i.on_hand-i.reserved>=2 limit 1;
 items:=jsonb_build_array(jsonb_build_object('id',p.product_id,'size',p.size,'qty',1));
 o:=public.icmx_live_shop_buyer_place(u,x,'transfer',items,p.price,5125,shipping,d);
 if o->>'status'<>'pending' or (o->>'total')::integer<>p.price+5125 then raise exception 'manual reservation or total wrong';end if;
 o:=public.icmx_live_shop_manual_status(u,x);
 if o->'bankInstructions'->>'bank'<>'BBVA' or o?'delivery' then raise exception 'invalid instructions';end if;
 begin perform public.icmx_live_shop_manual_status(v,x);raise exception 'Cross-buyer access' using errcode='XX000';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.icmx_live_shop_manual_status(uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','public.icmx_live_shop_manual_status(uuid,uuid)','EXECUTE') then raise exception 'buyer RPC leaked';end if;
 if has_function_privilege('anon','public.icmx_live_shop_manual_review(uuid,text,text)','EXECUTE') then raise exception 'anon review leaked';end if;
 perform set_config('request.jwt.claim.sub',v::text,true);
 begin perform public.icmx_live_shop_manual_review(x,'confirmed','QA-test-reference');raise exception 'Non-admin review' using errcode='XX000';exception when insufficient_privilege or raise_exception then if sqlerrm='Non-admin review' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 o:=public.icmx_live_shop_manual_review(x,'confirmed','QA-test-reference');
 if o->>'status'<>'confirmed' or o->>'manualConfirmedAt' is null then raise exception 'review failed';end if;
 o:=public.icmx_live_shop_manual_review(x,'confirmed','QA-test-reference');
 select on_hand,reserved into n,r from shop_live.inventory where product_id=p.product_id and size=p.size;
 if n<>p.on_hand-1 or r<>p.reserved then raise exception 'confirmed stock invalid';end if;
 o:=public.icmx_live_shop_record_shipment(x,'FedEx','QA123456');
 if o->>'status'<>'shipped' then raise exception 'manual tracking failed';end if;
 o:=public.icmx_live_shop_buyer_place(v,y,'deposit',items,p.price,5125,shipping,d);
 o:=public.icmx_live_shop_manual_review(y,'cancelled',null);
 if o->>'status'<>'cancelled' then raise exception 'cancel failed';end if;
 select on_hand,reserved into n,r from shop_live.inventory where product_id=p.product_id and size=p.size;
 if n<>p.on_hand-1 or r<>p.reserved then raise exception 'cancelled stock invalid';end if;
 y:=gen_random_uuid();
 o:=public.icmx_live_shop_buyer_place(v,y,'card',items,p.price,5125,shipping,d);
 begin perform public.icmx_live_shop_cancel_unpaid_card(u,y);raise exception 'Cross-buyer cancellation' using errcode='XX000';exception when insufficient_privilege then null;end;
 o:=public.icmx_live_shop_cancel_unpaid_card(v,y);
 if o->>'status'<>'cancelled' then raise exception 'unpaid card switch failed';end if;
 y:=gen_random_uuid();
 o:=public.icmx_live_shop_buyer_place(v,y,'card',items,p.price,5125,shipping,d);
 o:=public.icmx_live_shop_buyer_mp(v,y,'start',null,null);
 begin perform public.icmx_live_shop_cancel_unpaid_card(v,y);raise exception 'In-flight card cancellation' using errcode='XX000';exception when raise_exception then if sqlerrm='In-flight card cancellation' then raise;end if;end;
 -- New manual checkout must NOT cancel an in-flight card.
 begin perform public.icmx_live_shop_buyer_place(v,gen_random_uuid(),'transfer',items,p.price,5125,shipping,d);raise exception 'In-flight card replaced' using errcode='XX000';exception when raise_exception then if sqlerrm='In-flight card replaced' then raise;end if;end;
 -- Use a fresh buyer and the exact private flow that failed for the user.
 declare w uuid:=gen_random_uuid();card_id uuid:=gen_random_uuid();manual_id uuid:=gen_random_uuid();p2 record;i2 jsonb;
 begin
  insert into shop_live.qa_buyers values(w,now()+interval '5 minutes');
  select i.product_id,i.size,i.reserved,coalesce(pr.offer_price,pr.price) price into strict p2 from shop_live.inventory i join shop_live.products pr on pr.id=i.product_id where pr.active and i.on_hand-i.reserved>=1 limit 1;
  i2:=jsonb_build_array(jsonb_build_object('id',p2.product_id,'size',p2.size,'qty',1));
  o:=public.icmx_live_shop_buyer_place(w,card_id,'card',i2,p2.price,5125,shipping,d);
  o:=public.icmx_live_shop_buyer_place(w,manual_id,'transfer',i2,p2.price,5125,shipping,d);
  if o->>'status'<>'pending' or (select status from shop_live.orders where id=card_id)<>'cancelled' then raise exception 'private method switch failed';end if;
  if (select reserved from shop_live.inventory where product_id=p2.product_id and size=p2.size)<>p2.reserved+1 then raise exception 'duplicate inventory reservation';end if;
 end;
end $qa$;
select 'PASS: private manual payments, authenticated instructions, admin-only review, idempotent stock, cancellation and shipment' as result;
rollback;
