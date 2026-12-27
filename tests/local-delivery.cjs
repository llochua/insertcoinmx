// Entrega local a convenir. PGlite y proveedores simulados: sin red, cobros ni correos.
// npm install --no-save --no-package-lock @electric-sql/pglite@0.6.4 && node tests/local-delivery.cjs
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto'),{stripTypeScriptTypes}=require('node:module');
const {PGlite}=require('@electric-sql/pglite');const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
(async()=>{
 const db=new PGlite(),one=async(s,p=[])=>Object.values((await db.query(s,p)).rows[0])[0];
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean default false);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create schema shop_lab;create table shop_lab.admins(user_id uuid);create schema vault;create table vault.decrypted_secrets(name text,decrypted_secret text);insert into vault.decrypted_secrets values('ICMX_BONUS_BRIDGE_KEY',repeat('a',64));`);
 for(const f of ['supabase/sql/shop_live_complete.sql','supabase/sql/shop_live_private_qa.sql','supabase/sql/shop_live_manual_payment.sql','supabase/sql/shop_live_cancel_unpaid_card.sql','supabase/sql/shop_live_private_switch_manual.sql','qa/sql/LIVE_PENDING_JOS_delivery_tracking_review.sql','supabase/sql/shop_live_mail.sql','supabase/sql/shop_live_bonus.sql','supabase/sql/shop_live_v25_bonus_and_history.sql','supabase/sql/shop_live_v25_mail_tracking.sql','supabase/sql/shop_live_free_shirt.sql','supabase/sql/shop_live_late_transfer.sql','supabase/sql/shop_live_free_prizes.sql','supabase/sql/shop_live_local_delivery.sql','supabase/sql/shop_live_local_delivery.sql','supabase/sql/shop_live_free_shipping_tbd.sql','supabase/sql/shop_live_free_shipping_tbd.sql'])try{await db.exec(read(f))}catch(e){throw Error(f+': '+e.message)}
 const admin=randomUUID();
 await db.exec(`insert into shop_live.settings(singleton,sales_enabled) values(true,true) on conflict(singleton) do update set sales_enabled=true;
  insert into shop_live.products(id,name,price) values('qa','QA',29900);insert into shop_live.inventory(product_id,size,on_hand) values('qa','M',20);insert into shop_live.manual_payment_config values(true,'QA','QA','QA',repeat('0',18));
  insert into auth.users(id,email,email_confirmed_at) values('${admin}','a@example.test',now());insert into shop_live.admins values('${admin}');`);
 const LOCAL={quoteId:'local',rateId:'local',carrier:'Entrega local',service:'A convenir',days:''},PKG={quoteId:'q',rateId:'r',carrier:'QA'};
 const addr=(cp,phone='5555555555',email='qa@example.test')=>JSON.stringify({name:'QA sintética',email,phone,street:'Prueba',number:'1',postalCode:cp,reference:'QA'});
 const items='[{"id":"qa","size":"M","qty":1}]';
 const place=(cp,cost,ship,method='transfer')=>one('select public.icmx_live_shop_buyer_place($1,$2,$3,$4,29900,$5,$6,$7)',[randomUUID(),randomUUID(),method,items,cost,JSON.stringify(ship),addr(cp)]);
 const stock=async()=>(await db.query("select on_hand,reserved from shop_live.inventory where size='M'")).rows[0];
 for(const cp of ['78000','78399','78394','78421','78430','78439']){const o=await place(cp,0,LOCAL);assert.equal(o.total,29900);assert.equal(o.shippingCost,0)}
 for(const cp of ['64000','78400','78426','78440','79000'])await assert.rejects(place(cp,0,LOCAL),/Cotización inválida/);
 await assert.rejects(place('78000',0,PKG),/Cotización inválida/);await assert.rejects(place('78000',9000,LOCAL),/Cotización inválida/);
 assert.equal((await place('64000',9000,PKG)).total,38900);
 // Playera gratis: sin nada que cobrar queda confirmada, descuenta una pieza y se puede reintentar.
 let before=await stock();const u=randomUUID(),card=randomUUID(),id=randomUUID(),exp=Date.now()+864e5;
 const free=(id,method='transfer')=>one('select public.icmx_live_shop_buyer_place_free($1,$2,$3,$4,29900,0,$5,$6,$7,$8)',[u,id,method,items,JSON.stringify(LOCAL),addr('78430','4440000000','g@example.test'),card,exp]);
 await assert.rejects(free(randomUUID(),'card'),/Pedido inválido/);
 let o=await free(id);assert.equal(o.status,'confirmed');assert.equal(o.total,0);assert.deepEqual(await stock(),{on_hand:before.on_hand-1,reserved:before.reserved});
 assert.equal((await free(id)).id,id);assert.deepEqual(await stock(),{on_hand:before.on_hand-1,reserved:before.reserved});await assert.rejects(free(randomUUID()));
 // Playera gratis a otro estado: envío a convenir solo si va sola y con la carta.
 const G={quoteId:'gratis',rateId:'gratis',carrier:'Envío a convenir',service:'Playera gratis',days:''};
 const freeFar=(items,sub,ship,cost)=>one('select public.icmx_live_shop_buyer_place_free($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[randomUUID(),randomUUID(),'transfer',JSON.stringify(items),sub,cost,JSON.stringify(ship),addr('64000','8'+String(Math.random()).slice(2,11),randomUUID()+'@example.test'),randomUUID(),exp]);
 before=await stock();o=await freeFar([{id:'qa',size:'M',qty:1}],29900,G,0);assert.equal(o.status,'confirmed');assert.equal(o.total,0);assert.equal((await stock()).on_hand,before.on_hand-1);const farFree=o.id;
 await assert.rejects(freeFar([{id:'qa',size:'M',qty:2}],59800,G,0),/Cotiza el envío/);await assert.rejects(freeFar([{id:'qa',size:'M',qty:1}],29900,PKG,0),/Cotiza el envío/);await assert.rejects(freeFar([{id:'qa',size:'M',qty:1}],29900,G,9000),/Cotización inválida/);
 o=await freeFar([{id:'qa',size:'M',qty:2}],59800,PKG,9000);assert.equal(o.total,38900);
 for(const cp of ['64000','78000'])await assert.rejects(place(cp,0,G),/Cotización inválida/);
 // Entregar sin rastreo; un pedido foráneo lo sigue exigiendo.
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[admin]);
 o=await one("select shop_live.record_shipment($1,'Entrega local','')",[id]);assert.equal(o.status,'shipped');assert.equal(o.trackingNumber,null);
 await assert.rejects(one("select shop_live.record_shipment($1,'Estafeta','')",[farFree]),/rastreo/);assert.equal((await one("select shop_live.record_shipment($1,'Estafeta','ABC12345')",[farFree])).trackingNumber,'ABC12345');
 const far=await place('64000',9000,PKG);await one("select public.icmx_live_shop_manual_review($1,'confirmed','REF1')",[far.id]);await assert.rejects(one("select shop_live.record_shipment($1,'Estafeta','')",[far.id]),/rastreo/);
 const events=(await db.query("select event||':'||audience e from shop_live.mail_outbox where order_id=$1 order by 1",[id])).rows.map(x=>x.e);assert.ok(events.includes('payment_confirmed:operations')&&events.includes('shipped:buyer'));
 // Función: mismos códigos postales que la base, sin llamar a la paquetería.
 let handler,sent,sky=0,card2=null;const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s}),uid=randomUUID();
 const fetchMock=async(url,opt)=>{if(url.includes('skydropx')){sky++;return json({},500)}if(url.endsWith('/auth/v1/user'))return json({id:uid,email_confirmed_at:'y'});if(url.endsWith('icmx_my_free'))return json(card2);if(url.endsWith('buyer_place')||url.endsWith('place_free')){sent=JSON.parse(opt.body);return json({id:sent.request_id,status:'pending'})}if(url.endsWith('manual_status'))return json({status:'pending'});return json(true)};
 vm.runInNewContext(stripTypeScriptTypes(read('supabase/functions/shop-live-shipping/index.ts')),{Deno:{env:{get:k=>k==='SUPABASE_URL'?'https://ncsloozpsjhflujpwqoi.supabase.co':'x'},serve:f=>handler=f},fetch:fetchMock,Response,Request,AbortSignal,URLSearchParams,crypto,TextEncoder,TextDecoder,Date,JSON,Math,RegExp,Error,Number,Array,Map,btoa,atob,Uint8Array,setTimeout,encodeURIComponent,console});
 const send=async x=>{const r=await handler(new Request('https://x.test',{method:'POST',headers:{Authorization:'Bearer t','x-icmx-identity':'album'},body:JSON.stringify(x)}));return {s:r.status,d:await r.json()}};
 const base=cp=>({items:JSON.parse(items),expectedSubtotal:29900,delivery:{...JSON.parse(addr(cp)),state:'San Luis Potosí',city:'San Luis Potosí',colony:'Centro'}});
 const q=await send({...base('78000'),action:'quote'});assert.equal(q.d.rates[0].cost,0);assert.equal(sky,0);
 const pl={action:'place',ticket:q.d.ticket,rateId:'local',method:'transfer',requestId:randomUUID()};
 assert.equal((await send({...base('78000'),...pl})).s,200);assert.equal(sent.p_shipping_cost,0);assert.equal((await send({...base('64000'),...pl})).s,409);
 card2={id:card,pct:100,expiresAt:exp,reserved:false};const fq=await send({...base('64000'),action:'quote',freeId:card});assert.equal(fq.d.rates[0].rateId,'gratis');assert.equal(sky,0);
 const fp={...base('64000'),action:'place',ticket:fq.d.ticket,rateId:'gratis',method:'transfer',requestId:randomUUID()};
 assert.equal((await send({...fp,freeId:card})).s,200);assert.equal(sent.p_shipping.rateId,'gratis');assert.equal((await send(fp)).s,409);
 const two={...base('64000'),items:[{id:'qa',size:'M',qty:2}],expectedSubtotal:59800};await send({...two,action:'quote',freeId:card});assert.ok(sky>0);
 sky=0;await send({...base('64000'),action:'quote',freeId:randomUUID()});assert.ok(sky>0);sky=0;card2=null;await send({...base('64000'),action:'quote',freeId:card});assert.ok(sky>0);
 const js=/const isLocal=\(cp:string\)=>(\/.*?\/)\.test/.exec(read('supabase/functions/shop-live-shipping/index.ts'))[1],re=new RegExp(js.slice(1,-1));
 for(let n=77990;n<79010;n++){const cp=String(n);assert.equal(re.test(cp),await one('select shop_live.is_local_delivery($1,$2)',[JSON.stringify(LOCAL),addr(cp)]),cp)}
 // Correos.
 const {render}=await import('../supabase/functions/shop-live-mail/template.mjs');
 const m=(event,audience,x={})=>render({event,audience,order:{id,method:'transfer',items:[{name:'QA',size:'M',qty:1,unitPrice:29900}],subtotal:29900,discount:0,shipping:0,total:29900,name:'Ana',carrier:'Entrega local',service:'A convenir',address:JSON.parse(addr('78000')),...x}});
 assert.match(m('payment_confirmed','buyer').text,/acordar la entrega[\s\S]*Envío: A convenir/);assert.match(m('payment_confirmed','operations',{subtotal:0,discount:29900,couponPct:100,total:0}).text,/sin nada que cobrar[\s\S]*Sin cobro/);assert.match(m('shipped','buyer').subject,/entregado/);const g={subtotal:0,discount:29900,couponPct:100,total:0,carrier:'Envío a convenir',service:'Playera gratis'};assert.match(m('payment_confirmed','operations',g).text,/registra el rastreo/);assert.match(m('payment_confirmed','buyer',g).text,/acordar el envío/);assert.match(m('shipped','buyer',{...g,carrier:'Estafeta',tracking:'ABC12345'}).text,/va en camino[\s\S]*ABC12345/);assert.match(m('payment_confirmed','buyer',{shipping:9000,total:38900}).text,/número de rastreo[\s\S]*Envío: \$90\.00/);
 console.log('PASS entrega local: códigos postales, cobro, Playera gratis, entrega sin rastreo, función y correos.');
})().catch(e=>{console.error(e);process.exit(1)});
