const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const src=fs.readFileSync(require('node:path').join(__dirname,'../supabase/functions/shop-live-shipping/index.ts'),'utf8');
const uid='11111111-1111-4111-8111-111111111111',qid='22222222-2222-4222-8222-222222222222',rid='33333333-3333-4333-8333-333333333333',orderId='44444444-4444-4444-8444-444444444444';
let handler,placed,providerBody,providerCount=0,operator=true,albumGuest=false,albumLimited=false,open=true;
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s});
const fetchMock=async(url,opt)=>{
 if(url.endsWith('/auth/v1/user')){if(url.startsWith('https://ynugqxbtszhsupadqdkz.supabase.co'))return opt.headers.Authorization==='Bearer album-token'?json({id:uid,email_confirmed_at:'yes',is_anonymous:albumGuest}):json({},401);return opt.headers.Authorization==='Bearer owner'?json({id:uid,email_confirmed_at:'yes'}):json({},401)}
 if(url.endsWith('/icmx_live_shop_status'))return json(open);
 if(url.endsWith('/icmx_live_shop_buyer_access'))return json(open);
 if(url.endsWith('/icmx_live_shop_buyer_quote_guard'))return json(!albumLimited);
 if(url.endsWith('/icmx_live_shop_admin'))return operator?json({}):json({},403);
 if(url==='https://api-pro.skydropx.com/api/v1/oauth/token'){assert.equal(opt.body.get('grant_type'),'client_credentials');assert.equal(opt.body.get('client_secret'),'test-secret');return json({access_token:'sky-token',expires_in:7200})}
 if(url==='https://api-pro.skydropx.com/api/v1/quotations'){providerCount++;providerBody=JSON.parse(opt.body);return json({id:qid,is_completed:true,rates:[{id:rid,success:true,total:'165.88',currency_code:'MXN',provider_display_name:'Estafeta',provider_service_name:'Express',days:2},{id:'55555555-5555-4555-8555-555555555555',success:false,total:'1.00',currency_code:'MXN'},{id:'66666666-6666-4666-8666-666666666666',success:true,total:'1.00',currency_code:'BRL'},{id:'77777777-7777-4777-8777-777777777777',success:true,total:'1.00',currency_code:'MXN',office_delivery_only:true}]},201)}
 if(url.endsWith('/icmx_live_shop_place_shipping')||url.endsWith('/icmx_live_shop_buyer_place')){placed=JSON.parse(opt.body);assert.equal(opt.headers.Authorization,'Bearer service');return json({id:orderId,method:placed.p_method,subtotal:placed.p_subtotal??placed.expected_subtotal,shippingCost:placed.p_shipping_cost,total:(placed.p_subtotal??placed.expected_subtotal)+placed.p_shipping_cost,status:'pending',delivery:placed.p_delivery})}
 if(url.endsWith('/icmx_live_shop_cancel_unpaid_card')){const payload=JSON.parse(opt.body);assert.equal(payload.p_user,uid);assert.equal(payload.p_id,orderId);return json({id:orderId,status:'cancelled',items:[]})}
 if(url.endsWith('/icmx_live_shop_manual_status')){const payload=JSON.parse(opt.body);assert.equal(payload.p_user,uid);assert.equal(payload.p_id,orderId);return json({id:orderId,method:placed.p_method,status:'pending',total:76388,bankInstructions:{bank:'QA bank',clabe:'123456789012345678'}})}
 throw Error('unexpected URL');
};
vm.runInNewContext(stripTypeScriptTypes(src),{Deno:{env:{get:k=>({SUPABASE_URL:'https://ncsloozpsjhflujpwqoi.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service',SKYDROPX_LIVE_CLIENT_ID:'test-id',SKYDROPX_LIVE_CLIENT_SECRET:'test-secret'})[k]},serve:f=>handler=f},fetch:fetchMock,Response,Request,AbortSignal,URLSearchParams,crypto,TextEncoder,TextDecoder,Date,JSON,Math,RegExp,Error,Number,Array,Map,btoa,atob,Uint8Array,setTimeout,encodeURIComponent});
const input={items:[{id:'bustfiction',size:'S',qty:2}],expectedSubtotal:59800,delivery:{name:'QA sintético',email:'qa@example.test',phone:'5555555555',postalCode:'64000',state:'Nuevo León',city:'Monterrey',colony:'Centro',street:'Prueba',number:'1',reference:'Portón QA'}};
const send=(x,auth='album-token',source='album')=>handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer '+auth,'x-icmx-identity':source},body:JSON.stringify(x)}));
(async()=>{
 assert.equal((await send({...input,action:'quote'},'other')).status,401);assert.equal((await send({...input,action:'quote'},'owner','lab')).status,403);open=false;assert.equal((await send({...input,action:'quote'})).status,403);open=true;
 for(const phone of ['----------','123456789','12345678901','abc5555555555'])assert.equal((await send({...input,delivery:{...input.delivery,phone},action:'quote'})).status,400);
 const quote=await (await send({...input,action:'quote'})).json();assert.equal(quote.rates.length,1);assert.equal(quote.rates[0].cost,16588);assert.ok(quote.ticket);
 assert.equal(providerBody.quotation.address_from.postal_code,'78000');assert.equal(providerBody.quotation.parcels[0].weight,1);assert.equal(providerBody.quotation.parcels[0].length,28);assert.equal(providerBody.quotation.parcels[0].width,21.5);assert.equal(providerBody.quotation.parcels[0].height,2);assert.equal(providerBody.quotation.parcels[0].declared_amount,598);
 const req={...input,action:'place',ticket:quote.ticket,requestId:orderId,rateId:rid,method:'card',shippingCost:1};
 assert.equal((await send({...req,expectedSubtotal:1})).status,400);
 assert.equal((await send({...req,delivery:{...req.delivery,postalCode:'01000'}})).status,409);
 assert.equal((await send({...req,ticket:quote.ticket.slice(0,-4)+'aaaa'})).status,400);assert.equal((await send({...req,rateId:qid})).status,400);assert.equal(placed,undefined);
 const o=await (await send(req)).json();assert.equal(o.total,76388);assert.equal(o.delivery,undefined);assert.equal(placed.p_shipping_cost,16588);assert.equal(placed.p_delivery.postalCode,'64000');assert.equal(providerCount,1);
 albumGuest=true;assert.equal((await send({...input,action:'quote'},'album-token','album')).status,401);albumGuest=false;albumLimited=true;assert.equal((await send({...input,action:'quote'},'album-token','album')).status,429);albumLimited=false;
 operator=false;const aq=await (await send({...input,action:'quote'},'album-token','album')).json();assert.equal(aq.rates.length,1);assert.equal((await send({...req,method:'invalid'},'album-token','album')).status,400);
 const ao=await (await send({...req,ticket:aq.ticket},'album-token','album')).json();assert.equal(ao.total,76388);assert.equal(placed.expected_subtotal,59800);assert.equal(placed.request_id,orderId);for(const method of ['transfer','deposit']){const response=await send({...req,ticket:aq.ticket,method});assert.equal(response.status,200);const manual=await response.json();assert.equal(manual.method,method);assert.equal(manual.total,76388);assert.equal(manual.bankInstructions.bank,'QA bank');assert.equal(manual.delivery,undefined);assert.equal(placed.p_method,method);assert.equal((await send({action:'manual_status',orderId})).status,200)}
 assert.equal((await (await send({action:'cancel_card',orderId})).json()).status,'cancelled');open=false;assert.equal((await send({action:'quote_check'},'album-token','album')).status,403);assert.equal((await send({action:'quote_check'},'owner','lab')).status,403);operator=true;const preview=await (await send({action:'quote_check'},'owner','lab')).json();assert.equal(preview.rates[0].cost,16588);assert.equal(preview.ticket,undefined);assert.equal(preview.parcel.height,1);assert.equal(providerBody.quotation.parcels[0].height,1);assert.equal(providerBody.quotation.parcels[0].declared_amount,299);
 console.log('PASS: admin production quote preview while closed, no ticket.');
 console.log('PASS: album registered account verified, guest denied, rate limiting and identity-bound quotes.');
 console.log('PASS: authenticated sandbox quotes, filtering unavailable and foreign-currency rates, signed cart/ZIP, server-only shipping cost and private delivery.');
})().catch(e=>{console.error(e);process.exit(1)});
