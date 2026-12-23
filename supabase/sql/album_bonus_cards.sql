-- PROYECTO DEL ÁLBUM. Cartas de descuento: salen al abrir un sobre de la colección original.
-- Aditivo: no cambia issue_player_pack, las cartas ni el progreso. Apagado hasta poner enabled=true.
begin;
create extension if not exists http with schema extensions;
create table if not exists private_sync.bonus_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 -- Por avance: [mínimo de diseños, 1 de N sobres para 20%, para 30%, para 40%]
 odds jsonb not null default '[[0,12,100,300],[25,12,60,200],[50,12,40,120]]',
 days integer not null default 30 check(days between 1 and 365)
);
insert into private_sync.bonus_config default values on conflict do nothing;
create table if not exists private_sync.bonus_cards (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 pct integer not null check(pct in (20,30,40)),
 pack_id text not null,
 issued_at timestamptz not null default now(), expires_at timestamptz not null,
 ended_at timestamptz, ended_reason text check(ended_reason in ('used','replaced'))
);
create unique index if not exists bonus_one_active on private_sync.bonus_cards(user_id) where ended_at is null;
alter table private_sync.bonus_config enable row level security;alter table private_sync.bonus_cards enable row level security;
revoke all on private_sync.bonus_config,private_sync.bonus_cards from public,anon,authenticated;

create or replace function private_sync.bonus_designs(p_user uuid) returns integer language sql stable security definer set search_path='' as $$
 select count(distinct pg_catalog.split_part(e.key,'_',1))::integer from public.player_snapshots s, jsonb_each_text(s.state->'data'->'have') e where s.user_id=p_user and e.value::integer>0
$$;
-- Pregunta a la tienda si la carta ya se usó. Si la tienda no responde, se conserva la carta actual.
create or replace function private_sync.bonus_used(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare r text;
begin
 perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','2500');
 select (extensions.http(('POST','https://ncsloozpsjhflujpwqoi.supabase.co/rest/v1/rpc/icmx_live_bonus_used',array[extensions.http_header('apikey','sb_publishable_PPGKmfFIRCeGddg91hX1QA__4TOC3HP')],'application/json',jsonb_build_object('p_id',p_id)::text)::extensions.http_request)).content into r;
 return pg_catalog.btrim(r)='true';
exception when others then return false;
end$$;
create or replace function private_sync.bonus_on_pack() returns trigger language plpgsql security definer set search_path='' as $$
declare c private_sync.bonus_config; cur private_sync.bonus_cards; o jsonb; n integer; x double precision; p integer;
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
  select * into cur from private_sync.bonus_cards where user_id=new.user_id and ended_at is null for update;
  if found then
   if cur.expires_at<=now() then update private_sync.bonus_cards set ended_at=now() where id=cur.id;
   elsif private_sync.bonus_used(cur.id) then update private_sync.bonus_cards set ended_at=now(),ended_reason='used' where id=cur.id;
   elsif p>cur.pct then update private_sync.bonus_cards set ended_at=now(),ended_reason='replaced' where id=cur.id;
   else return new;end if;
  end if;
  insert into private_sync.bonus_cards(user_id,pct,pack_id,expires_at) values(new.user_id,p,new.pack_id,now()+make_interval(days=>c.days));
 exception when others then null; -- Un fallo aquí nunca debe impedir abrir un sobre.
 end;
 return new;
end$$;
drop trigger if exists icmx_bonus_after_pack on private_sync.pack_issues;
create trigger icmx_bonus_after_pack after insert on private_sync.pack_issues for each row execute function private_sync.bonus_on_pack();

-- Carta vigente del jugador. La tienda la consulta con la sesión del propio jugador.
create or replace function public.icmx_my_bonus() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',b.id,'pct',b.pct,'packId',b.pack_id,'expiresAt',(extract(epoch from b.expires_at)*1000)::bigint)
 from private_sync.bonus_cards b, private_sync.bonus_config c where c.enabled and b.user_id=auth.uid() and b.ended_at is null and b.expires_at>now()
$$;
revoke execute on function private_sync.bonus_designs(uuid),private_sync.bonus_used(uuid),private_sync.bonus_on_pack(),public.icmx_my_bonus() from public,anon,authenticated;
grant execute on function public.icmx_my_bonus() to authenticated;
commit;
