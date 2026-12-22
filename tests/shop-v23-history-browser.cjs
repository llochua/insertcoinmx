// Offline only. Every request is fulfilled or blocked locally; never reaches a real shop or payment service.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const html=fs.readFileSync('dist/venta/index.html','utf8').replace("location.hostname==='insert-coin-mx-tienda-lab.curvedmeter1024.chatgpt.site'","location.hostname==='shop-qa.invalid'");
const pageUrl='https://shop-qa.invalid/venta/index.html';
const user={id:'11111111-1111-4111-8111-111111111111',email:'qa@example.test',email_confirmed_at:'test',is_anonymous:false};
const session={access_token:'synthetic-token',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user};
const order={id:'22222222-2222-4222-8222-222222222222',status:'shipped',method:'card',subtotal:29900,shippingCost:9999,total:39899,createdAt:Date.now(),items:[{id:'qa',name:'QA Playera',size:'M',qty:1}],trackingCarrier:'Transportista QA',trackingNumber:'QA123456789'};
let historyCalls=0, loginCalls=0;
async function openBrowser(){
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});const context=await browser.newContext({serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  const json=(body,status=200)=>route.fulfill({status,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'},body:JSON.stringify(body)});
  if(req.url()===pageUrl)return route.fulfill({contentType:'text/html',body:html});
  if(req.method()==='OPTIONS')return json({});
  if(url.pathname.endsWith('/rest/v1/rpc/icmx_live_shop_catalog'))return json([]);
  if(url.pathname.endsWith('/auth/v1/token')&&url.searchParams.get('grant_type')==='password'){loginCalls++;return json(session)}
  if(url.pathname.endsWith('/functions/v1/shop-live-shipping')){
   const b=req.postDataJSON();assert.equal(req.headers().authorization,'Bearer synthetic-token');assert.equal(req.headers()['x-icmx-identity'],'album');
   if(b.action==='access')return json({allowed:true});
   if(b.action==='orders'){historyCalls++;return json([order]);}
   throw Error('Unexpected action: '+b.action);
  }
  return route.abort();
 });
 const page=await context.newPage();await page.goto(pageUrl,{waitUntil:'domcontentloaded'});
 return {browser,page};
}
async function logInAndRead(page){
 await page.locator('#myOrdersTop').click();await page.locator('#qaLogin input[name=email]').fill(user.email);await page.locator('#qaPassword').fill('synthetic-password');
 await page.locator('#qaLoginSubmit').click();await page.getByText('QA123456789').waitFor();assert.match(await page.locator('#cartBody').innerText(),/Transportista QA/);assert.match(await page.locator('#cartBody').innerText(),/Enviado/);
}
(async()=>{
 let first,second;
 try{
  first=await openBrowser();await logInAndRead(first.page);await first.page.reload({waitUntil:'domcontentloaded'});
  await first.page.locator('#myOrdersTop').click();await first.page.getByText('QA123456789').waitFor();assert.equal(historyCalls,2);
  second=await openBrowser();await logInAndRead(second.page);assert.equal(historyCalls,3);assert.equal(loginCalls,2);
  console.log('PASS: offline browser reload and a separate fresh browser login retrieve same order, tracking and status from mocked server; 3 requests, no production network.')
 }finally{await first?.browser.close();await second?.browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
