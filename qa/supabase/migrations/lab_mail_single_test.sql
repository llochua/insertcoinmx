-- One explicitly authorized LAB smoke test; no customer order or mailing list.
create table shop_lab.mail_smoke_test (
 singleton boolean primary key default true check(singleton),
 state text not null default 'ready' check(state in ('ready','sending','accepted','failed')),
 updated_at timestamptz not null default now(),
 provider_id uuid,
 constraint mail_smoke_accepted_id check((state='accepted')=(provider_id is not null))
);
insert into shop_lab.mail_smoke_test default values;
alter table shop_lab.mail_smoke_test enable row level security;
revoke all on shop_lab.mail_smoke_test from public,anon,authenticated,service_role;
grant select,update on shop_lab.mail_smoke_test to service_role;
create function public.icmx_lab_mail_smoke(p_action text,p_provider_id uuid default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r shop_lab.mail_smoke_test; claimed boolean:=false;
begin
 if p_action='claim' then
  update shop_lab.mail_smoke_test set state='sending',updated_at=now()
  where singleton and state='ready' returning * into r;
  claimed:=found;
 elsif p_action='accepted' and p_provider_id is not null then
  update shop_lab.mail_smoke_test set state='accepted',provider_id=p_provider_id,updated_at=now()
  where singleton and state='sending' returning * into r;
 elsif p_action='failed' then
  update shop_lab.mail_smoke_test set state='failed',updated_at=now()
  where singleton and state='sending' returning * into r;
 elsif p_action<>'status' or p_action is null then
  raise exception 'invalid action';
 end if;
 if r.singleton is null then select * into strict r from shop_lab.mail_smoke_test where singleton;end if;
 return jsonb_build_object('state',r.state,'claimed',claimed,'updated_at',r.updated_at,'provider_id',r.provider_id);
end;
$$;
revoke all on function public.icmx_lab_mail_smoke(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.icmx_lab_mail_smoke(text,uuid) to service_role;
