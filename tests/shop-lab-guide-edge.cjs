const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const src=fs.readFileSync(require('node:path').join(__dirname,'../supabase/functions/shop-lab-guide/index.ts'),'utf8');
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555'];const [uid,orderId,qid,rid,sid]=ids;
let handler,guide=null,operator=true,eligible=true,amount='113.69',creates=0,fail=false,reject=false;
const order={id:orderId,status:'confirmed',shippingCost:11369,shipping:{rateId:rid,quoteId:qid},delivery:{name:'QA Cliente',email:'qa@example.test',phone:'5555555555',street:'Prueba',number:'1',interior:'2',reference:'Prueba'}};
const j=(x,s=200)=>new Response(JSON.stringify(x),{status:s});
const fetchMock=async(url,opt)=>{
 if(url.endsWith('/auth/v1/user'))return opt.headers.Authorization==='Bearer owner'?j({id:uid,email_confirmed_at:'yes'}):j({},401);
 if(url.endsWith('/icmx_lab_shop_admin'))return operator?j({}):j({},403);
 if(url.endsWith('/icmx_lab_shop_guide')){const b=JSON.parse(opt.body);assert.equal(b.p_user,uid);assert.equal(b.p_id,orderId);assert.equal(opt.headers.Authorization,'Bearer service');if(!eligible)return j({},403);if(b.p_action==='begin'){if(guide)return j({order,guide,canCreate:false});guide={state:'sending'};return j({order,guide,canCreate:true})}if(b.p_action==='finish')guide={...guide,...b.p_data};return j({order,guide})}
 if(url.endsWith('/oauth/token'))return j({access_token:'sky-token'});
 if(url.endsWith('/quotations/'+qid))return j({id:qid,rates:[{success:true,currency_code:'MXN',total:amount,id:rid}]});
 if(url.includes('/packagings?'))return j({data:[{code:'5H4',name:'Saco (bolsa) de película de plástico'}]});
 if(url.endsWith('/shipments/')){creates++;const s=JSON.parse(opt.body).shipment;assert.equal(s.rate_id,rid);assert.equal(s.unique_shipment,true);assert.equal(s.address_to.street1,'Prueba 1 Int. 2');assert.equal(s.packages[0].package_type,'5H4');assert.equal(s.packages[0].package_number,'1');if(fail)throw Error('timeout');if(reject)return j({errors:[{source:{pointer:'/data/attributes/address_to/reference'},detail:'cannot be blank',value:'PRIVATE CUSTOMER DATA'},{field:'address_to.email',message:'invalid email qa@example.test'},{field:'secret-token-value',message:'unexpected'}]},422);return j({data:{id:sid,attributes:{workflow_status:'creating'}}},202)}
 if(url.endsWith('/shipments/'+sid))return j({data:{id:sid,attributes:{workflow_status:'created'},relationships:{packages:{data:[{id:'package-1'}]}}},included:[{id:'unrelated',attributes:{label_url:'https://invalid.example/other.pdf',tracking_number:'other'}},{id:'package-1',attributes:{label_url:'https://sandbox.example/test.pdf',tracking_number:'QA123'}}]});
 throw Error('Unexpected URL '+url);
};
vm.runInNewContext(stripTypeScriptTypes(src),{Deno:{env:{get:k=>({SUPABASE_URL:'https://ncsloozpsjhflujpwqoi.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service',SKYDROPX_CLIENT_ID:'test',SKYDROPX_CLIENT_SECRET:'secret'})[k]},serve:f=>handler=f},fetch:fetchMock,Response,Request,URL,URLSearchParams,AbortSignal,console,setTimeout});
const origin={name:'QA Remitente',email:'qa@example.test',phone:'4441234567',street:'Prueba 1',reference:'Prueba'};
const send=(action='create',auth='owner',extra={})=>handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer '+auth},body:JSON.stringify({action,orderId,origin,...extra})}));
(async()=>{
 assert.equal((await send('create','other')).status,401);operator=false;assert.equal((await send()).status,403);operator=true;eligible=false;assert.equal((await send()).status,400);eligible=true;
 amount='999.00';assert.equal((await send()).status,400);assert.equal(creates,0);amount='113.69';
 const first=await (await send()).json();assert.equal(first.guide.state,'processing');assert.equal(creates,1);
 assert.equal((await send()).status,409);assert.equal(creates,1);
 const verified=await (await send('status')).json();assert.equal(verified.guide.state,'ready');assert.equal(verified.guide.tracking,'QA123');assert.equal(verified.guide.label_url,'https://sandbox.example/test.pdf');
 guide=null;fail=true;assert.equal((await send()).status,502);assert.equal(guide.state,'review');assert.equal((await send()).status,409);assert.equal(creates,2);
 guide=null;fail=false;reject=true;
 const previous=creates;const rejected=await (await send()).json();assert.equal(creates,previous+1);assert.equal(rejected.guide.state,'review');assert.equal(rejected.guide.provider_status,'http_422');
 assert.equal(rejected.guide.rejection_details.errors[0].field,'address_to.reference');assert.equal(rejected.guide.rejection_details.errors[0].reason,'required');
 assert.ok(!JSON.stringify(rejected.guide).includes('PRIVATE CUSTOMER DATA'));assert.ok(!JSON.stringify(rejected.guide).includes('qa@example.test'));assert.ok(!JSON.stringify(rejected.guide).includes('secret-token-value'));
 assert.equal((await send()).status,409);assert.equal(creates,previous+1);
 console.log('PASS: rejection on a new synthetic order logs field/category/status, no raw personal values; one attempt.');
 console.log('PASS: guide requires authorized admin and approved order, exact saved rate and packaging, one creation, tracking/label scoped, timeout blocks duplicate.');
})().catch(e=>{console.error(e);process.exit(1)});
