begin;
do $qa$
declare u uuid; p record; oid uuid:=gen_random_uuid(); o jsonb; ship jsonb:='{"quoteId":"11111111-1111-4111-8111-111111111111","rateId":"22222222-2222-4222-8222-222222222222","carrier":"QA","service":"QA"}'; d jsonb:='{"postalCode":"64000","name":"QA","city":"Monterrey","state":"Nuevo León","colony":"Centro","street":"Prueba","number":"1","email":"qa@example.test","phone":"5555555555"}';
begin
 select user_id into strict u from shop_lab.admins;
 select i.product_id,i.size,coalesce(pr.offer_price,pr.price) price into strict p from shop_lab.inventory i join shop_lab.products pr on pr.id=i.product_id where pr.active and i.on_hand-i.reserved>0 limit 1;
 o:=public.icmx_lab_shop_place_shipping(u,oid,'card',jsonb_build_array(jsonb_build_object('id',p.product_id,'size',p.size,'qty',1)),p.price,11369,ship,d);
 begin perform public.icmx_lab_shop_guide(u,oid,'begin');raise exception 'Accepted unpaid' using errcode='XX000';exception when raise_exception then null;end;
 o:=shop_lab.mp_operation(u,oid,'start',null,null);o:=shop_lab.mp_operation(u,oid,'result','approved','QA_GUIDE_'||replace(oid::text,'-',''));
 begin perform public.icmx_lab_shop_guide(gen_random_uuid(),oid,'begin');raise exception 'Accepted stranger' using errcode='XX000';exception when insufficient_privilege then null;end;
 o:=public.icmx_lab_shop_guide(u,oid,'begin');if o->>'canCreate'<>'true' then raise exception 'No claim';end if;
 o:=public.icmx_lab_shop_guide(u,oid,'begin');if o->>'canCreate'<>'false' then raise exception 'Duplicate claim';end if;
 o:=public.icmx_lab_shop_guide(u,oid,'finish','{"state":"processing","shipment_id":"33333333-3333-4333-8333-333333333333"}');
 o:=public.icmx_lab_shop_guide(u,oid,'finish','{"state":"ready","shipment_id":"33333333-3333-4333-8333-333333333333","tracking":"QA","label_url":"https://example.test/qa"}');
 if o->'guide'->>'state'<>'ready' or o->'order'->>'status'<>'confirmed' then raise exception 'Guide state changed payment';end if;
 if has_function_privilege('authenticated','public.icmx_lab_shop_guide(uuid,uuid,text,jsonb)','EXECUTE') or has_function_privilege('anon','public.icmx_lab_shop_guide(uuid,uuid,text,jsonb)','EXECUTE') then raise exception 'Public guide RPC exposed';end if;
 if has_table_privilege('anon','shop_lab.guides','SELECT') or has_table_privilege('authenticated','shop_lab.guides','SELECT') then raise exception 'Private labels exposed';end if;
end $qa$;
select 'PASS: paid order only, admin only, no duplicate, private PDF, unchanged payment state' as result;
rollback;
