// Base local desechable (PGlite, PostgreSQL real, sin red) con tienda y álbum completos. La usan las pruebas bonus-gratis-*.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto'),{PGlite}=require('@electric-sql/pglite');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const B1=['arcade','abuket','asteroids','ochentas','controls','collector','gamepop','mainstream','mapa','n64','snes','sonic','samus','hyrule','x','sv001','humangamer','continue','gameover','kame','nerv','gatosamurai','bitwars','blooper','aku'];
const B2=['blowme','challenger','neo','polystation','nowloading','levelup','oneplayer','linkfloyd','wirimask','zero','thankyou','triforce','omkami','hipstermario','pikaball','poketaco','tokyo3','zodiac','futbolito','virtual','mrkarate','robogodin','chocarreros','pizzcipher','fatman'];
// Con PGURL usa un PostgreSQL local desechable en lugar de PGlite (para conexiones simultáneas).
module.exports=async()=>{
 let db;if(process.env.PGURL){const {Client,types}=require('pg');if(!/127\.0\.0\.1|localhost/.test(process.env.PGURL))throw Error('Solo base local');types.setTypeParser(20,Number);db=new Client(process.env.PGURL);await db.connect();db.exec=s=>db.query(s);db.close=()=>db.end()}else db=new PGlite();
 const exec=s=>db.exec(s),query=async(s,p=[])=>(await db.query(s,p)).rows,one=async(s,p=[])=>Object.values((await query(s,p))[0])[0];
 await exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean default false,raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;
  create schema shop_lab;create table shop_lab.admins(user_id uuid);
  create schema vault;create table vault.decrypted_secrets(name text,decrypted_secret text);insert into vault.decrypted_secrets values('ICMX_BONUS_BRIDGE_KEY',repeat('a',64));
  create schema private_sync;
  create table private_sync.pack_issues(user_id uuid,request_id uuid default gen_random_uuid(),pack_id text,cards jsonb,kind text,snapshot_revision bigint,created_at timestamptz default now(),primary key(user_id,request_id));
  create table private_sync.pack_exchanges(user_id uuid,request_id uuid,snapshot_revision bigint,created_at timestamptz default now());
  create table private_sync.pack_pool(card_key text primary key,variant text);create table private_sync.navidad_inventory(user_id uuid,have jsonb,next_at timestamptz,extra integer,revision bigint);
  create table private_sync.navidad_requests(user_id uuid,request_id uuid,action text,cards jsonb,new_cards jsonb);
  create table private_sync.sync_lab_allowlist(user_id uuid primary key);
  create function private_sync.can_access_game(uuid) returns boolean language sql as $$select true$$;
  create table public.player_snapshots(user_id uuid primary key,game_format integer default 2,state jsonb,revision bigint default 1,updated_at timestamptz default now());
  create table public.player_profiles(user_id uuid primary key,public_handle text,is_public boolean);
  create schema extensions;create type extensions.http_header as(field text,value text);
  create type extensions.http_request as(method text,uri text,headers extensions.http_header[],content_type text,content text);
  create type extensions.http_response as(status int,content_type text,headers extensions.http_header[],content text);
  create function extensions.http_header(text,text) returns extensions.http_header language sql as $$select row($1,$2)::extensions.http_header$$;
  create function extensions.http_set_curlopt(text,text) returns boolean language sql as $$select true$$;
  create table public.qa_http(mode text,calls integer default 0);insert into public.qa_http values('ok');`);
 for(const d of [...B1,...B2,'invader','sensei','karma','luna'])for(const v of 'berf')await query('insert into private_sync.pack_pool values($1,$2)',[d+'_'+v,v]);
 const jos=randomUUID();await query('insert into private_sync.sync_lab_allowlist values($1)',[jos]);
 const S='supabase/sql/';
 for(const f of ['shop_live_complete','shop_live_private_qa','shop_live_manual_payment','shop_live_cancel_unpaid_card','shop_live_private_switch_manual','../../qa/sql/LIVE_PENDING_JOS_delivery_tracking_review','shop_live_mail','shop_live_bonus','shop_live_v25_bonus_and_history','shop_live_v25_mail_tracking','shop_live_free_shirt','shop_live_archive_orders']){try{await exec(read(S+f+'.sql'))}catch(e){throw Error(f+': '+e.message)}}
 await exec(`create function extensions.http(r extensions.http_request) returns extensions.http_response language plpgsql as $$
  declare j jsonb:=r.content::jsonb; m text; x jsonb;
  begin update public.qa_http set calls=calls+1 returning mode into m;
   if m='down' then return row(503,'application/json',null,'{}')::extensions.http_response;end if;
   if r.uri like '%icmx_live_bonus_bridge_v25' then x:=public.icmx_live_bonus_bridge_v25((j->>'p_id')::uuid,(j->>'p_user')::uuid,j->>'p_key',nullif(j->'p_replacement','null'::jsonb));
   elsif r.uri like '%icmx_live_free_prize' then x:=public.icmx_live_free_prize(j->>'p_key',j->>'p_action',j->'p_items');
    if m='lost' then return row(504,'application/json',null,'{}')::extensions.http_response;end if;
   else x:='false';end if;
   return row(200,'application/json',null,x::text)::extensions.http_response;
  end$$;`);
 await exec(read(S+'album_bonus_cards.sql').replace('create extension if not exists http with schema extensions;',''));
 await exec(read(S+'album_bonus_v25_lifecycle.sql'));await exec(read(S+'album_free_shirt.sql'));
 // Vigentes antes del cambio, para compararlas con producción.
 const before=await query("select p.proname,md5(pg_get_functiondef(p.oid)) h from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('shop_live','private_sync') or p.proname like 'icmx%'");
 // Todo lo nuevo se aplica dos veces.
 for(let i=0;i<2;i++)for(const f of ['shop_live_late_transfer','shop_live_free_prizes','album_bonus_rules']){try{await exec(read(S+f+'.sql'))}catch(e){throw Error(f+' ('+(i+1)+'): '+e.message)}}
 await exec(`insert into shop_live.settings(singleton,sales_enabled) values(true,true) on conflict(singleton) do update set sales_enabled=true;
  insert into shop_live.products(id,name,price) values('qa','QA sintética',29900);insert into shop_live.inventory(product_id,size,on_hand) values('qa','M',50);
  insert into shop_live.manual_payment_config values(true,'QA','QA','QA',repeat('0',18));`);
 const admin=randomUUID();await query("insert into auth.users values($1,'admin@example.test',now(),false,'{}')",[admin]);await query('insert into shop_live.admins values($1)',[admin]);
 const as=u=>query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
 let n=0;
 const cardsOf=(count,vs='berf')=>{const o={};for(const v of vs)for(const d of [...B1,...B2]){if(Object.keys(o).length>=count)return o;o[d+'_'+v]=1}return o};
 const user=async({have={},id=randomUUID(),anon=false,mail=true,hours=48,nav={}}={})=>{n++;
  await query("insert into auth.users values($1,$2,$3,$4,'{}')",[id,'u'+n+'@example.test',mail?new Date():null,anon]);
  await query('insert into public.player_snapshots(user_id,state) values($1,$2)',[id,JSON.stringify({app:'insertcoinmx-album',format:2,data:{have,rate:{},pk:[],fg:1,ini:'QAA',extra:999,welcomeLeft:0,freeUsed:2,freeCycle:Math.floor(Date.now()/21600000),test:0}})]);
  if(Object.keys(nav).length)await query('insert into private_sync.navidad_inventory(user_id,have) values($1,$2)',[id,JSON.stringify(nav)]);
  if(hours!==null)await query("insert into private_sync.pack_issues(user_id,pack_id,cards,kind,created_at) values($1,'primero','[]','welcome',now()-make_interval(mins=>$2))",[id,Math.round(hours*60)]);return id};
 const pack=(u,kind='daily',cards=[])=>query('insert into private_sync.pack_issues(user_id,pack_id,cards,kind) values($1,$2,$3,$4)',[u,randomUUID(),JSON.stringify(cards),kind]);
 const delivery=k=>JSON.stringify({name:'QA sintética',email:'p'+k+'@example.test',phone:String(5500000000+k),street:'Calle '+k,number:'1',postalCode:'00000',reference:'QA'});
 let k=0;const ship='{"quoteId":"qa","rateId":"qa","carrier":"QA"}';
 const buy=async(u,{qty=1,method='transfer',free=null,bonus=null,id=randomUUID(),d}={})=>{const dv=d||delivery(++k),items=JSON.stringify([{id:'qa',size:'M',qty}]),base=[u,id,method,items,qty*29900,16000,ship,dv];
  if(free)return one('select public.icmx_live_shop_buyer_place_free($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[...base,free.id,free.expiresAt]);
  if(bonus)return one('select public.icmx_live_shop_buyer_place_bonus_v25($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[...base,bonus.id,bonus.pct,bonus.expiresAt]);
  return one('select public.icmx_live_shop_buyer_place($1,$2,$3,$4,$5,$6,$7,$8)',base)};
 const review=async(id,s,ref)=>{await as(admin);return one('select public.icmx_live_shop_manual_review($1,$2,$3)',[id,s,ref||null])};
 const age=(id,h)=>query("update shop_live.orders set expires_at=now()-make_interval(hours=>$2) where id=$1",[id,h]);
 const stock=async()=>(await query("select on_hand,reserved from shop_live.inventory where product_id='qa' and size='M'"))[0];
 const setStock=(h,r=0)=>query("update shop_live.inventory set on_hand=$1,reserved=$2 where product_id='qa'",[h,r]);
 const my=async(u,w)=>{await as(u);return one('select public.icmx_my_'+w+'()')};
 return {db,exec,query,one,read,B1,B2,jos,admin,as,user,pack,cardsOf,delivery,buy,review,age,stock,setStock,my,before};
};
