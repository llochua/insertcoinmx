const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true});
 const page=await context.newPage(),admin=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));admin.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/qa/tienda/');await page.waitForFunction(()=>document.querySelectorAll('.product').length===29);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('[data-product="bustfiction"]').first().click();
 await page.locator('[data-size="S"]').click();await page.locator('#addCartMobile').click();
 await page.locator('#mobileCartOpen').click();await page.locator('#continueCheckout').click();
 await page.locator('input[value="transfer"]').check();await page.locator('#placeTestOrder').click();
 await page.getByText('Pedido de prueba creado').waitFor();
 await admin.goto('http://127.0.0.1:8765/qa/tienda/admin.html');await admin.waitForFunction(()=>document.querySelector('#numReserved').textContent==='1');
 assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await admin.locator('#tabOrders').click();await admin.getByRole('button',{name:'Cancelar reserva'}).click();await admin.waitForFunction(()=>document.querySelector('#numReserved').textContent==='0');
 await admin.locator('#tabInventory').click();await admin.locator('[data-id="bustfiction"] input[name=price]').fill('100');await admin.locator('[data-id="bustfiction"] button').click();await admin.getByText('Cambios guardados en LAB.').waitFor();
 await page.bringToFront();await page.reload();await page.waitForFunction(()=>document.querySelector('[data-product="bustfiction"] .price')?.textContent.includes('100'));
 assert.deepEqual(errors,[]);console.log('PASS: mobile checkout, admin, stock release, price refresh');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
