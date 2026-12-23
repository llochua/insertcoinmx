const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/sandbox/index.html','utf8');
const code=html.slice(html.indexOf('function historyMarkup('),html.indexOf('function renderCheckoutLogin('));
const invalidate=html.slice(html.indexOf('function invalidateHistory('),html.indexOf("window.addEventListener('storage'",html.indexOf('function invalidateHistory(')));
const gate=()=>{let resolve;const p=new Promise(r=>resolve=r);return {p,resolve}};
(async()=>{
 let signed=false,login=0,rendered=[],deferred=gate(),identity='qa-buyer-A',cleared=0,dialog={open:true,close(){this.open=false}};
 const panel={replaceChildren(){cleared++}};
 const ctx=vm.createContext({cartStep:'cart',orderHistory:[],historyGeneration:0,historyIdentity:'',historyOffset:0,resumeHistory:false,resumePayment:false,
  ShopStore:{hasSession:()=>signed,albumOrigin:false,checkoutIdentityKey:()=>signed?identity:'',myOrders:()=>deferred.p},
  $:id=>id==='cartDialog'?dialog:panel,cartScreen:(step,title,body,foot)=>{ctx.cartStep=step;rendered.push({title,body,foot})},unmountCard(){},renderCheckoutLogin:()=>login++,
  safe:x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:x=>'$'+(x/100).toFixed(2),Date,Array,String
 });
 vm.runInContext(invalidate+'\n'+code,ctx);
 await vm.runInContext('renderMyOrders()',ctx);assert.equal(login,1);assert.equal(ctx.resumeHistory,true);
 signed=true;
 const order1={id:'abc',status:'pending',method:'card',mpState:'review',subtotal:29900,total:39800,createdAt:Date.now(),items:[{name:'<img onerror=x>',size:'M',qty:1}]};
 const order2={id:'def',status:'expired',method:'transfer',subtotal:29900,createdAt:Date.now(),items:[]};
 const pending=vm.runInContext('renderMyOrders()',ctx);deferred.resolve([order1,order2]);await pending;
 const view=rendered.at(-1).body;assert.ok(view.includes('Consultar pago'));assert.ok(view.includes('No pagues de nuevo'));assert.ok(view.includes('Vencido'));assert.ok(view.includes('&lt;img onerror=x&gt;'));assert.ok(!view.includes('<img onerror=x>'));assert.ok(!view.includes('data-resume-order="def"'));
 deferred=gate();const stale=vm.runInContext('renderMyOrders()',ctx);ctx.cartStep='cart';ctx.historyGeneration++;deferred.resolve([order1]);await stale;assert.equal(ctx.orderHistory.length,0);
 deferred=gate();const switched=vm.runInContext('renderMyOrders()',ctx);identity='qa-buyer-B';deferred.resolve([order1]);await switched;
 assert.equal(ctx.orderHistory.length,0);assert.equal(ctx.historyIdentity,'');assert.equal(dialog.open,false);assert.equal(cleared,2);assert.doesNotMatch(rendered.at(-1).body,/abc|img onerror/);
 assert.ok(vm.runInContext('historyMarkup([])',ctx).includes('No tienes pedidos'));
 console.log('PASS: history authentication gate, HTML escaping, review and expired statuses, stale response and identity-switch handling, empty state');
})().catch(e=>{console.error(e);process.exit(1)});
