\set ON_ERROR_STOP on
-- Run against a disposable Postgres instance, never production.
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into shop_lab.admins values ('11111111-1111-4111-8111-111111111111');
set role anon;
do $$begin
 if jsonb_array_length(public.icmx_lab_shop_catalog())<>29 then raise exception 'catalog count';end if;
 begin perform public.icmx_lab_shop_admin();raise exception 'anon admin allowed';exception when insufficient_privilege then null;end;
 begin perform count(*) from shop_lab.orders;raise exception 'anon order table allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $$begin
 begin perform public.icmx_lab_shop_admin();raise exception 'non-admin allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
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
 perform public.icmx_lab_shop_save('bustfiction',10000,true,'{"S":1,"M":1,"L":0,"XL":0}');
 o:=public.icmx_lab_shop_place('a0000000-0000-4000-8000-000000000003','card','[{"id":"bustfiction","size":"S","qty":1}]',10000);
 perform public.icmx_lab_shop_transition('a0000000-0000-4000-8000-000000000003','confirmed');
 if (public.icmx_lab_shop_admin()->'orders'->0->>'status') is null then raise exception 'admin snapshot missing';end if;
end$$;
reset role;
do $$begin
 if (select on_hand from shop_lab.inventory where product_id='bustfiction' and size='S')<>0 then raise exception 'physical stock incorrect';end if;
 if (select reserved from shop_lab.inventory where product_id='bustfiction' and size='S')<>0 then raise exception 'reserved stock incorrect';end if;
end$$;
