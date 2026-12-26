// Live SDK probe: only the publicly documented test card, never submit payment
// to the store or Mercado Pago Orders. Never print token, PAN, or CVC.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:450,height:780}});
  const blocked=new Set();
  page.on('requestfailed',r=>{let u=new URL(r.url());if(/mercadopago|mercadolibre|mlstatic/.test(u.hostname))blocked.add(u.hostname+' '+r.failure()?.errorText)});
  page.on('response',r=>{let u=new URL(r.url());if(r.status()>=400&&/mercadopago|mercadolibre|mlstatic/.test(u.hostname))blocked.add(u.hostname+' HTTP '+r.status())});
  await page.route('http://127.0.0.1:8765/mp-sdk-probe',r=>r.fulfill({contentType:'text/html',body:`<!doctype html><html lang="es"><meta charset="utf-8"><div id="brick"></div><script src="https://sdk.mercadopago.com/js/v2"></script><script src="/qa/tienda/shop-config.js"></script><script>
 window.probe={ready:false,errors:[]};const mp=new MercadoPago(ShopConfig.mpPublicKey,{locale:'es-MX'});
 mp.bricks().create('cardPayment','brick',{initialization:{amount:299},customization:{paymentMethods:{maxInstallments:1}},callbacks:{
 onReady(){probe.ready=true},
 onError(e){probe.errors.push({type:typeof e?.type==='string'?e.type:'unknown',cause:typeof e?.cause==='string'&&/^[a-z_]{1,80}$/.test(e.cause)?e.cause:'unknown'})},
 onSubmit(f,x){probe.submitted={hasToken:typeof f?.token==='string'&&f.token.length>0,hasType:!!x?.paymentTypeId,hasBin:!!x?.bin,hasLastFour:!!x?.lastFourDigits};return Promise.resolve()}
 }}).catch(()=>{probe.errors.push({cause:'sdk_mount_failed'})});
 </script></html>`}));
  await page.goto('http://127.0.0.1:8765/mp-sdk-probe',{timeout:45000});
  await page.waitForFunction(()=>window.probe?.ready,{timeout:30000});
  // Card fields are Mercado Pago's own secure iframes. Only test data is entered.
  async function inspect(){const fields=[];for(const frame of page.frames()){for(const el of await frame.locator('input:visible').all()){
   const meta=await el.evaluate(e=>[e.name,e.id,e.placeholder,e.autocomplete,e.getAttribute('aria-label'),e.getAttribute('data-testid'),e.type].filter(Boolean).join(' ')).catch(()=>'');fields.push({el,meta})
  }}return fields}
  async function input(re,value){const deadline=Date.now()+12000;while(Date.now()<deadline){const fields=await inspect();const f=fields.find(x=>re.test(x.meta));if(f){await f.el.fill(value);return}await new Promise(r=>setTimeout(r,400))}
   throw new Error('Campo seguro ausente: '+String(re)+'; campos visibles: '+(await inspect()).map(x=>x.meta).join(' | '));}
  try{
   await input(/card.?number|número.*tarjeta|numero.*tarjeta|cc-number/i,'5474925432670366');
   await input(/expiration|expiry|vencimiento|mm\/yy|mm\/aa|cc-exp/i,'1130');
   await input(/security|cvc|cvv|código.*seguridad|cc-csc/i,'123');
   await input(/cardholder|titular|cc-name/i,'APRO');
   await input(/email|e-mail|correo/i,'buyer@example.com');
   await page.getByRole('button',{name:/pagar/i}).click({timeout:15000});
   await page.waitForFunction(()=>window.probe?.submitted?.hasToken,{timeout:25000});
   const result=await page.evaluate(()=>window.probe);
   console.log('LIVE SDK:',JSON.stringify(result));assert.equal(result.submitted.hasToken,true);
  }catch(e){console.log('LIVE SDK:',JSON.stringify(await page.evaluate(()=>window.probe)));console.log('NETWORK:',[...blocked]);throw new Error(String(e.message).split('\n')[0])}
 }finally{await browser.close()}
})().catch(e=>{console.error('LIVE SDK probe failed:',e.message);process.exit(1)});
