-- PENDIENTE DE AUTORIZACIÓN DE JOS. Solo proyecto ÁLBUM.
-- Requires bonus_discount_cards, store v25 migration, and shared ICMX_BONUS_BRIDGE_KEY
-- in both Vaults. Never enable the bonus configuration here.
begin;
create or replace function private_sync.bonus_bridge_v25(p_id uuid,p_user uuid,p_replacement jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare secret_value text; res extensions.http_response; body jsonb;
begin
 select decrypted_secret into secret_value from vault.decrypted_secrets where name='ICMX_BONUS_BRIDGE_KEY' limit 1;
 if secret_value is null or length(secret_value)<64 then return '{"state":"unknown"}'::jsonb;end if;
 perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','2500');
 perform extensions.http_set_curlopt('CURLOPT_CONNECTTIMEOUT_MS','1000');
 select * into res from extensions.http(('POST','https://ncsloozpsjhflujpwqoi.supabase.co/rest/v1/rpc/icmx_live_bonus_bridge_v25',
 array[extensions.http_header('apikey','sb_publishable_PPGKmfFIRCeGddg91hX1QA__4TOC3HP')],'application/json',
 jsonb_build_object('p_id',p_id,'p_user',p_user,'p_key',secret_value,'p_replacement',p_replacement)::text)::extensions.http_request);
 if res.status<>200 then return '{"state":"unknown"}'::jsonb;end if;
 body:=res.content::jsonb;
 if coalesce(body->>'state','unknown') not in ('free','reserved','used','replaced') then return '{"state":"unknown"}'::jsonb;end if;
 return body;
 exception when others then return '{"state":"unknown"}'::jsonb;
end$$;
revoke execute on function private_sync.bonus_bridge_v25(uuid,uuid,jsonb) from public,anon,authenticated;

-- Finish the exact recorded replacement (also after a lost response or rolled-back album transaction).
create or replace function private_sync.bonus_apply_replacement_v25(cur private_sync.bonus_cards,repl jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 if repl is null or (repl->>'pct')::integer<=cur.pct then raise exception 'Reemplazo inválido';end if;
 update private_sync.bonus_cards set ended_at=now(),ended_reason='replaced' where id=cur.id and ended_at is null;
 insert into private_sync.bonus_cards(id,user_id,pct,pack_id,issued_at,expires_at)
 values((repl->>'id')::uuid,cur.user_id,(repl->>'pct')::integer,repl->>'packId',
 to_timestamp((repl->>'issuedAt')::bigint/1000.0),to_timestamp((repl->>'expiresAt')::bigint/1000.0));
end$$;
revoke execute on function private_sync.bonus_apply_replacement_v25(private_sync.bonus_cards,jsonb) from public,anon,authenticated;

-- Serialize same-user operations even when no active row exists.
create or replace function private_sync.bonus_current_v25(p_user uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cur private_sync.bonus_cards; st jsonb; k integer;
begin
 perform pg_advisory_xact_lock(hashtextextended('icmx-bonus-v25:'||p_user::text,0));
 for k in 1..4 loop
  select * into cur from private_sync.bonus_cards where user_id=p_user and ended_at is null for update;
  if not found then return '{"state":"none"}'::jsonb;end if;
  st:=private_sync.bonus_bridge_v25(cur.id,p_user);
  if st->>'state'='replaced' then
   perform private_sync.bonus_apply_replacement_v25(cur,st->'replacement');
   continue;
  elsif st->>'state'='used' then
   update private_sync.bonus_cards set ended_at=now(),ended_reason='used' where id=cur.id;
   return '{"state":"none"}'::jsonb;
  elsif st->>'state'='free' and cur.expires_at<=now() then
   update private_sync.bonus_cards set ended_at=now() where id=cur.id;
   return '{"state":"none"}'::jsonb;
  else
   return jsonb_build_object('state',coalesce(st->>'state','unknown'),'id',cur.id,'pct',cur.pct,'packId',cur.pack_id,'expiresAt',(extract(epoch from cur.expires_at)*1000)::bigint);
  end if;
 end loop;
 return '{"state":"unknown"}'::jsonb;
end$$;
revoke execute on function private_sync.bonus_current_v25(uuid) from public,anon,authenticated;

create or replace function private_sync.bonus_on_pack() returns trigger language plpgsql security definer set search_path='' as $$
declare c private_sync.bonus_config; cur private_sync.bonus_cards; o jsonb; n integer; x double precision; p integer; st jsonb; repl jsonb; issued bigint;
begin
 begin
  select * into c from private_sync.bonus_config where singleton;
  if not found or not c.enabled or new.kind not in ('welcome','daily','extra') then return new;end if;
  n:=private_sync.bonus_designs(new.user_id);
  select value into o from jsonb_array_elements(c.odds) where (value->>0)::integer<=n order by (value->>0)::integer desc limit 1;
  if o is null then return new;end if;
  x:=random();
  p:=case when x<1.0/(o->>3)::float then 40 when x<1.0/(o->>3)::float+1.0/(o->>2)::float then 30 when x<1.0/(o->>3)::float+1.0/(o->>2)::float+1.0/(o->>1)::float then 20 end;
  if p is null then return new;end if;
  st:=private_sync.bonus_current_v25(new.user_id);
  if st->>'state'='none' then
   insert into private_sync.bonus_cards(user_id,pct,pack_id,expires_at) values(new.user_id,p,new.pack_id,now()+interval '30 days');
  elsif st->>'state'='free' and p>(st->>'pct')::integer then
   select * into strict cur from private_sync.bonus_cards where id=(st->>'id')::uuid and ended_at is null for update;
   issued:=(extract(epoch from now())*1000)::bigint;
   repl:=jsonb_build_object('id',gen_random_uuid(),'pct',p,'packId',new.pack_id,'issuedAt',issued,'expiresAt',issued+2592000000);
   st:=private_sync.bonus_bridge_v25(cur.id,new.user_id,repl);
   if st->>'state'='replaced' then perform private_sync.bonus_apply_replacement_v25(cur,st->'replacement');end if;
  end if; -- reserved or unknown: do not retire or emit another card.
 exception when others then null; -- A pack must never be lost due to the bridge.
 end;
 return new;
end$$;
revoke execute on function private_sync.bonus_on_pack() from public,anon,authenticated;
-- Existing trigger already points to this function; no drop/recreate needed.

create or replace function public.icmx_my_bonus()
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare st jsonb;
begin
 if auth.uid() is null or not exists(select 1 from private_sync.bonus_config where singleton and enabled) then return null;end if;
 st:=private_sync.bonus_current_v25(auth.uid());
 if st->>'state' not in ('free','reserved') or (st->>'expiresAt')::bigint<=(extract(epoch from now())*1000)::bigint then return null;end if;
 return (st-'state')||jsonb_build_object('reserved',st->>'state'='reserved');
end$$;
revoke execute on function public.icmx_my_bonus() from public,anon,authenticated;
grant execute on function public.icmx_my_bonus() to authenticated;
commit;
