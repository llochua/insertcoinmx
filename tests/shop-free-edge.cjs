// Cobro con «Playera gratis»: la función solo confía en el álbum. Sin red.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{stripTypeScriptTypes}=require('node:module');
const src=stripTypeScriptTypes(fs.readFileSync(path.join(__dirname,'../supabase/functions/shop-live-shipping/index.ts'),'utf8'));
const uid='11111111-1111-4111-8111-111111111111',fid='eeeeeeee-0000-4000-8000-000000000009',bid='eeeeeeee-0000-4000-8000-000000000001',rid='33333333-3333-4333-8333-333333333333',qid='22222222-2222-4222-8222-222222222222';
let handler,free=null,pct=null,sent=null;const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s});
const fetchMock=async(u,o)=>{
 if(u.endsWith('/icmx_my_free')){assert.equal(o.headers.Authorization,'Bearer tok');return free==='down'?json({},500):json(free)}
 if(u.endsWith('/icmx_my_bonus'))return json(pct);
 if(u.endsWith('/icmx_live_bonus_state'))return json('free');
 if(u.endsWith('/auth/v1/user'))return json({id:uid,email_confirmed_at:'y',is_anonymous:false});
 if(/icmx_live_shop_(status|buyer_access|buyer_quote_guard)$/.test(u))return json(true);
 if(u.endsWith('/oauth/token'))return json({access_token:'t',expires_in:7200});
 if(u.endsWith('/quotations'))return json({id:qid,is_completed:true,rates:[{id:rid,success:true,total:'113.46',currency_code:'MXN',provider_name:'QA'}]});
 if(u.endsWith('/icmx_live_shop_cancel_unpaid_manual')){sent={rpc:'cancel',b:JSON.parse(o.body)};return json({status:'cancelled'})}
 if(/icmx_live_shop_buyer_place(_free|_bonus_v25)?$/.test(u)){sent={rpc:u.split('/').pop(),b:JSON.parse(o.body)};return json({id:rid,method:'card',subtotal:0,discount:29900,couponPct:100,shippingCost:11346,total:11346,status:'pending'})}
 throw Error('URL inesperada '+u)};
vm.runInNewContext(src,{Deno:{env:{get:k=>({SUPABASE_URL:'https://ncsloozpsjhflujpwqoi.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'s',SKYDROPX_LIVE_CLIENT_ID:'a',SKYDROPX_LIVE_CLIENT_SECRET:'b'})[k]},serve:f=>handler=f},fetch:fetchMock,Response,Request,AbortSignal,URLSearchParams,crypto,TextEncoder,TextDecoder,Date,JSON,Math,RegExp,Error,Number,Array,Map,Promise,btoa,atob,Uint8Array,setTimeout,encodeURIComponent});
const input={items:[{id:'qa',size:'S',qty:1}],expectedSubtotal:29900,delivery:{name:'QA sintético',email:'qa@example.test',phone:'5555555555',postalCode:'64000',state:'Nuevo León',city:'Monterrey',colony:'Centro',street:'Prueba',number:'1',reference:'Portón'}};
const send=async x=>{const r=await handler(new Request('https://x.test',{method:'POST',headers:{Authorization:'Bearer tok','x-icmx-identity':'album'},body:JSON.stringify(x)}));return {s:r.status,d:await r.json()}};
const card=(id,p)=>({id,pct:p,packId:'p',expiresAt:Date.now()+864e5,reserved:false});
(async()=>{
 assert.deepEqual((await send({action:'bonus'})).d,{bonus:null,free:null});
 pct=card(bid,20);free=card(fid,100);let r=(await send({action:'bonus'})).d;assert.equal(r.bonus.pct,20);assert.equal(r.free.id,fid);
 free='down';r=(await send({action:'bonus'})).d;assert.equal(r.bonus.pct,20);assert.equal(r.free,null);
 const q=(await send({...input,action:'quote'})).d,p={...input,action:'place',ticket:q.ticket,rateId:rid,requestId:rid,method:'card'};
 assert.equal((await send({...p,freeId:fid})).s,409);assert.equal(sent,null);
 free=card(fid,100);assert.equal((await send({...p,freeId:bid})).s,409);assert.equal((await send({...p,freeId:fid,bonusId:bid})).s,400);assert.equal(sent,null);
 r=await send({...p,freeId:fid});assert.equal(r.s,200);assert.equal(r.d.total,11346);assert.equal(sent.rpc,'icmx_live_shop_buyer_place_free');assert.equal(sent.b.p_bonus_id,fid);assert.equal('p_pct' in sent.b,false);
 await send({...p,bonusId:bid});assert.equal(sent.rpc,'icmx_live_shop_buyer_place_bonus_v25');
 await send(p);assert.equal(sent.rpc,'icmx_live_shop_buyer_place');
 assert.equal((await send({action:'cancel_manual',orderId:'x'})).s,400);r=await send({action:'cancel_manual',orderId:rid});assert.equal(r.d.status,'cancelled');assert.deepEqual(sent.b,{p_user:uid,p_id:rid});
 console.log('PASS función: gratis verificada con el álbum, falsa o ajena rechazada, nunca junto con porcentaje, compras normales iguales.');
})().catch(e=>{console.error(e);process.exitCode=1});
