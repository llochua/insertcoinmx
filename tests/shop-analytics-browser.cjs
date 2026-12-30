'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {chromium}=require('playwright');
const path=require('node:path');
const shop=readFileSync(path.join(__dirname,'../tienda/index.html'),'utf8');
const tracker=readFileSync(path.join(__dirname,'../content/shop-analytics.js'),'utf8');
const origin='https://insertcoinmx.com';
const parent=`<!doctype html><style>#tienda:not(.on){display:none}iframe{width:100%;height:850px;border:0}</style><script>
window.events=[];window.gtag=(...args)=>events.push(args);
localStorage.setItem('icmx-auth-qa-nov2026',JSON.stringify({access_token:'mock-guest-not-a-secret',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'qa-guest',is_anonymous:true}}))
</script><button id="open" onclick="document.getElementById('tienda').classList.add('on')">Tienda</button><section id="tienda"><iframe id="tiendaFrame" src="/tienda/index.html"></iframe></section>`;
const product={id:'nerv',name:'Nerv',price:29900,offerPrice:null,stock:{S:4,M:4,L:4,XL:4},mockup:null};
const o={id:'12345678-abcd-4abc-8abc-123456789abc',status:'pending',method:'transfer',items:[{id:'nerv',name:'Nerv',size:'M',qty:1,unitPrice:29900}],subtotal:23920,discount:5980,couponPct:20,shippingCost:9900,total:33820,expiresAt:new Date(Date.now()+86400000).toISOString(),createdAt:new Date().toISOString(),bankInstructions:{bank:'Banco QA',beneficiary:'Prueba',clabe:'000000000000000000',account:'0000000000'}};
const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'apikey,authorization,content-type,x-icmx-identity'};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:600,height:950},serviceWorkers:'block'});
  const actions=[],unexpected=[],errors=[];
  let attempts=0;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin){
    if(u.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:parent});
    if(u.pathname==='/tienda/index.html')return route.fulfill({status:200,contentType:'text/html',body:shop});
    if(u.pathname==='/content/shop-analytics.js')return route.fulfill({status:200,contentType:'text/javascript',body:tracker});
    return route.fulfill({status:404,body:''});
   }
   // NO request passes through to real Supabase, Mercado Pago or GA4.
   if(u.hostname==='ncsloozpsjhflujpwqoi.supabase.co'){
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers,body:''});
    const respond=data=>route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(data)});
    if(u.pathname.endsWith('icmx_live_shop_catalog'))return respond([product]);
    if(u.pathname.endsWith('shop-live-shipping')){
      const b=req.postDataJSON();actions.push(b.action);
      switch(b.action){
       case 'access':return respond({allowed:true});
       case 'hold':return respond({items:b.items,remaining:900000});
       case 'bonus':return respond({bonus:{id:'mock-bonus',pct:20,expiresAt:Date.now()+86400000,reserved:false},free:null});
       case 'quote':{
        attempts++;return respond(attempts===1?{rates:[]}:{rates:[{rateId:'mock-rate',carrier:'QA',service:'Estándar',cost:9900,days:3}],ticket:'mock-ticket'});
       }
       case 'place':{assert.equal(b.method,'transfer');return respond(o)}
       case 'manual_status':return respond({...o,status:'confirmed'});
       case 'orders':return respond([{...o,status:'confirmed'}]);
      }
    }
   }
   unexpected.push(u.hostname+u.pathname);
   return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/');const f=page.frameLocator('#tiendaFrame');
  await page.waitForFunction(()=>document.querySelector('iframe')?.contentWindow?.document.querySelector('[data-product="nerv"]'));
  assert.equal(await page.evaluate(()=>events.length),0,'preloaded shop should not send events');
  await page.locator('#open').click();
  await f.locator('[data-product="nerv"]').first().click();
  await f.locator('[data-size="M"]').click();
  await f.locator('#addCartMobile').click();
  await f.locator('#cartOpen').click();
  await f.locator('#continueCheckout').click();
  const fields={name:'Mock Comprador',email:'private@example.test',phone:'4441234567',postalCode:'78000',state:'San Luis Potosí',city:'San Luis Potosí',colony:'Centro',street:'Mock Street',number:'123',reference:'Private Reference'};
  for(const [k,v] of Object.entries(fields))await f.locator('[name="'+k+'"]').fill(v);
  await f.locator('#quoteShipping').click();
  await f.locator('#deliveryStatus').filter({hasText:'No se encontraron tarifas.'}).waitFor();
  await f.locator('#quoteShipping').click();
  await f.locator('[name="shipRate"]').check();
  await f.locator('#confirmShipping').click();
  await f.locator('[name="pay"][value="transfer"]').check();
  await f.locator('#placeTestOrder').click();
  await f.locator('#manualCheck').waitFor();
  let ev=await page.evaluate(()=>events);
  assert.equal(ev.filter(x=>x[1]==='purchase').length,0,'pending payment is not a purchase');
  assert.equal(ev.filter(x=>x[1]==='bonus_applied').length,1);
  await f.locator('#manualCheck').click();
  await f.getByText('Tu pago fue validado.',{exact:false}).waitFor();
  ev=await page.evaluate(()=>events);
  const names=ev.filter(x=>x[0]==='event').map(x=>x[1]);
  for(const name of ['tienda_entrada','view_item','add_to_cart','view_cart','begin_checkout','shipping_quote_request','shipping_quote_failed','shipping_quote_success','add_shipping_info','bonus_seen_checkout','add_payment_info','order_reserved','bonus_applied','purchase'])assert.ok(names.includes(name),name);
  assert.equal(names.filter(x=>x==='purchase').length,1);
  const purchase=ev.find(x=>x[1]==='purchase')[2];assert.equal(purchase.value,239.2);assert.equal(purchase.shipping,99);assert.equal(purchase.coupon,'BONUS20');assert.equal(purchase.buyer_kind,'invitado');
  const encoded=JSON.stringify(ev);for(const bad of ['private@example.test','4441234567','Mock Street','Private Reference','mock-guest-not-a-secret','mock-ticket','mock-bonus'])assert.ok(!encoded.includes(bad),bad);
  // The same confirmed order, queried via My Orders, must not count again.
  await f.locator('[data-close="cartDialog"]').last().click();
  await f.locator('#myOrdersNav').click();await f.locator('.history-row').waitFor();
  assert.equal(await page.evaluate(()=>events.filter(x=>x[1]==='purchase').length),1);
  assert.deepEqual(errors,[]);
  // A blocked, external static CSS/font request is harmless; no actual remote is allowed.
  assert.ok(!unexpected.some(x=>x.includes('googletagmanager')||x.includes('google-analytics')||x.includes('mercadopago')),unexpected.join(', '));
  console.log('✓ Chromium: hidden preload, detailed funnel, failed and successful quote, pending SPEI, confirmed payment, idempotence and no PII');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
