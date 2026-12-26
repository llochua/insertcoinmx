\set ON_ERROR_STOP on
-- Run against a disposable Postgres instance, never production.
insert into auth.users(id,email,email_confirmed_at) values
 ('11111111-1111-4111-8111-111111111111','owner@example.test',now()),
 ('22222222-2222-4222-8222-222222222222','other@example.test',now()),
 ('33333333-3333-4333-8333-333333333333','owner@example.test',null);
insert into shop_lab.admin_enrollment(email) values ('owner@example.test');
set role anon;
do $$begin
 if jsonb_array_length(public.icmx_lab_shop_catalog())<>29 then raise exception 'catalog count';end if;
 begin perform public.icmx_lab_shop_admin();raise exception 'anon admin allowed';exception when insufficient_privilege then null;end;
 begin perform public.icmx_lab_shop_claim_admin();raise exception 'anon claim allowed';exception when insufficient_privilege then null;end;
 begin perform count(*) from shop_lab.orders;raise exception 'anon order table allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $$begin
 begin perform public.icmx_lab_shop_admin();raise exception 'non-admin allowed';exception when insufficient_privilege then null;end;
 begin perform public.icmx_lab_shop_claim_admin();raise exception 'other email claim allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
do $$begin
 begin perform public.icmx_lab_shop_claim_admin();raise exception 'unverified owner claim allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$begin
 if not public.icmx_lab_shop_claim_admin() then raise exception 'owner claim failed';end if;
 if not public.icmx_lab_shop_claim_admin() then raise exception 'idempotent owner claim failed';end if;
end$$;
do $$declare o jsonb; p jsonb;begin
 o:=public.icmx_lab_shop_place('a0000000-0000-4000-8000-000000000001','transfer','[{"id":"bustfiction","size":"S","qty":1}]',29900);
 if o->>'status'<>'pending' then raise exception 'reservation failed';end if;
 p:=public.icmx_lab_shop_place('a0000000-0000-4000-8000-000000000001','transfer','[{"id":"bustfiction","size":"S","qty":1}]',29900);
 if p->>'id'<>o->>'id' then raise exception 'idempotency failed';end if;
 begin
  perform public.icmx_lab_shop_place('a0000000-0000-4000-8000-000000000002','card','[{"id":"bustfiction","size":"S","qty":1}]',29900);
  raise exception 'oversell allowed' using errcode='XX000';
 exception when raise_exception then null;end;
 perform public.icmx_lab_shop_transition('a0000000-0000-4000-8000-000000000001','cancelled');
 begin
  perform public.icmx_lab_shop_save('bustfiction',26900,true,'{"S":1,"M":1,"L":0,"XL":0}',26900);
  raise exception 'invalid offer allowed' using errcode='XX000';
 exception when raise_exception then null;end;
 perform public.icmx_lab_shop_save('bustfiction',26900,true,'{"S":1,"M":1,"L":0,"XL":0}',19900);
 select value into p from jsonb_array_elements(public.icmx_lab_shop_catalog()) where value->>'id'='bustfiction';
 if (p->>'effectivePrice')::int<>19900 or (p->>'price')::int<>26900 then raise exception 'offer catalog incorrect';end if;
 begin
  perform public.icmx_lab_shop_place('a0000000-0000-4000-8000-000000000004','card','[{"id":"bustfiction","size":"S","qty":1}]',26900);
  raise exception 'regular price accepted during offer' using errcode='XX000';
 exception when raise_exception then null;end;
 o:=public.icmx_lab_shop_place('a0000000-0000-4000-8000-000000000003','card','[{"id":"bustfiction","size":"S","qty":1}]',19900);
 if (o->>'subtotal')::int<>19900 then raise exception 'offer subtotal incorrect';end if;
 perform public.icmx_lab_shop_save('bustfiction',26900,true,'{"S":1,"M":1,"L":0,"XL":0}',null);
 select value into p from jsonb_array_elements(public.icmx_lab_shop_catalog()) where value->>'id'='bustfiction';
 if (p->>'effectivePrice')::int<>26900 or p->>'offerPrice' is not null then raise exception 'offer not removed';end if;
 p:=public.icmx_lab_shop_place('a0000000-0000-4000-8000-000000000003','card','[{"id":"bustfiction","size":"S","qty":1}]',19900);
 if (p->>'subtotal')::int<>19900 then raise exception 'historical offer changed';end if;
 perform public.icmx_lab_shop_transition('a0000000-0000-4000-8000-000000000003','confirmed');
 if (public.icmx_lab_shop_admin()->'orders'->0->>'status') is null then raise exception 'admin snapshot missing';end if;
end$$;
reset role;
do $$begin
 if (select on_hand from shop_lab.inventory where product_id='bustfiction' and size='S')<>0 then raise exception 'physical stock incorrect';end if;
 if (select reserved from shop_lab.inventory where product_id='bustfiction' and size='S')<>0 then raise exception 'reserved stock incorrect';end if;
end$$;
