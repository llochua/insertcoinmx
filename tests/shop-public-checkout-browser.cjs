'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {chromium}=require('playwright');
const path=require('node:path');
const shop=readFileSync(path.join(__dirname,'../tienda/index.html'),'utf8');
const root=readFileSync(path.join(__dirname,'../index.html'),'utf8');
const tracker=readFileSync(path.join(__dirname,'../content/shop-analytics.js'),'utf8');
const origin='https://insertcoinmx.com',key='icmx.shop.guest.auth.v1',albumKey='icmx-auth-qa-nov2026';
assert.match(root,/id="titleShopLink"/);
assert.match(root,/id!=='home'&&!ON_PREVIEW&&needsEntryAccess\(\)/);
const product={id:'nerv',name:'Nerv',price:29900,offerPrice:null,active:true,stock:{S:4,M:4,L:4,XL:4}};
const uid='11111111-1111-4111-8111-111111111111',orderId='22222222-2222-4222-8222-222222222222';
const o={id:orderId,status:'pending',method:'transfer',items:[{id:'nerv',name:'Nerv',size:'M',qty:1,unitPrice:29900}],subtotal:29900,discount:0,shippingCost:5125,total:35025,expiresAt:new Date(Date.now()+86400000).toISOString(),createdAt:new Date().toISOString(),bankInstructions:{bank:'Banco QA',beneficiary:'Prueba',clabe:'000000000000000000',account:'0000000000'}};
const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'apikey,authorization,content-type,x-icmx-identity'};
const sdk=`export function createClient(url,key,{auth}){return {auth:{signInAnonymously:async()=>{window.labGuestCreates=(window.labGuestCreates||0)+1;const user={id:'${uid}',is_anonymous:true};const session={user,access_token:'mock-guest-only',refresh_token:'mock-refresh',expires_at:Math.floor(Date.now()/1000)+3600};localStorage.setItem(auth.storageKey,JSON.stringify(session));return {data:{user,session},error:null}},refreshSession:async()=>{const session=JSON.parse(localStorage.getItem(auth.storageKey));session.expires_at=Math.floor(Date.now()/1000)+3600;localStorage.setItem(auth.storageKey,JSON.stringify(session));return {data:{session},error:null}}}}}`;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const actions=[],errors=[];let placed=false,confirmed=false;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin){
    if(u.pathname==='/tienda/'||u.pathname==='/tienda/index.html')return route.fulfill({status:200,contentType:'text/html',body:shop});
    if(u.pathname==='/content/shop-analytics.js')return route.fulfill({status:200,contentType:'text/javascript',body:tracker});
    return route.fulfill({status:404,body:''});
   }
   if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return route.fulfill({status:200,contentType:'application/javascript',headers,body:sdk});
   if(u.hostname==='ncsloozpsjhflujpwqoi.supabase.co'){
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers,body:''});
    const respond=data=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(data)});
    if(u.pathname.endsWith('icmx_live_shop_catalog'))return respond([product]);
    if(u.pathname.endsWith('shop-live-shipping')){
      const b=req.postDataJSON();actions.push(b.action);
      assert.equal(req.headers()['authorization'],'Bearer mock-guest-only');
      assert.equal(req.headers()['x-icmx-identity'],'album');
      switch(b.action){
       case 'access':return respond({allowed:true});
       case 'hold':return respond({items:b.items,remaining:900000});
       case 'bonus':throw Error('unidentified buyer must not query album bonus');
       case 'quote':return respond({rates:[{rateId:'mock-rate',carrier:'QA',service:'Estándar',cost:5125,days:3}],ticket:'mock-ticket'});
       case 'place':assert.equal(b.method,'transfer');assert.equal(b.bonusId,undefined);assert.equal(b.freeId,undefined);assert.equal(b.delivery.email,'qa@example.test');placed=true;return respond(o);
       case 'manual_status':confirmed=true;return respond({...o,status:'confirmed'});
       case 'orders':return respond(placed?[{...o,status:confirmed?'confirmed':'pending'}]:[]);
      }
    }
   }
   return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/tienda/');
  await page.locator('[data-product="nerv"]').first().waitFor();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null,'catalog must not create a session');
  await page.locator('[data-product="nerv"]').first().click();
  await page.locator('[data-size="M"]').click();
  await page.locator('#addCartMobile').click();
  await page.locator('#cartOpen').click();
  await page.locator('#continueCheckout').click();await page.locator('#buyAsGuest').click();
  await page.locator('#deliveryForm').waitFor();
  assert.equal(await page.evaluate(()=>window.labGuestCreates),1);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),albumKey),null,'album session untouched');
  const fields={name:'Mock Comprador',email:'qa@example.test',phone:'4441234567',postalCode:'64000',state:'Nuevo León',city:'Monterrey',colony:'Centro',street:'Mock Street',number:'123',reference:'Prueba'};
  for(const [k,v] of Object.entries(fields))await page.locator('[name="'+k+'"]').fill(v);
  await page.locator('#quoteShipping').click();
  await page.locator('[name="shipRate"]').check();
  await page.locator('#confirmShipping').click();
  await page.locator('[name="pay"][value="transfer"]').check();
  await page.locator('#placeTestOrder').click();
  await page.locator('#manualCheck').waitFor();
  await page.locator('#manualCheck').click();
  await page.getByText('Tu pago fue validado.',{exact:false}).waitFor();
  assert.equal(placed,true);
  await page.reload();await page.locator('#myOrdersNav').click();
  await page.locator('.history-row').waitFor();
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).user.id,key),uid);
  assert.equal(await page.evaluate(()=>window.labGuestCreates||0),0,'reload must not create another uid');
  assert.ok(actions.includes('orders'));
  assert.ok(!actions.includes('bonus'));
  assert.deepEqual(errors,[]);
  console.log('PASS: catálogo público, checkout sin cuenta, cotización $51.25, transferencia simulada, confirmación, historial tras recarga, ningún BONUS, sesión de álbum intacta, cero solicitudes reales.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
