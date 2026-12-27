const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const file=fs.readFileSync(require('node:path').join(__dirname,'../supabase/functions/shop-live-card/index.ts'),'utf8').replace(/const bankCheck=\w+;/,'const bankCheck='+(process.env.BANK_CHECK==='on')+';');
const id='a0000000-0000-4000-8000-000000000001',uid='11111111-1111-4111-8111-111111111111';let lastHeaders,due=[];const challenged=url=>({id:'ORD01CHALLENGE1234',external_reference:id,country_code:'MEX',currency:'MXN',status:'action_required',status_detail:'pending_challenge',total_amount:'299.00',total_paid_amount:'0.00',transactions:{payments:[{status:'action_required',status_detail:'pending_challenge',amount:'299.00',payment_method:{id:'visa',type:'credit_card',transaction_security:{url}}}]}});let chUrl='https://www.mercadopago.com.mx/auth/card/x';let handler,order,mpCalls=0,mode='approved',payload,sandbox=false,guest=false,guestValid=false;
const result=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
const provider=()=>({id:'ORD01TEST123456789',external_reference:id,country_code:'MEX',currency:mode==='wrong_currency'?'BRL':'MXN',status:['approved','extra_refused','wrong_currency'].includes(mode)?'processed':'processing',status_detail:['approved','extra_refused','wrong_currency'].includes(mode)?'accredited':'in_process',total_amount:payload?.total_amount??'299.00',total_paid_amount:payload?.total_amount??'299.00',transactions:{payments:[{status:['approved','extra_refused','wrong_currency'].includes(mode)?'processed':'processing',status_detail:['approved','extra_refused','wrong_currency'].includes(mode)?'accredited':'in_process',amount:payload?.total_amount??'299.00',paid_amount:payload?.total_amount??'299.00',payment_method:{type:'credit_card'}}]}});
const declined=()=>({id:'ORD01DECLINED12345',external_reference:id,country_code:'MEX',currency:'MXN',status:'failed',status_detail:'failed',total_amount:'299.00',total_paid_amount:'0.00',transactions:{payments:[{status:'failed',status_detail:'high_risk',amount:'299.00',payment_method:{id:'visa',type:'credit_card'}}]}});
const mockFetch=async(url,opts)=>{
 if(url.endsWith('/icmx_shop_buyer_kind')){assert.equal(opts.headers.Authorization,'Bearer album-token');return result(guestValid?'guest':null)}
 if(url==='https://api.mercadolibre.com/users/me')return result({site_id:'MLM',tags:sandbox?['test_user']:[]});
 if(url.endsWith('/auth/v1/user')){if(url.startsWith('https://ynugqxbtszhsupadqdkz.supabase.co'))return opts.headers.Authorization==='Bearer album-token'?result({id:uid,email:guest?null:'verified@example.test',email_confirmed_at:guest?null:'yes',is_anonymous:guest}):result({},401);return opts.headers.Authorization==='Bearer owner'?result({id:uid,email_confirmed_at:'yes'}):result({},401)}
 if(url.endsWith('/icmx_live_shop_card_claim')){assert.equal(opts.headers.apikey,'service');return result(due)}
 if(url.endsWith('/icmx_live_shop_card_not_sent')){order.mpState='rejected';order.status='cancelled';return result({...order})}
 if(url.endsWith('/icmx_live_shop_mp')||url.endsWith('/icmx_live_shop_buyer_mp')){
  const b=JSON.parse(opts.body); assert.equal(b.p_user,uid);if(b.p_id!==id)return result({},403);
  let canSubmit=false;if(b.p_action==='start'&&!order.mpState){order.mpState='sending';canSubmit=true}
  if(b.p_action==='result'){order.mpState=b.p_outcome;order.mpOrderId=b.p_remote_id||order.mpOrderId;if(b.p_outcome==='approved')order.status='confirmed';if(b.p_outcome==='rejected')order.status='cancelled'}
  return result({...order,canSubmit});
 }
 if(url==='https://api.mercadopago.com/v1/orders'&&opts.method==='POST'){
  mpCalls++;payload=JSON.parse(opts.body);assert.equal(opts.headers['X-Idempotency-Key'],mode==='extra_refused'&&!payload.items?id+'-min':id);lastHeaders=opts.headers;if(mode==='extra_refused'&&payload.items)return result({errors:[{code:'unsupported_properties'}]},400);assert.equal(opts.headers.Authorization,'Bearer test-secret');
  if(mode==='network')throw new Error('timeout');
  if(mode==='declined')return result({errors:[{code:'failed',details:['PAY: high_risk']}],data:declined()},402);
  if(mode==='declined_other')return result({errors:[{code:'failed'}],data:{...declined(),external_reference:'other'}},402);
  if(mode==='challenge')return result(challenged(chUrl),201);
  if(mode==='bad_request')return result({errors:[{code:'invalid'}]},400);
  return result(provider());
 }
 if(url.startsWith('https://api.mercadopago.com/v1/orders?'))return result({data:mode==='search_empty'?[]:[mode==='declined'?declined():provider()],paging:{}});
 if(mode==='challenge'&&url.startsWith('https://api.mercadopago.com/v1/orders/'))return result(challenged(chUrl));
 if(mode==='declined'&&url.startsWith('https://api.mercadopago.com/v1/orders/'))return result(declined());
 if(url.startsWith('https://api.mercadopago.com/v1/orders/'))return result(provider());
 throw new Error('unexpected');
};
vm.runInNewContext(stripTypeScriptTypes(file),{Deno:{env:{get:k=>({SUPABASE_URL:'https://ncsloozpsjhflujpwqoi.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service',MP_LIVE_ACCESS_TOKEN:'test-secret'})[k]},serve:f=>handler=f},Response,Request,fetch:mockFetch,AbortSignal,URL,URLSearchParams,Date,JSON,Math,RegExp,Error,Number,Array,encodeURIComponent});
const reset=()=>{order={id,subtotal:29900,status:'pending',mpState:null,mpOrderId:null,createdAt:Date.now()};mpCalls=0;payload=null};
const send=(body,token='album-token',source='album')=>handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer '+token,'x-icmx-identity':source},body:JSON.stringify(body)}));
const pay={action:'pay',orderId:id,token:'0123456789abcdef',methodId:'master',type:'credit_card',installments:1,email:'buyer@example.test',amount:1};
(async()=>{
 reset();mode='declined';let d=await (await send(pay)).json();assert.equal(d.mpState,'rejected');assert.equal(d.status,'cancelled');assert.equal(mpCalls,1);
 reset();order.mpState='review';d=await (await send({action:'status',orderId:id})).json();assert.equal(d.mpState,'rejected');assert.equal(d.status,'cancelled');assert.equal(mpCalls,0);
 for(const m of ['declined_other']){reset();mode=m;assert.equal((await (await send(pay)).json()).mpState,'review');assert.equal(order.status,'pending')}
 reset();order.mpState='review';mode='search_empty';assert.equal((await (await send({action:'status',orderId:id})).json()).mpState,'review');
 const full={delivery:{name:'Ana María López',phone:'+52 444 555 6677',street:'Calle Uno',number:'12',interior:'',postalCode:'64000',city:'Monterrey',state:'Nuevo León'},items:[{name:'Hyrule',size:'L',qty:1}]};
 reset();Object.assign(order,full);mode='approved';assert.equal((await (await send({...pay,deviceId:'armor.abc123456'})).json()).mpState,'approved');
 assert.deepEqual(payload.payer,{first_name:'Ana',last_name:'María López',phone:{area_code:'444',number:'5556677'},address:{zip_code:'64000',street_name:'Calle Uno',street_number:'12',state:'Nuevo León',city:'Monterrey'},email:'verified@example.test'});
 assert.deepEqual(payload.items,[{title:'Pedido Insert Coin MX: Hyrule L x1',unit_price:'299.00',quantity:1}]);assert.equal(lastHeaders['X-meli-session-id'],'armor.abc123456');assert.equal(mpCalls,1);
 reset();assert.equal((await (await send({...pay,deviceId:'bad\nvalue!!'})).json()).mpState,'approved');assert.equal(lastHeaders['X-meli-session-id'],undefined);
 reset();Object.assign(order,full);mode='extra_refused';assert.equal((await (await send(pay)).json()).mpState,'approved');assert.equal(mpCalls,2);assert.deepEqual(payload.payer,{email:'verified@example.test'});
 console.log('PASS: buyer details sent; refused optional fields fall back to the basic payment.');
 reset();mode='bad_request';let r3=await (await send(pay)).json();assert.equal(r3.mpState,'rejected');assert.equal(order.status,'cancelled');
 reset();mode='challenge';r3=await (await send(pay)).json();assert.equal(r3.mpState,'review');assert.equal(r3.status,'pending');assert.equal(r3.challengeUrl,chUrl);assert.equal(order.mpOrderId,'ORD01CHALLENGE1234');
 if(process.env.BANK_CHECK==='on'){assert.deepEqual(payload.config.online.transaction_security,{validation:'on_fraud_risk',liability_shift:'required'});assert.equal(payload.capture_mode,'automatic_async')}else{assert.equal(payload.config,undefined);assert.equal(payload.capture_mode,undefined)}
 r3=await (await send({action:'status',orderId:id})).json();assert.equal(r3.challengeUrl,chUrl);assert.equal(mpCalls,1);
 const good=chUrl;for(const bad of ['https://mercadopago.com.evil.test/x','http://www.mercadopago.com.mx/x','javascript:alert(1)',undefined]){chUrl=bad;assert.equal((await (await send({action:'status',orderId:id})).json()).challengeUrl,undefined)}chUrl=good;
 console.log('PASS: 3DS challenge returned only from Mercado Pago; refused request releases the order.');
 mode='approved';order.mpOrderId='ORD01TEST123456789';payload=null;due=[{id,user:uid}];
 const cron=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({action:'reconcile'})}));assert.deepEqual(await cron.json(),{checked:1});assert.equal(order.status,'confirmed');due=[];
 reset();assert.equal((await (await send({...pay,type:'prepaid_card'})).json()).mpOrderId,'ORD01TEST123456789');assert.equal('installments' in payload.transactions.payments[0].payment_method,false);
 console.log('PASS: scheduled check confirms without a buyer session; prepaid card sent without installments.');
 mode='approved';console.log('PASS: declined card releases the order, stuck review recovers, ambiguous answers stay in review.');
 reset();assert.equal((await send(pay,'owner','lab')).status,403);assert.equal((await send(pay,'other')).status,401);assert.equal(mpCalls,0);
 assert.equal((await send({...pay,type:'ticket'})).status,400);assert.equal(mpCalls,0);
 assert.equal((await (await send(pay)).json()).mpState,'approved');assert.equal(payload.total_amount,'299.00');assert.equal(payload.payer.email,'verified@example.test');assert.equal(mpCalls,1);
 assert.equal((await (await send(pay)).json()).mpState,'approved');assert.equal(mpCalls,1);
 reset();order.total=44900;order.shippingCost=15000;assert.equal((await (await send(pay)).json()).mpState,'approved');assert.equal(payload.total_amount,'449.00');
 reset();sandbox=true;assert.equal((await send(pay)).status,503);assert.equal(mpCalls,0);assert.equal(order.mpState,null);sandbox=false;
 reset();mode='wrong_currency';assert.equal((await (await send(pay)).json()).mpState,'review');assert.equal(order.status,'pending');
 reset();mode='network';assert.equal((await (await send(pay)).json()).mpState,'review');assert.equal(mpCalls,1);
 mode='approved';assert.equal((await (await send({action:'status',orderId:id})).json()).mpState,'approved');assert.equal(mpCalls,1);
 reset();mode='processing';assert.equal((await (await send(pay)).json()).mpState,'review');assert.equal(mpCalls,1);
 mode='approved';assert.equal((await (await send(pay)).json()).mpState,'approved');assert.equal(mpCalls,1);
 reset();mode='approved';assert.equal((await send(pay,'owner','album')).status,401);assert.equal((await (await send(pay,'album-token','album')).json()).mpState,'approved');assert.equal(mpCalls,1);
 reset();guest=true;order.delivery={email:'guest-contact@example.test'};assert.equal((await send(pay)).status,401);assert.equal(mpCalls,0);guestValid=true;const st=await (await send({action:'status',orderId:id})).json();assert.equal(st.payerEmail,'guest-contact@example.test');assert.equal((await send({...pay,orderId:'a0000000-0000-4000-8000-000000000002'})).status,403);assert.equal(mpCalls,0);assert.equal((await (await send({...pay,email:'forged@example.test'})).json()).mpState,'approved');assert.equal(payload.payer.email,'guest-contact@example.test');assert.equal(mpCalls,1);reset();assert.equal((await send(pay)).status,400);assert.equal(mpCalls,0);guest=false;
 console.log('PASS: guest payment uses server-owned order contact and rejects wrong owner/order or missing contact.');
 console.log('PASS: Edge auth, card-only, server amount, one attempt, timeout reconciliation, pending reconciliation (mocked provider).');
})().catch(e=>{console.error(e);process.exit(1)});
