// Offline regression using PGlite (actual PostgreSQL engine; no network).
// Run: npm install --no-save --no-package-lock @electric-sql/pglite@0.6.4
//      node tests/shop-free-postgres.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
const base=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(base,p),'utf8');
(async()=>{
 const db=new PGlite();const exec=s=>db.exec(s);const query=async(s,p=[])=>{const r=await db.query(s,p);return r.rows};const one=async(s,p=[])=>Object.values((await query(s,p))[0])[0];
 try{
  await exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean default false);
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
  for(const f of ['supabase/sql/shop_live_complete.sql','supabase/sql/shop_live_private_qa.sql','supabase/sql/shop_live_manual_payment.sql','supabase/sql/shop_live_cancel_unpaid_card.sql','supabase/sql/shop_live_private_switch_manual.sql','qa/sql/LIVE_PENDING_JOS_delivery_tracking_review.sql','supabase/sql/shop_live_mail.sql','supabase/sql/shop_live_bonus.sql','supabase/sql/shop_live_v25_bonus_and_history.sql','supabase/sql/shop_live_v25_mail_tracking.sql','supabase/sql/shop_live_free_shirt.sql','supabase/sql/shop_live_free_shirt.sql']){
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
  await exec(read('supabase/sql/album_free_shirt.sql'));await exec(read('supabase/sql/album_free_shirt.sql'));
  assert.equal(await one('select free_enabled from private_sync.bonus_config'),false);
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
  const user=async(n=50,anon=false)=>{const u=randomUUID();await query('insert into auth.users values($1,$2,now(),$3)',[u,'qa@example.test',anon]);
   const have={};for(let i=0;i<n;i++)have['d'+i+'_b']=1;await query('insert into public.player_snapshots values($1,$2)',[u,JSON.stringify({data:{have}})]);return u};
  const free=async u=>{await query("select set_config('request.jwt.claim.sub',$1,false)",[u]);return one('select public.icmx_my_free()')};
  const count=async()=>Number(await one('select count(*) from private_sync.bonus_free_cards'));
  const buy=async(u,f,items=[{id:'qa',size:'M',qty:1}],method='card',id=randomUUID(),ship=16000)=>one(`select public.icmx_live_shop_buyer_place_free($1,$2,$3,$4,$5,$6,'{"quoteId":"qa","rateId":"qa","carrier":"QA"}','{"name":"QA sintética","email":"qa@example.test","phone":"5555555555","street":"Prueba","number":"1","postalCode":"00000","reference":"QA"}',$7,$8)`,[u,id,method,JSON.stringify(items),items.reduce((n,x)=>n+x.qty*29900,0),ship,f.id,f.expiresAt]);
  await exec("update private_sync.bonus_config set odds='[[0,1000000000,1000000000,1000000000]]'");
  // Apagada: nunca sale, ni con 50 diseños.
  const u0=await user();for(let i=0;i<20;i++)await pack(u0);assert.equal(await count(),0);
  await exec('update private_sync.bonus_config set free_enabled=true');await pack(u0);assert.equal(await count(),0,'sin frecuencia no sale');
  await exec('update private_sync.bonus_config set free_one_in=1');
  await pack(await user(49));await pack(await user(50,true));assert.equal(await count(),0,'49 diseños o invitado no recibe');
  // Seis en total, una por persona, y el sobre siempre se abre.
  const w=[];for(let i=0;i<9;i++){const u=await user();w.push(u);await pack(u);await pack(u)}
  assert.equal(await count(),6);assert.equal(Number(await one('select count(distinct user_id) from private_sync.bonus_free_cards')),6);
  assert.equal(await free(w[7]),null);
  // Una playera: $0 de playera, solo se paga envío. Reintento idéntico no duplica.
  const f=await free(w[0]);assert.equal(f.pct,100);assert.equal(f.reserved,false);
  const oid=randomUUID(),o=await buy(w[0],f,undefined,'card',oid);
  assert.deepEqual([o.subtotal,o.discount,o.couponPct,o.shippingCost,o.total],[0,29900,100,16000,16000]);
  assert.equal((await buy(w[0],f,undefined,'card',oid)).id,oid);
  assert.equal((await free(w[0])).reserved,true);
  await assert.rejects(buy(w[0],f),/en uso|reservada/);
  // Venció sin pagar: la carta vuelve a estar libre y la pieza regresa.
  await query("update shop_live.orders set expires_at=now()-interval '1 minute' where id=$1",[oid]);
  assert.equal((await free(w[0])).reserved,false);
  const o2=await buy(w[0],f);await one("select public.icmx_live_shop_buyer_mp($1,$2,'start',null,null)",[w[0],o2.id]);
  await one("select public.icmx_live_shop_buyer_mp($1,$2,'result','approved','synthetic')",[w[0],o2.id]);
  assert.equal(await free(w[0]),null);await assert.rejects(buy(w[0],f),/no está vigente/);
  await assert.rejects(buy(w[0],{id:randomUUID(),expiresAt:f.expiresAt}),/no está vigente/,'una por persona');
  for(let i=0;i<5;i++)await pack(w[0]);assert.equal(await count(),6);assert.equal(await free(w[0]),null);
  // Tres playeras: solo una gratis, dos a precio normal.
  const f1=await free(w[1]),o3=await buy(w[1],f1,[{id:'qa',size:'M',qty:3}],'transfer');
  assert.deepEqual([o3.subtotal,o3.discount,o3.total],[59800,29900,75800]);
  // La carta de otra persona, sin envío o vencida no sirve.
  const f2=await free(w[2]);await assert.rejects(buy(w[2],f2,undefined,'card',randomUUID(),0),/Cotiza/);
  await assert.rejects(buy(w[2],{...f2,expiresAt:Date.now()-1}),/no está vigente/);
  await query("update private_sync.bonus_free_cards set expires_at=now()-interval '1 second' where user_id=$1",[w[2]]);assert.equal(await free(w[2]),null);
  assert.equal(await one('select ended_reason from private_sync.bonus_free_cards where user_id=$1',[w[2]]),'expired');
  // Tienda caída: no se ofrece ni se pierde.
  await exec("update public.qa_http set mode='down'");assert.equal(await free(w[3]),null);await exec("update public.qa_http set mode='ok'");assert.equal((await free(w[3])).pct,100);
  // Convive con la de porcentaje: usar la gratis no gasta la otra.
  await query("insert into private_sync.bonus_cards(user_id,pct,pack_id,expires_at) values($1,20,'s',now()+interval '30 days')",[w[3]]);
  await buy(w[3],await free(w[3]));assert.equal((await me(w[3])).reserved,false);
  // Un pedido normal no puede quedar en $0; la función no es pública; el total de playeras cuadra.
  await assert.rejects(query("update shop_live.orders set subtotal=0,coupon_pct=20 where id=$1",[o3.id]),/orders_subtotal_check/);
  for(const r of ['anon','authenticated'])assert.equal(await one("select has_function_privilege($1,'public.icmx_live_shop_buyer_place_free(uuid,uuid,text,jsonb,integer,integer,jsonb,jsonb,uuid,bigint)','execute')",[r]),false);
  assert.equal(await one("select has_function_privilege('anon','public.icmx_my_free()','execute')"),false);
  // Vencida sin usar: regresa para otra persona y nunca vuelve a quien la dejó ir.
  const alive=async()=>Number(await one("select count(*) from private_sync.bonus_free_cards where ended_reason is distinct from 'expired'"));
  assert.equal(await alive(),5);await pack(w[2]);assert.equal(await count(),6,'quien la dejó vencer no recibe otra');
  const n1=await user();await pack(n1);assert.equal(await alive(),6);assert.equal((await free(n1)).pct,100);
  await pack(await user());assert.equal(await alive(),6,'nunca más de seis');
  // El dueño no volvió: vence y se libera al salir la siguiente. Con la tienda caída o apartada, no.
  await query("update private_sync.bonus_free_cards set expires_at=now()-interval '1 second' where user_id=$1",[w[4]]);
  await exec("update public.qa_http set mode='down'");await pack(await user());assert.equal(await count(),7);await exec("update public.qa_http set mode='ok'");
  const n2=await user();await pack(n2);assert.equal(await alive(),6);assert.equal((await free(n2)).pct,100);
  await query("update private_sync.bonus_free_cards set expires_at=now()-interval '1 second' where user_id=$1",[w[3]]);await pack(await user());assert.equal(await count(),8,'apartada en un pedido no se libera');
  assert.equal(await one('select ended_reason from private_sync.bonus_free_cards where user_id=$1',[w[3]]),null);
  // Correos reales de esos pedidos: se generan y cuadran.
  const mails=await query("select event,audience,order_id from shop_live.mail_outbox");assert.ok(mails.length>0);
  const {render}=await import('../supabase/functions/shop-live-mail/template.mjs');
  const sample={id:o2.id,method:'card',items:o2.items,subtotal:0,discount:29900,couponPct:100,shipping:16000,total:16000,name:'QA'};
  const mail=render({event:'payment_confirmed',audience:'buyer',order:sample});assert.match(mail.text,/Playera gratis: -\$299\.00/);assert.match(mail.text,/Total: \$160\.00/);
  console.log('PASS Playera gratis: apagada por defecto, 50 diseños, 6 en total, una por persona, solo envío, vencimiento, caída, convivencia y correo.');
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
