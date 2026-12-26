begin;
do $qa$
declare a uuid; u uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); p record; order_id uuid:=gen_random_uuid(); o jsonb; n integer; r integer; shipping jsonb:='{"quoteId":"fake-qa-quote","rateId":"fake-qa-rate","carrier":"Estafeta","service":"Express"}'; d jsonb:='{"postalCode":"64000","name":"QA sintético"}'; items jsonb;
begin
 select user_id into strict a from shop_lab.admins;
 perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select i.product_id,i.size,i.on_hand,i.reserved,coalesce(pr.offer_price,pr.price) price into strict p from shop_lab.inventory i join shop_lab.products pr on pr.id=i.product_id where pr.active and i.on_hand>i.reserved limit 1;
 items:=jsonb_build_array(jsonb_build_object('id',p.product_id,'size',p.size,'qty',1));
 o:=public.icmx_lab_shop_buyer_place(u,order_id,'card',items,p.price,16588,shipping,d);if (o->>'total')::int<>p.price+16588 then raise exception 'Buyer shipping total incorrect';end if;
 o:=public.icmx_lab_shop_buyer_place(u,order_id,'card',items,p.price,16588,shipping,d);
 if (select reserved from shop_lab.inventory where product_id=p.product_id and size=p.size)<>p.reserved+1 then raise exception 'Buyer duplicate reservation';end if;
 begin perform public.icmx_lab_shop_buyer_place(other,order_id,'card',items,p.price,16588,shipping,d);raise exception 'Cross buyer order reuse' using errcode='XX000';exception when raise_exception then null;end;
 begin perform public.icmx_lab_shop_buyer_mp(other,order_id,'status',null,null);raise exception 'Cross buyer order access' using errcode='XX000';exception when raise_exception then null;end;
 begin perform shop_lab.mp_operation(a,order_id,'start',null,null);raise exception 'Operator can charge buyer order' using errcode='XX000';exception when raise_exception then null;end;
 o:=public.icmx_lab_shop_buyer_mp(u,order_id,'start',null,null);if o->>'canSubmit'<>'true' then raise exception 'Buyer MP start';end if;
 o:=public.icmx_lab_shop_buyer_mp(u,order_id,'result','approved','QA_BUYER_SHIP_TEST1');if o->>'status'<>'confirmed' then raise exception 'Buyer approval failed';end if;
 o:=shop_lab.mp_operation(a,order_id,'status',null,null);if o->>'status'<>'confirmed' then raise exception 'Admin cannot reconcile buyer order';end if;
 select on_hand,reserved into n,r from shop_lab.inventory where product_id=p.product_id and size=p.size;
 if n<>p.on_hand-1 or r<>p.reserved then raise exception 'Buyer stock invalid';end if;
 for n in 1..8 loop if not public.icmx_lab_shop_buyer_quote_guard(u) then raise exception 'Early quote limit';end if;end loop;
 if public.icmx_lab_shop_buyer_quote_guard(u) then raise exception 'Quote limit not applied';end if;
 if has_function_privilege('anon','public.icmx_lab_shop_buyer_place(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb)','EXECUTE') or has_function_privilege('authenticated','public.icmx_lab_shop_buyer_mp(uuid,uuid,text,text,text)','EXECUTE') then raise exception 'Unsafe grants';end if;
end $qa$;
select 'PASS: album identity ownership, quote throttling, duplicate protection, admin read/reconcile only, approval and stock' as result;
rollback;
