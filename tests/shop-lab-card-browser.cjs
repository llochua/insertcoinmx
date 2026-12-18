const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const product={id:'bustfiction',name:'Bust Fiction',price:29900,offerPrice:19900,active:true,mockup:'mockups/bustfiction.webp',stock:{S:1,M:1,L:0,XL:0},onHand:{S:1,M:1,L:0,XL:0},reserved:{S:0,M:0,L:0,XL:0}};
 let payCount=0,order;
 await context.route('**/shop-config.js',r=>r.fulfill({contentType:'text/javascript',body:"globalThis.ShopConfig={mode:'remote',url:'https://shoplabmock.supabase.co',publishableKey:'sb_publishable_mock',mpPublicKey:'APP_USR-mock'};"}));
 await context.route('https://sdk.mercadopago.com/js/v2',r=>r.fulfill({contentType:'text/javascript',body:`window.MercadoPago=class{bricks(){return {create:async(type,id,settings)=>{window.brickSettings=settings;document.getElementById(id).innerHTML='<button id="mockPay">Pagar prueba</button>';document.getElementById('mockPay').onclick=()=>settings.callbacks.onSubmit({token:'demo-token',payment_method_id:'master',installments:1,payer:{email:'buyer@example.test'}},{paymentTypeId:'credit_card',bin:'547492',lastFourDigits:'0366'}).catch(()=>{});settings.callbacks.onReady();return {unmount(){document.getElementById(id)?.replaceChildren()}}}}}}`}));
 await context.route('https://shoplabmock.supabase.co/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,headers=req.headers(),cors={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  let data=null,status=200;
  if(path.endsWith('/token'))data={access_token:'owner-token',refresh_token:'refresh-token',expires_in:3600};
  else if(path.endsWith('_claim_admin'))data=true;
  else if(path.endsWith('_admin'))data={products:[product],orders:[]};
  else if(path.endsWith('_catalog'))data=[product];
  else if(path.endsWith('_place')){let b=req.postDataJSON();assert.equal(b.expected_subtotal,19900);order={id:b.request_id,method:'card',status:'pending',subtotal:19900,mpState:null,expiresAt:Date.now()+900000};data=order}
  else if(path.endsWith('/shop-lab-card')){assert.equal(headers.authorization,'Bearer owner-token');let b=req.postDataJSON();assert.equal(b.orderId,order.id);if(b.action==='pay'){payCount++;assert.equal(b.type,'credit_card');assert.equal(b.amount,undefined);order={...order,status:'confirmed',mpState:'approved',mpOrderId:'ORDTEST123'};}data=order}
  else{status=404;data={}}
  return route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8765/qa/tienda/index.html');
 await page.locator('[data-product="bustfiction"]').first().click();await page.locator('[data-size="S"]').click();await page.locator('#addCartMobile').click();await page.locator('#mobileCartOpen').click();await page.locator('#continueCheckout').click();await page.locator('#placeTestOrder').click();
 await page.locator('#checkoutLogin [name=email]').fill('owner@example.test');await page.locator('#checkoutLogin [name=password]').fill('mock-password');await page.locator('#checkoutLogin button').click();
 await page.locator('#mockPay').waitFor();assert.equal(await page.evaluate(()=>window.brickSettings.initialization.amount),199);
 await page.locator('#mockPay').click();await page.getByText('Pago de prueba aprobado',{exact:true}).waitFor();assert.equal(payCount,1);assert.deepEqual(errors,[]);
 console.log('PASS: mobile checkout login, offer amount, official Brick interface mocked, card approval screen');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
