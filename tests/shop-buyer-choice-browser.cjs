'use strict';
// Curiosear y llenar el carrito sin identidad; al pagar elige invitado, iniciar sesión o crear cuenta. Servidor simulado.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),origin='https://insertcoinmx.com',shots=process.env.SHOTS;
const G='11111111-1111-4111-8111-111111111111',A='33333333-3333-4333-8333-333333333333';
const H={'access-control-allow-origin':origin,'access-control-allow-methods':'*','access-control-allow-headers':'apikey,authorization,content-type,x-icmx-identity,x-icmx-order-link'};
const cat=[{id:'arcade',name:'Anatomía del Arcade',mockup:'mockups/arcade.webp',price:29900,offerPrice:null,effectivePrice:29900,active:true,stock:{S:1,M:0,L:1,XL:0}}];
const sdk=`export const createClient=(u,k,{auth})=>{const save=(t,user)=>{const s={access_token:t,refresh_token:'r',expires_at:Date.now()/1000+3600,user};localStorage.setItem(auth.storageKey,JSON.stringify(s));return{data:{user,session:s},error:null}};return{auth:{
signInAnonymously:async()=>{globalThis.__guest=(globalThis.__guest||0)+1;return save('GUEST',{id:'${G}',is_anonymous:true})},
signInWithPassword:async({email,password})=>password==='correcta'?save('ALBUM',{id:'${A}',is_anonymous:false,email,email_confirmed_at:'y'}):{data:{},error:{status:400,code:'invalid_credentials'}},
resetPasswordForEmail:async(e,o)=>{globalThis.__reset=[e,o.redirectTo];return{error:null}}}}}`;
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{for(const [w,h] of [[390,844],[320,640],[1280,800]]){
  const c=await browser.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}),errors=[],released=[],llamadas=[];let lento=0;
  await c.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:H});
   if(u.origin===origin){if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'album'});let f=path.join(root,u.pathname);if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''})}
   if(u.pathname.includes('supabase-js'))return r.fulfill({contentType:'text/javascript',headers:H,body:sdk});
   const json=d=>r.fulfill({headers:H,contentType:'application/json',body:JSON.stringify(d)});
   if(u.pathname.endsWith('icmx_live_shop_catalog'))return json(cat);if(u.pathname.endsWith('icmx_live_shop_status'))return json(true);
   if(u.pathname.includes('/functions/v1/')){const a=q.postDataJSON().action,t=q.headers().authorization;llamadas.push(a);if(a==='hold'&&lento)await new Promise(s=>setTimeout(s,lento));return json(a==='bonus'?{bonus:t==='Bearer ALBUM'?{id:'eeeeeeee-0000-4000-8000-000000000001',pct:20,expiresAt:Date.now()+864e6,reserved:false}:null,free:null}:a==='orders'?[]:a==='hold'?{remaining:900000}:a==='hold_release'?(released.push(t),{released:true}):{allowed:true})}
   return r.abort()});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));const L=s=>p.locator(s),shot=async n=>{if(shots){await p.waitForTimeout(400);await p.screenshot({path:`${shots}/v4-${w}-${n}.png`})}};
  const toPay=async()=>{await p.goto(origin+'/tienda/?playera=arcade');await L('#detailDialog [data-size=S]').click();await p.evaluate(()=>{addCart();openCart()});await L('#continueCheckout').click();await L('#buyAsGuest').waitFor()};
  // Invitado: no hay identidad hasta que él lo elige.
  await toPay();assert.equal(await p.evaluate(()=>globalThis.__guest),undefined);await shot('elegir');
  assert.equal(await p.getByText('Crear cuenta',{exact:true}).getAttribute('href'),origin+'/?cuenta=crear');
  await L('#cartBack').click();await L('#continueCheckout').click();
  // Responde al instante aunque el servidor tarde, no se puede tocar dos veces y aparta con una sola consulta.
  lento=1500;llamadas.length=0;await L('#buyAsGuest').click();await p.waitForFunction(()=>document.querySelector('#buyAsGuest')?.textContent==='Apartando tu playera…',null,{timeout:400});
  assert.equal(await L('#buyAsGuest').isDisabled(),true);assert.equal(await L('#goSignIn').isDisabled(),true);await shot('apartando');await L('#buyAsGuest').click({force:true}).catch(()=>{});
  await L('#deliveryForm').waitFor();lento=0;assert.equal(await p.evaluate(()=>__guest),1);assert.deepEqual(llamadas.filter(x=>x!=='bonus'),['hold']);
  // Ya como invitado: no vuelve a preguntar, y puede cambiar.
  await L('#cartBack').click();await L('#changeBuyer').waitFor();await L('#continueCheckout').click();await L('#deliveryForm').waitFor();await L('#cartBack').click();await L('#changeBuyer').click();await L('#goSignIn').waitFor();assert.deepEqual(released,['Bearer GUEST'],'suelta lo apartado como invitado');await L('#goSignIn').click();
  // Iniciar sesión aquí mismo: error claro, recuperar y entrar con descuento.
  await L('#signInForm [name=email]').fill('a@example.test');await L('#signInForgot').click();await p.getByText('Si ese correo tiene cuenta').waitFor();assert.deepEqual(await p.evaluate(()=>__reset),['a@example.test',origin+'/qa/registro/']);
  await L('#signInForm [name=password]').fill('mala');await L('#signInSubmit').click();await p.getByText('Correo o contraseña incorrectos.').waitFor();await shot('sesion');
  await L('#cartBack').click();await L('#buyAsGuest').waitFor();await L('#goSignIn').click();
  await L('#signInForm [name=password]').fill('correcta');await L('#signInSubmit').click();await L('#deliveryForm').waitFor();
  assert.equal(await p.evaluate(()=>ShopStore.checkoutIdentityKey()),'album:'+A);assert.ok(p.url().startsWith(origin+'/tienda/'));
  await L('#cartBack').click();await p.getByText('Tu carta de 20%').waitFor();assert.equal(await L('#changeBuyer').count(),0);
  // Con varias piezas, el aviso va en plural.
  await p.evaluate(()=>localStorage.clear());await p.goto(origin+'/tienda/?playera=arcade');await L('#detailDialog [data-size=S]').click();await p.evaluate(()=>{addCart();cart['arcade|L']=1;updateCart();openCart()});await L('#continueCheckout').click();lento=1500;await L('#buyAsGuest').click();await p.waitForFunction(()=>document.querySelector('#buyAsGuest')?.textContent==='Apartando tus playeras…',null,{timeout:400});await L('#deliveryForm').waitFor();lento=0;
  // «Mis pedidos» sin sesión también permite entrar.
  await p.evaluate(()=>localStorage.clear());await p.goto(origin+'/tienda/');await L('#myOrdersNav').click();await L('#goSignIn').click();await L('#signInForm [name=email]').fill('a@example.test');await L('#signInForm [name=password]').fill('correcta');await L('#signInSubmit').click();await p.getByText(/Aún no tienes|No tienes|Todavía no/).first().waitFor();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await c.close()}
  // El enlace «Crear cuenta» abre el registro real del álbum.
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();let f=path.join(root,decodeURIComponent(u.pathname));if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''})});
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/?cuenta=crear');await p.locator('#entryAccount').waitFor({state:'visible'});assert.equal(await p.locator('#entryAccountHeading').innerText(),'Crear cuenta');assert.equal(await p.locator('#title').evaluate(e=>e.classList.contains('on')),false);assert.equal(p.url(),origin+'/');if(shots){await p.waitForTimeout(800);await p.screenshot({path:shots+'/v4-crear.png'})}
  await p.goto(origin+'/');await p.waitForTimeout(800);assert.equal(await p.locator('#title').evaluate(e=>e.classList.contains('on')),true);assert.deepEqual(errors,[]);await c.close();
  console.log('PASS: elegir al pagar (invitado, iniciar sesión, crear cuenta), sin identidad antes de elegir, descuento al entrar y registro directo; 320, 390 y 1280.');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
