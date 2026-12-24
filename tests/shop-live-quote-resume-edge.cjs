// Cotización lenta de Skydropx: tarifas parciales, espera reanudable y ticket. Todo simulado.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const src=fs.readFileSync(require('node:path').join(__dirname,'../supabase/functions/shop-live-shipping/index.ts'),'utf8');
const uid='11111111-1111-4111-8111-111111111111',other='99999999-9999-4999-8999-999999999999',qid='22222222-2222-4222-8222-222222222222',rid='33333333-3333-4333-8333-333333333333',orderId='44444444-4444-4444-8444-444444444444';
let handler,created=0,guards=0,polls=0,ratesAt=Infinity,doneAt=Infinity,placed=0,logs=[];
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s});
const rate={id:rid,success:true,total:'113.46',currency_code:'MXN',provider_display_name:'FedEx',provider_service_name:'Express',days:3};
const state=()=>({id:qid,is_completed:polls>=doneAt,rates:polls>=ratesAt?[rate]:[{id:rid,success:false}]});
const fetchMock=async(url,opt)=>{
 if(url.endsWith('/auth/v1/user'))return json({id:opt.headers.Authorization==='Bearer other'?other:uid,email_confirmed_at:'y'});
 if(url.endsWith('_status')||url.endsWith('buyer_access'))return json(true);
 if(url.endsWith('quote_guard')){guards++;return json(true)}
 if(url.endsWith('/oauth/token'))return json({access_token:'t',expires_in:7200});
 if(url.endsWith('/quotations')){created++;return json(state(),201)}
 if(url.endsWith('/quotations/'+qid)){polls++;return json(state())}
 if(url.endsWith('buyer_place')){placed++;return json({id:orderId,status:'pending'})}
 throw Error('unexpected '+url);
};
vm.runInNewContext(stripTypeScriptTypes(src),{console:{log:x=>logs.push(x)},Deno:{env:{get:k=>({SUPABASE_URL:'https://ncsloozpsjhflujpwqoi.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service',SKYDROPX_LIVE_CLIENT_ID:'i',SKYDROPX_LIVE_CLIENT_SECRET:'s'})[k]},serve:f=>handler=f},fetch:fetchMock,Response,Request,AbortSignal,URLSearchParams,crypto,TextEncoder,TextDecoder,Date,JSON,Math,RegExp,Error,Number,Array,Map,btoa,atob,Uint8Array,setTimeout:f=>setTimeout(f,0),encodeURIComponent});
const input={items:[{id:'samus',size:'M',qty:1}],expectedSubtotal:29900,delivery:{name:'QA sintético',email:'qa@example.test',phone:'5555555555',postalCode:'64000',state:'Nuevo León',city:'Monterrey',colony:'Centro',street:'Prueba',number:'1',reference:'QA'}};
const send=(x,auth='album')=>handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer '+auth,'x-icmx-identity':'album'},body:JSON.stringify(x)}));
const reset=(r,d)=>{created=guards=polls=0;ratesAt=r;doneAt=d;logs=[]};
(async()=>{
 reset(2,Infinity);let r=await send({...input,action:'quote'}),q=await r.json();assert.equal(r.status,200);assert.equal(q.rates.length,1);assert.ok(q.ticket);assert.ok(polls<=6);
 reset(15,15);r=await send({...input,action:'quote'});const w=await r.json();assert.equal(r.status,202);assert.equal(w.pending,true);assert.equal(w.rates,undefined);assert.match(logs[0],/quote_slow/);assert.doesNotMatch(logs[0],/64000|Prueba|example/);
 assert.equal((await send({...input,action:'quote',resume:w.resume},'other')).status,409);
 assert.equal((await send({...input,action:'quote',resume:w.resume,delivery:{...input.delivery,postalCode:'01000'}})).status,409);
 assert.equal((await send({...input,action:'quote',resume:w.resume.slice(0,-4)+'aaaa'})).status,400);
 assert.notEqual((await send({...input,action:'place',ticket:w.resume,rateId:rid,requestId:orderId,method:'card'})).status,200);assert.equal(placed,0);
 r=await send({...input,action:'quote',resume:w.resume});q=await r.json();assert.equal(r.status,200);assert.equal(q.rates[0].cost,11346);assert.equal(created,1);assert.equal(guards,1);
 assert.equal((await send({...input,action:'quote',resume:q.ticket})).status,409);
 assert.equal((await send({...input,action:'place',ticket:q.ticket,rateId:rid,requestId:orderId,method:'card'})).status,200);assert.equal(placed,1);
 reset(Infinity,1);assert.equal((await send({...input,action:'quote'})).status,422);
 console.log('PASS: tarifas parciales, reanudar sin cotizar de nuevo ni gastar intento, ficha ajena, alterada o usada para comprar rechazada.');
})().catch(e=>{console.error(e);process.exit(1)});
