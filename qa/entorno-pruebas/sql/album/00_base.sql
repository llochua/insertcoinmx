-- Solo pruebas. Tablas del álbum que usan las cartas BONUS y Gratis, con las mismas columnas que producción (29 dic 2026).
-- No incluye el juego completo: abrir sobres se simula insertando en pack_issues, que dispara la lógica real de cartas.
create schema if not exists private_sync;
revoke all on schema private_sync from public,anon,authenticated;
create table private_sync.guest_public_identities(user_id uuid primary key,ini text not null,handle text not null,created_at timestamptz not null default now());
create table private_sync.pack_issues(user_id uuid not null,request_id uuid not null default gen_random_uuid(),pack_id text not null,cards jsonb not null,kind text not null,snapshot_revision bigint not null default 1,created_at timestamptz not null default now(),primary key(user_id,request_id));
create table private_sync.pack_exchanges(user_id uuid not null,request_id uuid not null,snapshot_revision bigint not null,created_at timestamptz not null default now());
create table private_sync.pack_pool(card_key text primary key,variant text not null);
create table private_sync.navidad_inventory(user_id uuid not null,have jsonb not null default '{}',next_at timestamptz not null default '-infinity',extra integer not null default 0,revision bigint not null default 0);
create table private_sync.navidad_requests(user_id uuid not null,request_id uuid not null,action text not null,cards jsonb not null default '[]',new_cards jsonb not null default '[]');
create table private_sync.season_inventory(season text not null,user_id uuid not null,have jsonb not null default '{}',next_at timestamptz not null default '-infinity',extra integer not null default 0,revision bigint not null default 0);
create table private_sync.sync_lab_allowlist(user_id uuid primary key);
create function private_sync.can_access_game(uuid) returns boolean language sql as $$select true$$;
create table public.player_snapshots(user_id uuid primary key,game_format integer not null default 2,state jsonb not null,revision bigint not null default 1,updated_at timestamptz not null default now());
create table public.player_profiles(user_id uuid primary key,public_handle text,is_public boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
alter table public.player_snapshots enable row level security;
alter table public.player_profiles enable row level security;
insert into private_sync.pack_pool select d||'_'||v,v from unnest(array['arcade','abuket','asteroids','ochentas','controls','collector','gamepop','mainstream','mapa','n64','snes','sonic','samus','hyrule','x','sv001','humangamer','continue','gameover','kame','nerv','gatosamurai','bitwars','blooper','aku','blowme','challenger','neo','polystation','nowloading','levelup','oneplayer','linkfloyd','wirimask','zero','thankyou','triforce','omkami','hipstermario','pikaball','poketaco','tokyo3','zodiac','futbolito','virtual','mrkarate','robogodin','chocarreros','pizzcipher','fatman','invader','sensei','karma','luna']) d cross join unnest(array['b','e','r','f']) v;
