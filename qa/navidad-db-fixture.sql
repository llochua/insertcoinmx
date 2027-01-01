-- Isolated PostgreSQL CI fixture. Never run against the production project.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema private_sync;
create table auth.users(id uuid primary key,is_anonymous boolean not null default false,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function private_sync.can_access_game(uid uuid) returns boolean language sql stable as $$select exists(select 1 from auth.users where id=uid)$$;
create table public.player_snapshots(user_id uuid primary key,game_format int not null,state jsonb not null,revision bigint not null,updated_at timestamptz default now());
create table public.player_profiles(user_id uuid primary key,public_handle text,is_public boolean);
create table private_sync.pack_pool(card_key text primary key,variant text not null);
create table private_sync.pack_issues(user_id uuid,request_id uuid,pack_id text,cards jsonb,kind text,snapshot_revision bigint,primary key(user_id,request_id));
grant usage on schema public,auth to authenticated,anon;
insert into auth.users values
 ('00000000-0000-0000-0000-000000000001',false,now(),'{}'),
 ('00000000-0000-0000-0000-000000000002',false,now(),'{}'),
 ('00000000-0000-0000-0000-000000000003',true,null,'{}');
insert into public.player_profiles values
 ('00000000-0000-0000-0000-000000000001','qa_one',true),
 ('00000000-0000-0000-0000-000000000002','qa_two',true),
 ('00000000-0000-0000-0000-000000000003','qa_guest',true);
insert into public.player_snapshots(user_id,game_format,state,revision)
select id,2,jsonb_build_object('app','insertcoinmx-album','format',2,'data',jsonb_build_object('have','{}'::jsonb,'rate','{}'::jsonb,'ini','QAA','pk','[]'::jsonb,'welcomeLeft',3,'extra',0,'test',0)),1 from auth.users;
create table if not exists private_sync.album_blocks(block integer not null,design text primary key,legacy text not null); -- la usa bonus_progress
