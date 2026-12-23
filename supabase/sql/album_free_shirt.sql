-- PROYECTO DEL ÁLBUM. Carta «Playera gratis». Aditivo e independiente de las cartas 20/30/40%.
-- Apagada: no sale hasta poner free_enabled=true y free_one_in (1 de N sobres), ambos por decidir.
begin;
alter table private_sync.bonus_config
 add column if not exists free_enabled boolean not null default false,
 add column if not exists free_one_in integer check(free_one_in>=1),
 add column if not exists free_min_designs integer not null default 50 check(free_min_designs>=0),
 add column if not exists free_cap integer not null default 6 check(free_cap between 0 and 6);
-- user_id único: una por persona, para siempre.
create table if not exists private_sync.bonus_free_cards (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique, -- sin llave foránea: borrar una cuenta no libera otra playera ni bloquea el borrado
 pack_id text not null, issued_at timestamptz not null default now(), expires_at timestamptz not null,
 ended_at timestamptz, ended_reason text check(ended_reason in ('used','expired')),
 check((ended_at is null)=(ended_reason is null))
);
alter table private_sync.bonus_free_cards enable row level security;
revoke all on private_sync.bonus_free_cards from public,anon,authenticated;

create or replace function private_sync.bonus_free_on_pack() returns trigger language plpgsql security definer set search_path='' as $$
declare c private_sync.bonus_config; f private_sync.bonus_free_cards; st text;
begin
 begin
  select * into c from private_sync.bonus_config where singleton;
  if not found or not c.free_enabled or c.free_one_in is null or new.kind not in ('welcome','daily','extra') then return new;end if;
  if random()>=1.0/c.free_one_in then return new;end if;
  if not exists(select 1 from auth.users u where u.id=new.user_id and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then return new;end if;
  if private_sync.bonus_designs(new.user_id)<c.free_min_designs then return new;end if;
  perform pg_advisory_xact_lock(hashtextextended('icmx-free-shirt',0));
  if exists(select 1 from private_sync.bonus_free_cards where user_id=new.user_id) then return new;end if;
  -- Tope de playeras usadas o vigentes. Una carta vencida sin usar regresa a los sobres para otra persona (Jos, 23 dic).
  if (select count(*) from private_sync.bonus_free_cards where ended_reason is distinct from 'expired')>=c.free_cap then
   -- Cierra las vencidas de quien ya no volvió; solo si la tienda confirma que no se usó ni está apartada.
   for f in select * from private_sync.bonus_free_cards where ended_at is null and expires_at<=now() order by expires_at for update loop
    st:=private_sync.bonus_bridge_v25(f.id,f.user_id)->>'state';
    if st in ('free','used') then update private_sync.bonus_free_cards set ended_at=now(),ended_reason=case st when 'used' then 'used' else 'expired' end where id=f.id;end if;
    exit when st='free';
   end loop;
   if (select count(*) from private_sync.bonus_free_cards where ended_reason is distinct from 'expired')>=c.free_cap then return new;end if;
  end if;
  insert into private_sync.bonus_free_cards(user_id,pack_id,expires_at) values(new.user_id,new.pack_id,now()+interval '30 days') on conflict(user_id) do nothing;
 exception when others then null; -- Un fallo aquí nunca debe impedir abrir un sobre.
 end;
 return new;
end$$;
drop trigger if exists icmx_bonus_free_after_pack on private_sync.pack_issues;
create trigger icmx_bonus_free_after_pack after insert on private_sync.pack_issues for each row execute function private_sync.bonus_free_on_pack();

-- Carta gratis del jugador. Sigue canjeable aunque se apague la salida de cartas nuevas.
create or replace function public.icmx_my_free() returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare f private_sync.bonus_free_cards; st text;
begin
 if auth.uid() is null then return null;end if;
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
end$$;
revoke execute on function private_sync.bonus_free_on_pack(),public.icmx_my_free() from public,anon,authenticated;
grant execute on function public.icmx_my_free() to authenticated;
commit;
