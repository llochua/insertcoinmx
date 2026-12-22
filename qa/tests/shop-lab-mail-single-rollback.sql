do $$
declare x jsonb;
begin
 if has_function_privilege('authenticated','public.icmx_lab_mail_smoke(text,uuid)','EXECUTE') or has_function_privilege('anon','public.icmx_lab_mail_smoke(text,uuid)','EXECUTE') then raise exception 'unsafe RPC access';end if;
 begin
  x:=public.icmx_lab_mail_smoke('claim'); if not (x->>'claimed')::boolean then raise exception 'expected claim';end if;
  x:=public.icmx_lab_mail_smoke('claim'); if (x->>'claimed')::boolean then raise exception 'duplicate claim';end if;
  x:=public.icmx_lab_mail_smoke('accepted',gen_random_uuid());if x->>'state'<>'accepted' then raise exception 'acceptance missing';end if;
  x:=public.icmx_lab_mail_smoke('claim');if (x->>'claimed')::boolean then raise exception 'accepted repeated';end if;
  raise exception 'ROLLBACK' using errcode='ZX012';
 exception when sqlstate 'ZX012' then null;end;
 if (public.icmx_lab_mail_smoke('status')->>'state')<>'ready' then raise exception 'test state modified';end if;
end $$;
select 'PASS single test, no duplicate claims, private RPC and rollback' result;
