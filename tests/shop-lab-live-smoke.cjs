// Read-only smoke test against dedicated LAB; no writes, no authentication credentials.
const assert=require('node:assert/strict');require('../qa/tienda/shop-config.js');
const cfg=ShopConfig, url=cfg.url;
assert.equal(cfg.mode,'remote');assert.equal(url,'https://ncsloozpsjhflujpwqoi.supabase.co');
async function call(name){return fetch(url+'/rest/v1/rpc/icmx_lab_shop_'+name,{method:'POST',headers:{apikey:cfg.publishableKey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)})}
(async()=>{const catalog=await call('catalog');assert.equal(catalog.ok,true,'catalog status '+catalog.status);const products=await catalog.json();assert.ok(Array.isArray(products));
 for(const name of ['admin','claim_admin']){const r=await call(name);assert.ok(!r.ok,'anonymous privileged endpoint '+name+' must reject')}
 console.log('PASS: actual LAB catalog reachable; anonymous admin and claim denied');
})().catch(e=>{console.error(e);process.exit(1)});
