const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const album=process.env.ALBUM==='1';
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox']});try{
 const ctx=await browser.newContext({viewport:{width:390,height:640},isMobile:true,hasTouch:true});
 if(album){
  await ctx.route('https://insertcoinmx.com/**',async r=>{const u=new URL(r.request().url());const f=path.join(process.cwd(),u.pathname);if(!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404});return r.fulfill({path:f})});
  await ctx.addInitScript(()=>{if(location.origin==='https://insertcoinmx.com')localStorage.setItem('icmx-auth-qa-nov2026',JSON.stringify({access_token:'album-token',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'11111111-1111-4111-8111-111111111111',email_confirmed_at:'yes',is_anonymous:false}}))});
 }
 const product={id:'bustfiction',name:'Bust Fiction',price:29900,offerPrice:19900,active:true,mockup:'mockups/bustfiction.webp',stock:{S:1,M:1,L:0,XL:0},onHand:{S:1,M:1,L:0,XL:0},reserved:{S:0,M:0,L:0,XL:0}};let order,quoted=0,pay=0;
 await ctx.route('**/shop-config.js',r=>r.fulfill({contentType:'text/javascript',body:"globalThis.ShopConfig={mode:'remote',shippingEnabled:true,albumEnabled:true,url:'https://shoplabmock.supabase.co',publishableKey:'sb_publishable_mock',mpPublicKey:'APP_USR-mock'};"}));
 await ctx.route('https://sdk.mercadopago.com/js/v2',r=>r.fulfill({contentType:'text/javascript',body:`window.MercadoPago=class{bricks(){return{create:async(type,id,settings)=>{window.brickSettings=settings;document.getElementById(id).innerHTML='<button id="mockPay">Pagar prueba</button>';document.getElementById('mockPay').onclick=()=>settings.callbacks.onSubmit({token:'demo-token',payment_method_id:'master',installments:1,payer:{email:'buyer@example.test'}},{paymentTypeId:'credit_card',bin:'547492',lastFourDigits:'0366'}).catch(()=>{});settings.callbacks.onReady();return{unmount(){document.getElementById(id)?.replaceChildren()}}}}}}`}));
 await ctx.route('https://shoplabmock.supabase.co/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,cors={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,GET,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  let data=null,status=200;
  if(path.endsWith('/token'))data={access_token:'owner-token',refresh_token:'refresh-token',expires_in:3600};
  else if(path.endsWith('_claim_admin'))data=true;
  else if(path.endsWith('_admin'))data={products:[product],orders:order?[order]:[]};
  else if(path.endsWith('_catalog'))data=[product];
  else if(path.endsWith('/shop-lab-shipping')){const b=req.postDataJSON();assert.equal(req.headers().authorization,album?'Bearer album-token':'Bearer owner-token');if(album)assert.equal(req.headers()['x-icmx-identity'],'album');assert.equal(b.expectedSubtotal,19900);assert.equal(b.delivery.postalCode,'64000');assert.equal(b.delivery.name,'QA sintético');if(b.action==='quote'){quoted++;data={ticket:'SIGNED_QUOTE',rates:[{rateId:'stf',carrier:'Estafeta',service:'Express',cost:16588,days:'2'},{rateId:'dhl',carrier:'DHL',service:'Express',cost:24036,days:'1'}]}}else{assert.equal(b.rateId,'stf');assert.equal(b.ticket,'SIGNED_QUOTE');assert.equal(b.method,'card');assert.equal(b.shippingCost,undefined);order={id:b.requestId,method:'card',status:'pending',subtotal:19900,shippingCost:16588,total:36488,mpState:null,expiresAt:Date.now()+900000,createdAt:Date.now(),items:[{name:'Bust Fiction',size:'S',qty:1,unitPrice:19900}],shipping:{carrier:'Estafeta',service:'Express'},delivery:b.delivery};data=order}}
  else if(path.endsWith('/shop-lab-card')){const b=req.postDataJSON();assert.equal(b.orderId,order.id);if(b.action==='pay'){pay++;assert.equal(b.amount,undefined);order={...order,status:'confirmed',mpState:'approved',mpOrderId:'ORDTEST123'}}data=order}
  else if(path.endsWith('/shop-lab-guide')){const b=req.postDataJSON();assert.equal(req.headers().authorization,'Bearer owner-token');assert.equal(b.orderId,order.id);if(b.action==='create'){assert.equal(b.origin.name,'QA Remitente');assert.equal(order.guide,undefined);order.guide={state:'processing',shipment_id:'guide-test'}}else{assert.equal(b.action,'status');order.guide={state:'ready',shipment_id:'guide-test',tracking:'QA123',label_url:'https://example.test/guide.pdf'}}data={guide:order.guide}}
  else{status=404;data={}}
  return route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
 });
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(album?'https://insertcoinmx.com/qa/tienda/index.html':'http://127.0.0.1:8765/qa/tienda/index.html');
 await page.locator('[data-product="bustfiction"]').first().click();await page.locator('[data-size="S"]').click();await page.locator('#addCartMobile').click();await page.locator('#mobileCartOpen').click();await page.locator('#continueCheckout').click();
 if(!album){await page.locator('#checkoutLogin [name=email]').fill('owner@example.test');await page.locator('#checkoutLogin [name=password]').fill('mock-password');await page.locator('#loginSubmit').click()}await page.locator('#deliveryForm').waitFor();if(album)assert.equal(await page.locator('#checkoutLogin').count(),0);
 const formFit=()=>page.evaluate(()=>{const dialog=document.querySelector('#cartDialog'),body=document.querySelector('#cartBody').getBoundingClientRect(),foot=document.querySelector('#cartFoot').getBoundingClientRect();return body.bottom<=foot.top+1&&dialog.scrollWidth<=dialog.clientWidth+1&&Array.from(document.querySelectorAll('#deliveryForm input')).every(el=>el.placeholder&&el.getBoundingClientRect().right<=dialog.getBoundingClientRect().right)});
 assert.equal(await formFit(),true);assert.equal(await page.locator('#cartFoot #quoteShipping').count(),1);assert.equal(await page.locator('#checkoutProgress [aria-current=step]').textContent(),'Entrega');
 await page.setViewportSize({width:320,height:568});assert.equal(await formFit(),true);await page.setViewportSize({width:1100,height:850});assert.equal(await formFit(),true);await page.setViewportSize({width:390,height:640});
 const address={name:'QA sintético',email:'qa@example.test',phone:'5555555555',postalCode:'64000',state:'Nuevo León',city:'Monterrey',colony:'Centro',street:'Prueba',number:'1'};
 for(const [k,v] of Object.entries(address))await page.locator('#deliveryForm [name='+k+']').fill(v);
 await page.locator('#quoteShipping').click();await page.locator('[name=shipRate]').first().waitFor();assert.equal(quoted,1);assert.equal(await page.locator('#checkoutProgress [aria-current=step]').textContent(),'Envío');assert.equal(await page.locator('.shipping-option').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);assert.equal(await page.locator('#confirmShipping').isEnabled(),false);
 await page.locator('[name=shipRate][value=stf]').check();await page.locator('#confirmShipping').click();await page.locator('#placeTestOrder').waitFor();
 const text=await page.locator('#cartFoot').textContent();assert.match(text,/199(?:\.00)? MXN/);assert.match(text,/165\.88/);assert.match(text,/364\.88/);
 const fit=()=>page.evaluate(()=>{const d=document.querySelector('#cartDialog'),b=d.querySelector('#cartBody').getBoundingClientRect(),f=d.querySelector('#cartFoot').getBoundingClientRect();return b.bottom<=f.top+1&&d.scrollWidth<=d.clientWidth+1});
 assert.equal(await fit(),true);await page.setViewportSize({width:320,height:568});assert.equal(await fit(),true);
 await page.locator('#placeTestOrder').click();await page.locator('#mockPay').waitFor();assert.equal(await page.evaluate(()=>window.brickSettings.initialization.amount),364.88);
 await page.locator('#mockPay').click();await page.getByText('Pago de prueba aprobado',{exact:true}).waitFor();assert.equal(pay,1);assert.match(await page.locator('#cartBody').textContent(),/364\.88/);assert.deepEqual(errors,[]);
 if(!album){
  await page.goto('http://127.0.0.1:8765/qa/tienda/admin.html');await page.locator('#tabOrders').click();
  await page.locator('[data-guide-create]').click();await page.locator('#guideDialog').waitFor({state:'visible'});
  for(const [k,v] of Object.entries({name:'QA Remitente',phone:'4441234567',email:'qa@example.test',street:'Prueba 1',reference:'Prueba'}))await page.locator('#guideForm [name='+k+']').fill(v);
  await page.locator('#guideSubmit').click();await page.locator('[data-guide-check]').waitFor();assert.equal(await page.locator('[data-guide-create]').count(),0);
  await page.locator('[data-guide-check]').click();await page.getByText('Rastreo: QA123').waitFor();assert.equal(await page.getByText('Abrir guía PDF').getAttribute('href'),'https://example.test/guide.pdf');assert.equal(await page.locator('[data-guide-create]').count(),0);assert.deepEqual(errors,[]);
  console.log('PASS: admin guide UI, duplicate blocked, status and PDF, 320px viewport');
 }
 console.log('PASS: '+(album?'existing album session without second login; ':'')+'mobile delivery form, selection of server rate, complete price summary, card amount, confirmed order (mock backend).');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
