const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const src=fs.readFileSync(require('node:path').join(__dirname,'../supabase/functions/shop-live-shipping/index.ts'),'utf8');
const uid='11111111-1111-4111-8111-111111111111',qid='22222222-2222-4222-8222-222222222222',rid='33333333-3333-4333-8333-333333333333',orderId='44444444-4444-4444-8444-444444444444';
let handler,placed,providerBody,providerCount=0,operator=true,albumGuest=false,albumLimited=false,open=true;
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s});
let album=null,state='free',bonusBody=null;
let freeReads=0;
const fetchMock=async(url,opt)=>{
 if(url.endsWith('/icmx_shop_buyer_kind'))return json(albumGuest?'guest':null);
 if(url.endsWith('/icmx_my_free')){freeReads++;return json(null)}
 if(url==='https://ynugqxbtszhsupadqdkz.supabase.co/rest/v1/rpc/icmx_my_bonus'){assert.equal(opt.headers.Authorization,'Bearer album-token');return json(album)}
 if(url.endsWith('/icmx_live_bonus_state')){assert.equal(opt.headers.Authorization,'Bearer service');return json(state)}
 if(url.endsWith('/icmx_live_shop_buyer_place_bonus_v25')){bonusBody=JSON.parse(opt.body);return json({id:orderId,method:'card',subtotal:47840,discount:11960,couponPct:20,shippingCost:bonusBody.p_shipping_cost,total:47840+bonusBody.p_shipping_cost,status:'pending'})}
 if(url.endsWith('/auth/v1/user')){if(url.startsWith('https://ynugqxbtszhsupadqdkz.supabase.co'))return opt.headers.Authorization==='Bearer album-token'?json({id:uid,email_confirmed_at:albumGuest?null:'yes',is_anonymous:albumGuest}):json({},401);return opt.headers.Authorization==='Bearer owner'?json({id:uid,email_confirmed_at:'yes'}):json({},401)}
 if(url.endsWith('/icmx_live_shop_status'))return json(open);
 if(url.endsWith('/icmx_live_shop_buyer_access'))return json(open);
 if(url.endsWith('/icmx_live_shop_buyer_quote_guard'))return json(!albumLimited);
 if(url.endsWith('/icmx_live_shop_admin'))return operator?json({}):json({},403);
 if(url==='https://api-pro.skydropx.com/api/v1/oauth/token'){assert.equal(opt.body.get('grant_type'),'client_credentials');assert.equal(opt.body.get('client_secret'),'test-secret');return json({access_token:'sky-token',expires_in:7200})}
 if(url==='https://api-pro.skydropx.com/api/v1/quotations'){providerCount++;providerBody=JSON.parse(opt.body);return json({id:qid,is_completed:true,rates:[{id:rid,success:true,total:'165.88',currency_code:'MXN',provider_display_name:'Estafeta',provider_service_name:'Express',days:2},{id:'55555555-5555-4555-8555-555555555555',success:false,total:'1.00',currency_code:'MXN'},{id:'66666666-6666-4666-8666-666666666666',success:true,total:'1.00',currency_code:'BRL'},{id:'77777777-7777-4777-8777-777777777777',success:true,total:'1.00',currency_code:'MXN',office_delivery_only:true}]},201)}
 if(url.endsWith('/icmx_live_shop_place_shipping')||url.endsWith('/icmx_live_shop_buyer_place')){placed=JSON.parse(opt.body);assert.equal(opt.headers.Authorization,'Bearer service');return json({id:orderId,method:placed.p_method,subtotal:placed.p_subtotal??placed.expected_subtotal,shippingCost:placed.p_shipping_cost,total:(placed.p_subtotal??placed.expected_subtotal)+placed.p_shipping_cost,status:'pending',delivery:placed.p_delivery})}
 if(url.endsWith('/icmx_live_shop_cancel_unpaid_card')){const payload=JSON.parse(opt.body);assert.equal(payload.p_user,uid);assert.equal(payload.p_id,orderId);return json({id:orderId,status:'cancelled',items:[]})}
 if(url.endsWith('/icmx_live_shop_manual_status')){const payload=JSON.parse(opt.body);assert.equal(payload.p_user,uid);assert.equal(payload.p_id,orderId);return json({id:orderId,method:placed.p_method,status:'pending',total:76388,bankInstructions:{bank:'QA bank',clabe:'CLABE-SINTETICA'}})}
 throw Error('unexpected URL');
};
vm.runInNewContext(stripTypeScriptTypes(src),{Deno:{env:{get:k=>({SUPABASE_URL:'https://ncsloozpsjhflujpwqoi.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service',SKYDROPX_LIVE_CLIENT_ID:'test-id',SKYDROPX_LIVE_CLIENT_SECRET:'test-secret'})[k]},serve:f=>handler=f},fetch:fetchMock,Response,Request,AbortSignal,URLSearchParams,crypto,TextEncoder,TextDecoder,Date,JSON,Math,RegExp,Error,Number,Array,Map,btoa,atob,Uint8Array,setTimeout,encodeURIComponent});
const input={items:[{id:'bustfiction',size:'S',qty:2}],expectedSubtotal:59800,delivery:{name:'QA sintético',email:'qa@example.test',phone:'5555555555',postalCode:'64000',state:'Nuevo León',city:'Monterrey',colony:'Centro',street:'Prueba',number:'1',reference:'Portón QA'}};
const send=(x,auth='album-token',source='album')=>handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer '+auth,'x-icmx-identity':source},body:JSON.stringify(x)}));
const card={id:'eeeeeeee-0000-4000-8000-000000000001',pct:20,packId:'p',expiresAt:Date.now()+864e5};
(async()=>{
 const get=async()=>(await (await send({action:'bonus'})).json()).bonus;
 assert.equal(await get(),null);album=card;assert.equal((await get()).pct,20);state='reserved';assert.equal((await get()).reserved,true);state='used';assert.equal(await get(),null);state='free';
 album={...card,pct:90};assert.equal(await get(),null);album={...card,expiresAt:Date.now()-1};assert.equal(await get(),null);
 album=card;const quote=await (await send({...input,action:'quote'})).json();
 const req={...input,action:'place',ticket:quote.ticket,requestId:orderId,rateId:rid,method:'card'};
 for(const bad of ['eeeeeeee-0000-4000-8000-000000000002','x',true])assert.equal((await send({...req,bonusId:bad})).status,409);
 album=null;assert.equal((await send({...req,bonusId:card.id})).status,409);assert.equal(bonusBody,null);assert.equal(placed,undefined);
 album=card;const o=await (await send({...req,bonusId:card.id,pct:99})).json();
 assert.equal(o.total,47840+16588);assert.equal(o.discount,11960);assert.equal(o.couponPct,20);assert.equal(bonusBody.p_pct,20);assert.equal(bonusBody.p_bonus_id,card.id);assert.equal(bonusBody.p_expires_at_ms,card.expiresAt);assert.equal(bonusBody.expected_subtotal,59800);
 await send(req);assert.ok(placed);
 albumGuest=true;const before=freeReads;for(const pct of [20,30,40]){album={...card,pct};assert.equal((await get()).pct,pct)}assert.equal(freeReads,before);album=card;const guestQuote=await (await send({...input,action:'quote'})).json();const guestReq={...req,ticket:guestQuote.ticket};assert.equal((await send({...guestReq,bonusId:card.id})).status,200);assert.equal(bonusBody.p_user,uid);assert.equal((await send({...guestReq,freeId:card.id})).status,409);assert.equal(freeReads,before);
 console.log('PASS: discount card verified against album, server percentage only, forged/expired/used cards rejected before reserving (mocked).');
})().catch(e=>{console.error(e);process.exitCode=1});
