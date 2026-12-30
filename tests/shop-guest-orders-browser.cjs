'use strict';
// Compras sin cuenta visibles después de entrar al álbum, aviso de descuento en el carrito y enlace por diseño. Servidor simulado, sin cobros.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),origin='https://insertcoinmx.com',shots=process.env.SHOTS;
const G='11111111-1111-4111-8111-111111111111',A='33333333-3333-4333-8333-333333333333';
const ses=(id,t,guest,exp=3600)=>JSON.stringify({access_token:t,refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+exp,user:guest?{id,is_anonymous:true}:{id,is_anonymous:false,email:'cuenta@example.test',email_confirmed_at:'y'}});
const order=(id,name,method)=>({id,status:'pending',method,items:[{id:'arcade',name,size:'S',qty:1,unitPrice:29900}],subtotal:29900,discount:0,shippingCost:5125,total:35025,mpState:null,createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+864e5).toISOString(),bankInstructions:{bank:'QA',beneficiary:'QA',clabe:'000000000000000000',account:'0000000000'}});
const guestOrder=order('aaaaaaaa-0000-4000-8000-000000000001','Compra sin cuenta','transfer'),albumOrder=order('bbbbbbbb-0000-4000-8000-000000000001','Compra con cuenta','transfer');
const cat=[{id:'arcade',name:'Anatomía del Arcade',mockup:'mockups/arcade.webp',price:29900,offerPrice:null,effectivePrice:29900,active:true,stock:{S:1,M:0,L:1,XL:0}}];
const H={'access-control-allow-origin':origin,'access-control-allow-methods':'*','access-control-allow-headers':'apikey,authorization,content-type,x-icmx-identity'};
const sdk=`export const createClient=(u,k,{auth})=>({auth:{refreshSession:async()=>{const s=JSON.parse(localStorage.getItem(auth.storageKey));s.expires_at=Date.now()/1000+3600;localStorage.setItem(auth.storageKey,JSON.stringify(s));return{data:{session:s},error:null}}}})`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{for(const [w,h] of [[390,844],[320,640],[1280,800]]){
  const c=await browser.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}),log=[],errors=[];
  await c.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());
   if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:H});
   if(u.origin===origin){let f=path.join(root,u.pathname);if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''})}
   if(u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',headers:H,body:sdk});
   const json=d=>r.fulfill({headers:H,contentType:'application/json',body:JSON.stringify(d)});
   if(u.pathname.endsWith('icmx_live_shop_catalog'))return json(cat);
   if(u.pathname.includes('/functions/v1/')){const a=q.postDataJSON().action,t=q.headers().authorization.replace('Bearer ','');log.push(a+':'+t);
    if(a==='bonus')return json({bonus:t==='ALBUM'?{id:'eeeeeeee-0000-4000-8000-000000000001',pct:20,expiresAt:Date.now()+864e6,reserved:false}:null,free:null});
    if(a==='orders')return json(t==='GUEST'?[guestOrder]:[albumOrder]);
    if(a==='manual_status')return t==='GUEST'?json(guestOrder):r.fulfill({status:404,headers:H,contentType:'application/json',body:'{"message":"ajeno"}'});
    return json({allowed:true})}
   return r.abort()});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  // 1. Enlace por diseño y aviso de descuento a quien llega sin sesión.
  await p.goto(origin+'/tienda/?playera=arcade&fbclid=x');const d=p.locator('#detailDialog');await d.waitFor();assert.match(await d.innerText(),/Anatomía del Arcade/);
  await d.locator('[data-size=S]').click();await p.evaluate(()=>{addCart();openCart()});
  await p.getByText('¿Tienes una carta de descuento?').waitFor();if(shots){await p.waitForTimeout(400);await p.screenshot({path:`${shots}/v2-${w}-carrito.png`})}
  assert.equal(await p.evaluate(()=>localStorage.getItem('icmx.shop.guest.auth.v1')),null,'ver el carrito no crea identidad');
  await p.goto(origin+'/tienda/?playera=noexiste');await p.locator('[data-product=arcade]').first().waitFor();assert.equal(await p.locator('dialog[open]').count(),0);
  // 2. Compró sin cuenta (sesión ya vencida) y después entró al álbum.
  await p.evaluate(([g,a])=>{localStorage.setItem('icmx.shop.guest.auth.v1',g);localStorage.setItem('icmx-auth-qa-nov2026',a)},[ses(G,'GUEST',true,-60),ses(A,'ALBUM',false)]);
  await p.goto(origin+'/tienda/');await p.locator('.now-price').first().getByText('$239.20').waitFor();
  await p.locator('#myOrdersNav').click();await p.getByText('Compra con cuenta').waitFor();
  await p.locator('[data-history-guest="1"]').click();await p.getByText('Compra sin cuenta').waitFor();assert.equal(await p.getByText('Compra con cuenta').count(),0);
  if(shots){await p.waitForTimeout(400);await p.screenshot({path:`${shots}/v2-${w}-pedidos.png`})}
  await p.locator('[data-resume-order]').click();await p.locator('#manualCheck').waitFor();await p.locator('#manualCheck').click();await p.locator('#manualCheck').waitFor();
  assert.ok(log.includes('manual_status:GUEST')&&!log.includes('manual_status:ALBUM'),'el pago pendiente se consulta con su identidad');
  assert.ok(!log.includes('bonus:GUEST'),'las compras sin cuenta no piden cartas');assert.equal(await p.evaluate(()=>ShopStore.buyerEmail()),'','no mezcla el correo de la cuenta');
  // 3. Al cerrar, todo vuelve a la cuenta: carrito, descuento y pedidos.
  await p.evaluate(()=>$('cartDialog').close());await p.locator('.now-price').first().getByText('$239.20').waitFor();
  await p.waitForFunction(k=>ShopStore.checkoutIdentityKey()===k,'album:'+A);await p.evaluate(()=>openCart());await p.locator('#continueCheckout').waitFor();assert.equal(await p.getByText('¿Tienes una carta de descuento?').count(),0);
  await p.evaluate(()=>$('cartDialog').close());await p.locator('#myOrdersNav').click();await p.getByText('Compra con cuenta').waitFor();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  // 4. Con una sola identidad no hay pestañas.
  await p.evaluate(()=>localStorage.removeItem('icmx.shop.guest.auth.v1'));await p.goto(origin+'/tienda/');await p.locator('#myOrdersNav').click();await p.getByText('Compra con cuenta').waitFor();assert.equal(await p.locator('[data-history-guest]').count(),0);
  await c.close()}
  console.log('PASS: enlace por diseño, aviso de descuento, compras sin cuenta visibles con sesión del álbum, pago pendiente con su identidad y regreso a la cuenta; 320, 390 y 1280.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
