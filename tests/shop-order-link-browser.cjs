'use strict';
// Abrir el pedido desde el correo en un navegador sin sesión, y salida clara al álbum. Servidor simulado.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),origin='https://insertcoinmx.com',shots=process.env.SHOTS,id='44444444-4444-4444-8444-444444444444',token=id+'.'+'a'.repeat(43);
const H={'access-control-allow-origin':origin,'access-control-allow-methods':'*','access-control-allow-headers':'apikey,authorization,content-type,x-icmx-identity,x-icmx-order-link'};
const base={id,method:'transfer',items:[{id:'arcade',name:'Anatomía del Arcade',size:'S',qty:1,unitPrice:29900}],subtotal:29900,discount:0,shippingCost:5125,total:35025,createdAt:Date.now(),expiresAt:Date.now()+864e5,mpState:null,awaitingReview:false,trackingCarrier:'Afimex',trackingNumber:null};
const cat=[{id:'arcade',name:'Anatomía del Arcade',mockup:'mockups/arcade.webp',price:29900,offerPrice:null,effectivePrice:29900,active:true,stock:{S:1,M:0,L:1,XL:0}}];
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{for(const [w,h] of [[390,844],[320,640],[1280,800]]){
  const c=await browser.newContext({viewport:{width:w,height:h},serviceWorkers:'block'}),errors=[];let o={...base,status:'pending'},fail=false,calls=[];
  await c.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:H});
   if(u.origin===origin){if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<h1>album</h1>'});let f=path.join(root,u.pathname);if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');return fs.existsSync(f)?r.fulfill({path:f}):r.fulfill({status:404,body:''})}
   const json=(d,status=200)=>r.fulfill({status,headers:H,contentType:'application/json',body:JSON.stringify(d)});
   if(u.pathname.endsWith('icmx_live_shop_catalog'))return json(cat);
   if(u.pathname.endsWith('shop-live-shipping')){calls.push(q.headers());assert.equal(q.headers()['x-icmx-order-link'],'1');assert.equal(q.headers().authorization,undefined);assert.equal(q.postDataJSON().link,token);return fail?json({message:'Este enlace no es válido. Ábrelo desde tu correo o escríbenos.'},404):json(o)}
   return r.abort()});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/tienda/#pedido='+token);await p.getByText('Los datos para pagar están en el correo').waitFor();assert.equal(await p.locator('[data-resume-order]').count(),0);
  o={...base,status:'shipped',trackingNumber:'QA-123456'};await p.locator('#linkedRefresh').click();await p.getByText('Rastreo: QA-123456').waitFor();
  if(shots){await p.waitForTimeout(400);await p.screenshot({path:`${shots}/v3-${w}-pedido.png`})}
  fail=true;await p.locator('#linkedRefresh').click();await p.getByText('Este enlace no es válido').waitFor();
  assert.equal(await p.evaluate(()=>localStorage.getItem('icmx.shop.guest.auth.v1')),null,'consultar no crea identidad');
  await p.locator('#cartBack').click();await p.getByText('Tu carrito está vacío').waitFor();await p.evaluate(()=>$('cartDialog').close());
  const a=p.locator('#albumLink');assert.match(await a.innerText(),/Álbum/);if(shots){await p.waitForTimeout(400);await p.screenshot({path:`${shots}/v3-${w}-tienda.png`})}
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const boxes=await p.evaluate(()=>[...document.querySelectorAll('.top>*')].filter(e=>e.offsetWidth>1).map(e=>{const b=e.getBoundingClientRect();return [b.left,b.right]}));for(let i=1;i<boxes.length;i++)assert.ok(boxes[i][0]>=boxes[i-1][1]-1,'cabecera encimada '+w);assert.ok(boxes.at(-1)[1]<=w);
  await a.click();await p.waitForURL(origin+'/');assert.deepEqual(errors,[]);await c.close()}
  console.log('PASS: pedido desde el correo sin sesión, pendiente, enviado y enlace inválido; botón «Álbum» visible; 320, 390 y 1280.');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
