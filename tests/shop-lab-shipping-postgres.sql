begin;
do $qa$
declare u uuid; p record; order_id uuid:=gen_random_uuid(); o jsonb; n integer; r integer; initial_on integer; initial_reserved integer; ship jsonb:='{"quoteId":"11111111-1111-4111-8111-111111111111","rateId":"22222222-2222-4222-8222-222222222222","carrier":"Estafeta","service":"Express"}'; d jsonb:='{"postalCode":"64000","name":"QA sintético","phone":"0000000000"}'; items jsonb;
begin
 select user_id into strict u from shop_lab.admins;
 perform shop_lab.lock_inventory(); perform shop_lab.expire_orders();
 select i.product_id,i.size,coalesce(pr.offer_price,pr.price) price,i.on_hand,i.reserved into strict p from shop_lab.inventory i join shop_lab.products pr on pr.id=i.product_id where pr.active and i.on_hand>i.reserved limit 1;
 initial_on:=p.on_hand; initial_reserved:=p.reserved;items:=jsonb_build_array(jsonb_build_object('id',p.product_id,'size',p.size,'qty',1));
 o:=public.icmx_lab_shop_place_shipping(u,order_id,'card',items,p.price,16588,ship,d);
 if (o->>'total')::integer<>p.price+16588 or (o->>'shippingCost')::integer<>16588 or o->'delivery'<>d or o->>'status'<>'pending' then raise exception 'Shipping order failed';end if;
 o:=public.icmx_lab_shop_place_shipping(u,order_id,'card',items,p.price,16588,ship,d);
 select on_hand,reserved into n,r from shop_lab.inventory where product_id=p.product_id and size=p.size;
 if n<>initial_on or r<>initial_reserved+1 then raise exception 'Duplicate stock reservation';end if;
 begin perform public.icmx_lab_shop_place_shipping(u,order_id,'card',items,p.price,100,ship,d);raise exception 'Unsafe price edit' using errcode='XX000'; exception when raise_exception then null;end;
 o:=shop_lab.mp_operation(u,order_id,'start',null,null); if o->>'canSubmit'<>'true' then raise exception 'MP start';end if;
 o:=shop_lab.mp_operation(u,order_id,'result','approved','QA_SHIPPING_ORDER_123');if o->>'status'<>'confirmed' or (o->>'total')::int<>p.price+16588 then raise exception 'MP approval';end if;
 select on_hand,reserved into n,r from shop_lab.inventory where product_id=p.product_id and size=p.size;
 if n<>initial_on-1 or r<>initial_reserved then raise exception 'Stock approval';end if;
end $qa$;
do $$begin if has_function_privilege('authenticated','public.icmx_lab_shop_place_shipping(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb)','EXECUTE') or has_function_privilege('anon','public.icmx_lab_shop_place_shipping(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb)','EXECUTE') then raise exception 'Unsafe public permissions';end if;end$$;
select 'PASS: shipping cost stored, total fixed, no duplicate stock, correct approval and service-only access' as result;

rollback;
