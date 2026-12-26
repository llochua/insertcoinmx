const {chromium}=require('playwright'),assert=require('node:assert/strict');
const live=process.env.LIVE_SDK==='1';
require('../qa/tienda/shop-config.js');
const realPublicKey=ShopConfig.mpPublicKey;
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:390,height:640},isMobile:true,hasTouch:true});
 const product={id:'bustfiction',name:'Bust Fiction',price:29900,offerPrice:19900,active:true,mockup:'mockups/bustfiction.webp',stock:{S:1,M:1,L:0,XL:0},onHand:{S:1,M:1,L:0,XL:0},reserved:{S:0,M:0,L:0,XL:0}};
 let payCount=0,order,recovered=false;
 await context.route('**/shop-config.js',r=>r.fulfill({contentType:'text/javascript',body:"globalThis.ShopConfig={mode:'remote',url:'https://shoplabmock.supabase.co',publishableKey:'sb_publishable_mock',mpPublicKey:'"+ (live?realPublicKey:'APP_USR-mock')+"'};"}));
 if(!live)await context.route('https://sdk.mercadopago.com/js/v2',r=>r.fulfill({contentType:'text/javascript',body:`window.MercadoPago=class{bricks(){return {create:async(type,id,settings)=>{window.brickSettings=settings;document.getElementById(id).innerHTML='<button id="mockPay">Pagar prueba</button>';document.getElementById('mockPay').onclick=()=>settings.callbacks.onSubmit({token:'demo-token',payment_method_id:'master',installments:1,payer:{email:'buyer@example.test'}},{paymentTypeId:'credit_card',bin:'547492',lastFourDigits:'0366'}).catch(()=>{});settings.callbacks.onReady();return {unmount(){document.getElementById(id)?.replaceChildren()}}}}}}`}));
 await context.route('https://shoplabmock.supabase.co/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,headers=req.headers(),cors={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  let data=null,status=200;
  if(path.endsWith('/token'))data={access_token:'owner-token',refresh_token:'refresh-token',expires_in:3600};
  else if(path.endsWith('/recover')){assert.equal(req.postDataJSON().email,'owner@example.test');data={}}
  else if(path.endsWith('/verify')){assert.equal(req.postDataJSON().type,'recovery');assert.equal(req.postDataJSON().token,'123456');data={access_token:'recovery-token'}}
  else if(path.endsWith('/user')){assert.equal(headers.authorization,'Bearer recovery-token');if(req.method()==='PUT'){assert.equal(req.postDataJSON().password,'mock-new-password');recovered=true}data={email:'owner@example.test'}}
  else if(path.endsWith('/logout'))data={};
  else if(path.endsWith('_claim_admin'))data=true;
  else if(path.endsWith('_admin'))data={products:[product],orders:[]};
  else if(path.endsWith('_catalog'))data=[product];
  else if(path.endsWith('_place')){let b=req.postDataJSON();assert.equal(b.expected_subtotal,19900);order={id:b.request_id,method:'card',status:'pending',subtotal:19900,mpState:null,expiresAt:Date.now()+900000};data=order}
  else if(path.endsWith('/shop-lab-card')){assert.equal(headers.authorization,'Bearer owner-token');let b=req.postDataJSON();assert.equal(b.orderId,order.id);if(b.action==='pay'){payCount++;assert.equal(b.type,'credit_card');assert.equal(b.amount,undefined);assert.equal(b.methodId,'master');assert.equal(b.installments,1);assert.equal(b.email,'test_payer@example.com');assert.ok(typeof b.token==='string'&&b.token.length>0);order={...order,status:'confirmed',mpState:'approved',mpOrderId:'ORDTEST123'};}data=order}
  else{status=404;data={}}
  return route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(live?'SDK page error':e.message));await page.goto('http://127.0.0.1:8765/qa/tienda/index.html');
 await page.locator('[data-product="bustfiction"]').first().click();await page.locator('[data-size="S"]').click();await page.locator('#addCartMobile').click();await page.locator('#mobileCartOpen').click();await page.locator('#continueCheckout').click();
 const oneCTA=async()=>assert.equal(await page.locator('#cartDialog .btn:visible').count(),1);
 const fit=async()=>assert.equal(await page.evaluate(()=>{const d=document.querySelector('#cartDialog'),h=d.querySelector('.d-top').getBoundingClientRect(),b=d.querySelector('#cartBody').getBoundingClientRect(),f=d.querySelector('#cartFoot');const limit=d.getBoundingClientRect();return b.top>=h.bottom-1&&b.bottom<=limit.bottom+1&&(!f.hidden?b.bottom<=f.getBoundingClientRect().top+1:true)&&d.scrollWidth<=d.clientWidth+1}),true);
 await page.locator('#checkoutLogin').waitFor();await oneCTA();await fit();assert.equal(await page.locator('#cartFoot').isVisible(),false);assert.equal(await page.locator('input[name=pay]').count(),0);
 
 await page.locator('#checkoutLogin [name=email]').fill('owner@example.test');await page.locator('#forgotPassword').click();
 await page.locator('[data-recovery-request]').waitFor();await oneCTA();await fit();await page.locator('[data-recovery-request] button[type=submit]').click();
 await page.locator('[data-recovery-reset]').waitFor();await oneCTA();await page.locator('[name=recovery]').fill('123456');await page.locator('[name=password]').fill('mock-new-password');await page.locator('[name=confirmation]').fill('mock-new-password');await page.locator('[data-recovery-reset] button[type=submit]').click();
 await page.locator('#checkoutLogin').waitFor();assert.equal(recovered,true);
 await page.locator('#checkoutLogin [name=email]').fill('owner@example.test');await page.locator('#checkoutLogin [name=password]').fill('mock-password');await page.locator('#loginSubmit').click();
 await page.locator('#placeTestOrder').waitFor();await oneCTA();await fit();assert.equal(await page.locator('#checkoutLogin').count(),0);
 // Every payment method must be reachable, even if the body scrolls on a short phone.
 await page.locator('input[value=deposit]').check();assert.match(await page.locator('#placeTestOrder').textContent(),/Crear pedido/);
 await page.locator('input[value=card]').check();assert.match(await page.locator('#placeTestOrder').textContent(),/Continuar al pago/);
 await page.setViewportSize(live?{width:450,height:780}:{width:320,height:568});await fit();await oneCTA();
 
 await page.locator('#placeTestOrder').click();
 if(live){
  const net=new Set();
  page.on('requestfailed',r=>{const u=new URL(r.url());if(/mercadopago|mercadolibre|mlstatic/.test(u.hostname))net.add(u.hostname+' '+r.failure()?.errorText)});
  page.on('response',r=>{const u=new URL(r.url());if(/mercadopago|mercadolibre|mlstatic/.test(u.hostname)&&(r.status()>=400||/card_tokens|installments/.test(u.pathname)))net.add(u.hostname+' HTTP '+r.status()+' '+(/card_tokens/.test(u.pathname)?'card_tokens':/installments/.test(u.pathname)?'installments':'other'))});
  async function fields(){const out=[];for(const frame of page.frames())for(const el of await frame.locator('input:visible,select:visible,button:visible').all()){const meta=await el.evaluate(e=>[e.tagName,e.name,e.id,e.placeholder,e.autocomplete,e.getAttribute('aria-label'),e.getAttribute('data-testid'),e.type,e.tagName==='BUTTON'?e.innerText:''].filter(Boolean).join(' ')).catch(()=> '');out.push({el,meta})}return out}
  async function input(selector,value){
   const deadline=Date.now()+120000;
   while(Date.now()<deadline){
    for(const frame of page.frames()){
     const el=frame.locator(selector).first();
     if(await el.isVisible().catch(()=>false)){
      await el.fill(value,{timeout:15000});
      await el.press('Tab',{timeout:15000});
      return;
     }
    }
    await new Promise(r=>setTimeout(r,500));
   }
   throw Error('Campo seguro ausente: '+selector);
  }
  try{
   await input('input#cardNumber, input[name=cardNumber]','5474925432670366');
   await input('input#expirationDate, input[name=expirationDate]','1130');
   await input('input#securityCode, input[name=securityCode]','123');
   await input('input[autocomplete=cc-name], input[name=HOLDER_NAME]','APRO');
   // With a fixed LAB payer the email field is normally hidden.
   const email=page.locator('#cardPaymentBrick_container input[type=email]').first();
   if(await email.isVisible()){await email.fill('test_payer@example.com');await email.press('Tab')}
   const select=page.locator('#cardPaymentBrick_container select:visible');
   for(const el of await select.all()){
    const options=await el.locator('option').evaluateAll(els=>els.map(x=>({value:x.value,text:x.textContent,disabled:x.disabled})));
    const one=options.find(x=>!x.disabled&&(/^1$/.test(x.value)||/^1\s+(cuota|pago|mensualidad|mes)/i.test(x.text)));
    if(one)await el.selectOption(one.value);
   }
   const pay=page.getByRole('button',{name:/pagar/i});await pay.click({timeout:20000});
   await page.getByText('Pago de prueba aprobado',{exact:true}).waitFor({timeout:45000});
   assert.equal(payCount,1);console.log('PASS: actual SDK tokenized official test card and submitted to isolated MOCK checkout (no payment sent to Mercado Pago).');
  }catch(e){
   console.log('SDK NETWORK:',[...net]);console.log('SDK FIELDS:',(await fields()).map(x=>x.meta));
   console.log('SDK VALIDATION:',await page.locator('#cardPaymentBrick_container [role=alert], #cardPaymentBrick_container [aria-invalid=true], #mpLoading, .cart-error').evaluateAll(els=>els.map(x=>({tag:x.tagName,invalid:x.getAttribute('aria-invalid'),message:x.tagName==='INPUT'?'invalid input':(x.textContent||'').slice(0,120)}))));
   throw Error(String(e.message).split('\n')[0]);
  }
  return;
 }
 await page.locator('#mockPay').waitFor();await fit();assert.equal(await page.locator('#cartFoot').isVisible(),false);assert.equal(await page.evaluate(()=>window.brickSettings.initialization.amount),199);
 await page.evaluate(()=>window.brickSettings.callbacks.onError({type:'non_critical',cause:'card_token_creation_failed'}));await page.getByText(/no pudo validar la tarjeta de prueba/).waitFor();assert.equal(payCount,0);assert.equal(await page.locator('#mockPay').isVisible(),true);
 await page.evaluate(()=>window.brickSettings.callbacks.onError({type:'critical',cause:'fields_setup_failed'}));await page.getByText('Pago no iniciado',{exact:true}).waitFor();assert.equal(await page.locator('#mockPay').count(),0);assert.equal(payCount,0);
 await page.locator('#cardRetry').click();await page.locator('#mockPay').waitFor();await page.locator('#mockPay').click();await page.getByText('Pago de prueba aprobado',{exact:true}).waitFor();assert.equal(payCount,1);assert.deepEqual(errors,[]);
 console.log('PASS: separate recovery, login, checkout; one CTA, no overlap and all methods reachable at 320 × 568; payment test mocked');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
