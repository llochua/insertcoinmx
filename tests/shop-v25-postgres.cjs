// Offline regression using PGlite (actual PostgreSQL engine; no network).
// Run: npm install --no-save --no-package-lock @electric-sql/pglite@0.6.4
//      node tests/shop-v25-postgres.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
const base=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(base,p),'utf8');
(async()=>{
 const db=new PGlite();const exec=s=>db.exec(s);const query=async(s,p=[])=>{const r=await db.query(s,p);return r.rows};const one=async(s,p=[])=>Object.values((await query(s,p))[0])[0];
 try{
  await exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create schema shop_lab;create table shop_lab.admins(user_id uuid);
    create schema vault;create table vault.decrypted_secrets(name text,decrypted_secret text);
    insert into vault.decrypted_secrets values('ICMX_BONUS_BRIDGE_KEY',repeat('a',64));
    create schema private_sync;create table private_sync.pack_issues(user_id uuid,kind text,pack_id text primary key);
    create table public.player_snapshots(user_id uuid,state jsonb);
    create schema extensions;create type extensions.http_header as(field text,value text);
    create type extensions.http_request as(method text,uri text,headers extensions.http_header[],content_type text,content text);
    create type extensions.http_response as(status int,content_type text,headers extensions.http_header[],content text);
    create function extensions.http_header(text,text) returns extensions.http_header language sql as $$select row($1,$2)::extensions.http_header$$;
    create function extensions.http_set_curlopt(text,text) returns boolean language sql as $$select true$$;
    create table public.qa_http(mode text);insert into public.qa_http values('ok');`);
  for(const f of ['supabase/sql/shop_live_complete.sql','supabase/sql/shop_live_private_qa.sql','supabase/sql/shop_live_manual_payment.sql','supabase/sql/shop_live_cancel_unpaid_card.sql','supabase/sql/shop_live_private_switch_manual.sql','qa/sql/LIVE_PENDING_JOS_delivery_tracking_review.sql','supabase/sql/shop_live_mail.sql','supabase/sql/shop_live_bonus.sql','supabase/sql/shop_live_v25_bonus_and_history.sql','supabase/sql/shop_live_v25_mail_tracking.sql']){
   try{await exec(read(f))}catch(e){throw Error(f+': '+e.message)}
  }
  // HTTP adapter is fully synthetic. It calls the real bridge SQL in this local DB.
  await exec(`create function extensions.http(r extensions.http_request) returns extensions.http_response language plpgsql as $$
    declare j jsonb:=r.content::jsonb; m text; result jsonb;
    begin select mode into m from public.qa_http;
      if m='down' then return row(503,'application/json',null,'{}')::extensions.http_response;end if;
      if r.uri like '%icmx_live_bonus_bridge_v25' then
       result:=public.icmx_live_bonus_bridge_v25((j->>'p_id')::uuid,(j->>'p_user')::uuid,j->>'p_key',nullif(j->'p_replacement','null'::jsonb));
       if m='lost' and nullif(j->'p_replacement','null'::jsonb) is not null then return row(504,'application/json',null,'{}')::extensions.http_response;end if;
       return row(200,'application/json',null,result::text)::extensions.http_response;
      end if;
      return row(200,'application/json',null,'false')::extensions.http_response;
    end$$;`);
  await exec(read('supabase/sql/album_bonus_cards.sql').replace('create extension if not exists http with schema extensions;','-- local HTTP stub'));
  await exec(read('supabase/sql/album_bonus_v25_lifecycle.sql'));
  assert.equal(await one('select shop_live.is_open()'),false);
  assert.equal(await one('select enabled from private_sync.bonus_config'),false);
  // Only in this disposable test DB, force the drawing probability and allow test purchases.
  await exec(`insert into shop_live.settings(singleton,sales_enabled) values(true,true) on conflict(singleton) do update set sales_enabled=true;
   update private_sync.bonus_config set enabled=true,odds='[[0,100000000,100000000,1]]';
   insert into shop_live.products(id,name,price) values('qa','QA sintética',29900);
   insert into shop_live.inventory(product_id,size,on_hand) values('qa','M',20);
   insert into shop_live.manual_payment_config values(true,'QA','QA','QA',repeat('0',18));`);
  const mk=async()=>{let u=randomUUID(),b=randomUUID();await query('insert into auth.users values($1,$2,now())',[u,'qa@example.test']);await query("insert into private_sync.bonus_cards(id,user_id,pct,pack_id,expires_at) values($1,$2,20,'synthetic',now()+interval '30 days')",[b,u]);return {u,b}};
  const pack=async u=>query("insert into private_sync.pack_issues values($1,'daily',$2)",[u,randomUUID()]);
  const active=async u=>query("select id,pct from private_sync.bonus_cards where user_id=$1 and ended_at is null",[u]);
  const me=async u=>{await query("select set_config('request.jwt.claim.sub',$1,false)",[u]);return one('select public.icmx_my_bonus()')};
  const place=async(u,b,pct=20,id=randomUUID())=>{
    const o=await one(`select public.icmx_live_shop_buyer_place_bonus_v25($1,$2,'card','[{"id":"qa","size":"M","qty":1}]',29900,16000,'{"quoteId":"qa","rateId":"qa","carrier":"QA"}','{"name":"QA sintética","email":"qa@example.test","phone":"5555555555","street":"Prueba","number":"1","postalCode":"00000","reference":"QA"}',$3,$4,$5)`,[u,id,b,pct,Date.now()+86400000]);return o;
  };
  const a=await mk(),order=await place(a.u,a.b);
  assert.equal(order.discount,5980);assert.equal(order.shippingCost,16000);assert.equal(order.total,39920);
  // Pending: a guaranteed better roll must NOT replace the reserved card.
  await pack(a.u);assert.deepEqual(await active(a.u),[{id:a.b,pct:20}]);assert.equal((await me(a.u)).reserved,true);
  await assert.rejects(place(a.u,a.b),/en uso|reservada/);
  // Expired pending: inventory is released and better card replaces old only now.
  await query("update shop_live.orders set expires_at=now()-interval '1 minute' where id=$1",[order.id]);
  await pack(a.u);const improved=(await active(a.u))[0];assert.equal(improved.pct,40);assert.notEqual(improved.id,a.b);
  assert.equal(await one("select status from shop_live.orders where id=$1",[order.id]),'expired');
  assert.equal(await one('select shop_live.bonus_state_v25($1)',[a.b]),'replaced');
  await assert.rejects(place(a.u,a.b),/no está vigente/);
  // Paid: card is hidden immediately, a future lucky pack may issue another.
  const b=await mk(),paid=await place(b.u,b.b);
  await one("select public.icmx_live_shop_buyer_mp($1,$2,'start',null,null)",[b.u,paid.id]);
  await one("select public.icmx_live_shop_buyer_mp($1,$2,'result','approved','synthetic')",[b.u,paid.id]);
  assert.equal(await me(b.u),null);assert.equal((await active(b.u)).length,0);
  await pack(b.u);assert.equal((await active(b.u))[0].pct,40);
  // Fail closed on store outage and repair exact successor after a lost response.
  const c=await mk();await exec("update public.qa_http set mode='down'");await pack(c.u);
  assert.deepEqual(await active(c.u),[{id:c.b,pct:20}]);assert.equal(await me(c.u),null);
  await exec("update public.qa_http set mode='lost'");await pack(c.u);
  assert.deepEqual(await active(c.u),[{id:c.b,pct:20}]);
  await exec("update public.qa_http set mode='ok'");const repaired=await me(c.u);assert.equal(repaired.pct,40);assert.notEqual(repaired.id,c.b);
  assert.equal((await active(c.u)).length,1);
  // Forged bridge key rejected. No direct access to trusted checkout RPC.
  await assert.rejects(one("select public.icmx_live_bonus_bridge_v25($1,$2,'invalid',null)",[a.b,a.u]),/Acceso interno/);
  assert.equal(await one("select has_function_privilege('anon','public.icmx_live_shop_buyer_place_bonus_v25(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,integer,bigint)','execute')"),false);
  // Tracking correction A→B→A→B must enqueue three distinct revisions.
  await query("insert into shop_live.admins values($1)",[b.u]);await query("select set_config('request.jwt.claim.sub',$1,false)",[b.u]);
  await one("select shop_live.record_shipment($1,'QA','AAAAA')",[paid.id]);
  for(const [from,to] of [['AAAAA','BBBBB'],['BBBBB','AAAAA'],['AAAAA','BBBBB']]) await one("select shop_live.correct_shipment($1,'QA',$2,'QA',$3)",[paid.id,to,from]);
  assert.equal(Number(await one("select count(*) from shop_live.mail_outbox where order_id=$1 and event='tracking_updated'",[paid.id])),3);
  await exec('set role service_role');
  const history=await one('select public.icmx_live_shop_my_orders_v25($1,0)',[a.u]);assert.equal(history.length,1);assert.equal(history[0].id,order.id);
  assert.equal((await one('select public.icmx_live_shop_my_orders_v25($1,20)',[a.u])).length,0);
  await exec('reset role');
  console.log('PASS PostgreSQL local: pending, expired, paid, outage, lost response recovery; no double reserve; coupon only on shirts; paginated private history; A-B-A-B events.');
 }finally{await db.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
