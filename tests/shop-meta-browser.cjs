'use strict';
// Tienda abierta directo: qué recibe Meta. Ninguna petición sale a servicios reales.
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),origin='https://insertcoinmx.com';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};
const product={id:'gameover',name:'Game Over',price:29900,offerPrice:null,stock:{S:0,M:3,L:1,XL:0},mockup:null};
const cors={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  async function open(url){
   const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   const pixel=[],errors=[];
   await ctx.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===origin){
     let f=path.join(root,decodeURIComponent(u.pathname));if(u.pathname.endsWith('/'))f=path.join(f,'index.html');
     return existsSync(f)?route.fulfill({status:200,contentType:types[path.extname(f)]||'application/octet-stream',body:readFileSync(f)}):route.fulfill({status:404,body:''});
    }
    if(u.hostname==='connect.facebook.net'){pixel.push(u.pathname);return route.fulfill({status:200,contentType:'text/javascript',body:''})}
    if(u.pathname.endsWith('icmx_live_shop_catalog'))return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify([product])});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    return route.abort();
   });
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+url);await page.waitForSelector('[data-product="gameover"]',{state:'attached'});
   const events=()=>page.evaluate(()=>(window.fbq?.queue||[]).map(x=>[...x]).filter(x=>x[0]==='trackSingle').map(x=>[x[2],x[3]?.content_ids?.[0],x[3]?.value]));
   return {ctx,page,pixel,errors,events};
  }
  const a=await open('/tienda/?utm_source=meta&fbclid=abc');
  await a.page.waitForFunction(()=>window.fbq);
  await a.page.locator('[data-product="gameover"]').first().click();
  await a.page.locator('[data-size="M"]').click();
  await a.page.locator('#addCartMobile').click();
  const got=await a.events();
  assert.deepEqual(got,[['PageView',null,null],['ViewContent','gameover',299],['AddToCart','gameover',299]].map((x,i)=>i?x:got[0]));
  assert.equal(got[0][0],'PageView');assert.deepEqual(a.pixel,['/en_US/fbevents.js']);assert.deepEqual(a.errors,[]);
  await a.ctx.close();
  const b=await open('/tienda/?token=secreto');
  await b.page.waitForTimeout(500);assert.deepEqual(b.pixel,[]);assert.equal(await b.page.evaluate(()=>typeof window.fbq),'undefined');
  await b.ctx.close();
  console.log('OK: visita, producto y carrito llegan a Meta; con parámetro desconocido no carga');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
