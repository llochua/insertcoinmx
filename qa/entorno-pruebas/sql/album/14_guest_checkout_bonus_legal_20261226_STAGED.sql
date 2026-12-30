-- LAB candidate only. Do not apply to production before integration QA.
BEGIN;
CREATE OR REPLACE FUNCTION private_sync.bonus_guest(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  SELECT EXISTS(
    SELECT 1 FROM auth.users u
    JOIN private_sync.guest_public_identities g ON g.user_id=u.id
    WHERE u.id=p_user AND u.is_anonymous IS TRUE
  )
$function$;
REVOKE ALL ON FUNCTION private_sync.bonus_guest(uuid) FROM PUBLIC, anon, authenticated;

-- Email-confirmed but still unfinished guest conversion is not eligible for Gratis.
-- Current registration uses email/password; do not rely on client-editable metadata.
CREATE OR REPLACE FUNCTION private_sync.bonus_fully_registered(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user
    AND u.email_confirmed_at IS NOT NULL AND NOT coalesce(u.is_anonymous,false)
    AND coalesce(u.encrypted_password,'') <> '')
$function$;
REVOKE ALL ON FUNCTION private_sync.bonus_fully_registered(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.icmx_shop_buyer_kind()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN private_sync.bonus_guest(auth.uid()) THEN 'guest'
    WHEN private_sync.bonus_fully_registered(auth.uid()) THEN 'registered'
    ELSE NULL
  END
$function$;
REVOKE ALL ON FUNCTION public.icmx_shop_buyer_kind() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.icmx_shop_buyer_kind() TO authenticated;

CREATE OR REPLACE FUNCTION private_sync.bonus_on_pack()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c private_sync.bonus_config; g record; cur private_sync.bonus_cards; o jsonb; n integer; x double precision; p integer; st jsonb; repl jsonb; issued bigint; p20 float;p30 float;p40 float;
begin
 begin
  select * into c from private_sync.bonus_config where singleton;
  if not found or not c.enabled or new.kind not in ('daily','extra') then return new;end if;
  if not (private_sync.bonus_registered(new.user_id) or private_sync.bonus_guest(new.user_id)) then return new;end if;
  -- Nunca en la primera sesión: hacen falta 12 horas desde el primer sobre de la cuenta.
  if not exists(select 1 from private_sync.pack_issues where user_id=new.user_id and created_at<=now()-make_interval(hours=>c.wait_hours)) then return new;end if;
  g:=private_sync.bonus_progress(new.user_id,new.cards);
  n:=case when g.first_block then greatest(g.designs,25) else least(g.designs,24) end;
  select value into o from jsonb_array_elements(c.odds) where (value->>0)::integer<=n order by (value->>0)::integer desc limit 1;
  if o is null then return new;end if;
  p20:=coalesce(1/nullif((o->>1)::float,0),0);p30:=coalesce(1/nullif((o->>2)::float,0),0);p40:=coalesce(1/nullif((o->>3)::float,0),0);
  x:=random();
  p:=case when x<p40 then 40 when x<p40+p30 then 30 when x<p40+p30+p20 then 20 end;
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
  end if; -- reservada o desconocida: no se retira ni se emite otra.
 exception when others then null; -- Un fallo aquí nunca debe impedir abrir un sobre.
 end;
 return new;
end$function$;

CREATE OR REPLACE FUNCTION private_sync.bonus_free_on_pack()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c private_sync.bonus_config; f private_sync.bonus_free_cards; st text; open_now integer; v_id uuid; v_exp timestamptz;
begin
 begin
  select * into c from private_sync.bonus_config where singleton;
  if not found or not c.free_enabled or c.free_one_in is null or c.free_starts_at is null or new.kind not in ('daily','extra') then return new;end if;
  if now()<c.free_starts_at or now()>=c.free_ends_at or random()>=1.0/c.free_one_in then return new;end if;
  if exists(select 1 from private_sync.bonus_free_excluded where user_id=new.user_id) or not private_sync.bonus_fully_registered(new.user_id) then return new;end if;
  if (private_sync.bonus_progress(new.user_id,new.cards)).cards<c.free_min_cards then return new;end if;
  perform pg_advisory_xact_lock(hashtextextended('icmx-free-shirt',0));
  if exists(select 1 from private_sync.bonus_free_cards where user_id=new.user_id) then return new;end if;
  -- Se libera una por periodo; nunca más que el tope entre usadas y vigentes.
  open_now:=least(c.free_cap,1+floor(extract(epoch from now()-c.free_starts_at)/(86400.0*c.free_every_days))::integer);
  if (select count(*) from private_sync.bonus_free_cards where ended_reason is distinct from 'expired')>=open_now then
   for f in select * from private_sync.bonus_free_cards where ended_at is null and expires_at<=now() order by expires_at for update loop
    st:=private_sync.bonus_bridge_v25(f.id,f.user_id)->>'state';
    if st in ('free','used') then update private_sync.bonus_free_cards set ended_at=now(),ended_reason=case st when 'used' then 'used' else 'expired' end where id=f.id;end if;
    exit when st='free';
   end loop;
   if (select count(*) from private_sync.bonus_free_cards where ended_reason is distinct from 'expired')>=open_now then return new;end if;
  end if;
  -- Primero la tienda aparta una pieza. Sin piezas libres o sin respuesta no sale: es una pausa, no un cierre.
  v_id:=gen_random_uuid();v_exp:=date_trunc('milliseconds',now()+make_interval(days=>c.free_days));
  if coalesce((private_sync.bonus_free_bridge('register',jsonb_build_array(jsonb_build_object('id',v_id,'user',new.user_id,'expiresAt',(extract(epoch from v_exp)*1000)::bigint)))->>'ok')::boolean,false) then
   insert into private_sync.bonus_free_cards(id,user_id,pack_id,expires_at) values(v_id,new.user_id,new.pack_id,v_exp);
  end if;
 exception when others then null; -- Un fallo aquí nunca debe impedir abrir un sobre.
 end;
 return new;
end$function$;

CREATE OR REPLACE FUNCTION public.icmx_my_free()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f private_sync.bonus_free_cards; st text;
begin
 if auth.uid() is null or not private_sync.bonus_fully_registered(auth.uid()) then return null;end if;
 select * into f from private_sync.bonus_free_cards where user_id=auth.uid() and ended_at is null for update;
 if not found then return null;end if;
 st:=private_sync.bonus_bridge_v25(f.id,f.user_id)->>'state';
 if st='used' then update private_sync.bonus_free_cards set ended_at=now(),ended_reason='used' where id=f.id;return null;end if;
 if f.expires_at<=now() then
  if st='free' then update private_sync.bonus_free_cards set ended_at=now(),ended_reason='expired' where id=f.id;end if;
  return null;
 end if;
 if st not in ('free','reserved') then return null;end if;
 return jsonb_build_object('id',f.id,'pct',100,'packId',f.pack_id,'expiresAt',(extract(epoch from f.expires_at)*1000)::bigint,'reserved',st='reserved');
end$function$;

-- This table records the accepted document version and server time. No client writes.
-- Existing users are unaffected. A new record is created only upon explicit version metadata.
CREATE TABLE IF NOT EXISTS private_sync.account_legal_acceptances (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 legal_version text NOT NULL,
 accepted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, legal_version)
);
ALTER TABLE private_sync.account_legal_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private_sync.account_legal_acceptances FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION private_sync.record_account_legal_acceptance()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
 IF NEW.raw_user_meta_data->>'icmx_legal_version' = '2026-12-26' THEN
  INSERT INTO private_sync.account_legal_acceptances(user_id,legal_version)
  VALUES(NEW.id,'2026-12-26') ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION private_sync.record_account_legal_acceptance() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS icmx_account_legal_acceptance ON auth.users;
CREATE TRIGGER icmx_account_legal_acceptance AFTER INSERT OR UPDATE OF raw_user_meta_data ON auth.users
FOR EACH ROW EXECUTE FUNCTION private_sync.record_account_legal_acceptance();
COMMIT;
