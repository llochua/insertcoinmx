const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true});
 await context.route('**/shop-config.js',r=>r.fulfill({contentType:'text/javascript',body:"globalThis.ShopConfig={mode:'remote',url:'https://shoplabmock.supabase.co',publishableKey:'sb_publishable_mock'};"}));
 const product={id:'bustfiction',name:'Bust Fiction',price:26900,offerPrice:null,active:true,mockup:'mockups/bustfiction.webp',stock:{S:1,M:1,L:0,XL:0},onHand:{S:1,M:1,L:0,XL:0},reserved:{S:0,M:0,L:0,XL:0}};
 const requests=[];
 await context.route('https://shoplabmock.supabase.co/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,headers=req.headers();
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  let data=null,status=200;requests.push([path,headers.authorization||null]);
  if(path.endsWith('/token')){const body=req.postDataJSON();data={access_token:body.email==='owner@example.test'?'owner-token':'other-token',refresh_token:'refresh-token',expires_in:3600}}
  else if(path.endsWith('_claim_admin')){if(headers.authorization==='Bearer owner-token')data=true;else{status=403;data={code:'42501',message:'Denied'}}}
  else if(path.endsWith('_admin')){if(headers.authorization==='Bearer owner-token')data={products:[product],orders:[]};else{status=403;data={code:'42501'}}}
  else if(path.endsWith('_catalog'))data=[product];
  else if(path.endsWith('/logout'))data={};
  else{status=404;data={}}
  return route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8765/qa/tienda/admin.html');
 await page.locator('#adminGate').waitFor({state:'visible'});
 assert.equal(await page.locator('#adminPanel').isVisible(),false);
 assert.equal(await page.locator('#adminProducts .product').count(),0);
 assert.equal(requests.filter(x=>x[0].endsWith('_admin')).length,0);
 await page.locator('#adminLogin [name=email]').fill('other@example.test');await page.locator('#adminLogin [name=password]').fill('mock-password');await page.locator('#adminLogin button').click();
 await page.getByText('Esta cuenta no tiene acceso al administrador de LAB.').waitFor();
 assert.equal(await page.locator('#adminPanel').isVisible(),false);
 await page.locator('#adminLogin [name=email]').fill('owner@example.test');await page.locator('#adminLogin [name=password]').fill('mock-password');await page.locator('#adminLogin button').click();
 await page.locator('#adminPanel').waitFor({state:'visible'});assert.equal(await page.locator('#adminProducts .product').count(),1);
 assert.equal(await page.locator('#resetLab').isVisible(),false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.reload();await page.locator('#adminPanel').waitFor({state:'visible'});
 await page.locator('#signOut').click();await page.locator('#adminGate').waitFor({state:'visible'});
 assert.equal(await page.locator('#adminProducts .product').count(),0);
 await page.reload();await page.locator('#adminGate').waitFor({state:'visible'});
 assert.equal(await page.locator('#adminPanel').isVisible(),false);
 assert.deepEqual(errors,[]);console.log('PASS: remote mode gate, unauthorized account denied, authorized login, refresh, session logout and hidden admin UI');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
