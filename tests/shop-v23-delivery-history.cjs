const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module');
const read=p=>fs.readFileSync(p,'utf8');
const extraction=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const fixture={name:'QA Cliente',reference:'Portón azul',street:'Calle Prueba',number:'123',interior:'2',email:'qa@example.test',phone:'5555555555',postalCode:'64000',state:'NL',city:'Monterrey',colony:'Centro'};
const cases=[ [{},true], [{name:'AB'},false], [{name:'A'.repeat(30)},true], [{name:'A'.repeat(31)},false],[{reference:'   '},false],[{reference:'X'.repeat(40)},true],[{reference:'X'.repeat(41)},false],[{street:'X'.repeat(32),number:'123',interior:'12'},true],[{street:'X'.repeat(33),number:'123',interior:'12'},true],[{street:'X'.repeat(34),number:'123',interior:'12'},false],[{street:'X'.repeat(35),number:'123',interior:'12'},false],[{number:''},false] ];
for(const p of ['dist/sandbox/index.html','dist/venta/index.html']){
 const html=read(p),context={};vm.createContext(context);vm.runInContext(extraction(html,'function deliveryValidation(','function renderDelivery('),context);
 for(const [patch,valid] of cases){const d={...fixture,...patch};assert.equal(!context.deliveryValidation(d),valid,p+JSON.stringify(patch))}
 assert.ok(html.includes('required minlength="3" maxlength="30"'));assert.ok(html.includes("required maxlength=\"40\""));
}
for(const p of ['qa/supabase/functions/shop-lab-shipping/index.ts','supabase/functions/shop-live-shipping/index.ts']){
 const src=read(p),context={};vm.createContext(context);vm.runInContext(stripTypeScriptTypes(extraction(src,'const txt=','function cart(')),context);
 for(const [patch,valid] of cases){const d={...fixture,...patch};if(valid)assert.equal(context.delivery(d).name,d.name.trim());else assert.throws(()=>context.delivery(d),/Completa/,p+JSON.stringify(patch))}
}
const html=read('dist/venta/index.html'),ctx={cartStep:'cart',orderHistory:[],historyGeneration:0,resumeHistory:false,resumePayment:false,ShopStore:{ensureAlbumSession:async()=>true,myOrders:async()=>[{id:'qa-order',status:'shipped',method:'card',subtotal:29900,createdAt:Date.now(),items:[],trackingCarrier:'QA Carrier',trackingNumber:'QA12345'}]},$:()=>({open:true}),cartScreen:(step,title,body)=>{ctx.cartStep=step;ctx.view=body},unmountCard(){},renderCheckoutLogin(){throw Error('Unexpected login')},safe:s=>String(s??'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])),money:x=>String(x/100)};
vm.createContext(ctx);vm.runInContext(extraction(html,'function historyMarkup(','function renderCheckoutLogin('),ctx);
(async()=>{
 await ctx.renderMyOrders();assert.match(ctx.view,/Enviado/);assert.match(ctx.view,/QA Carrier/);assert.match(ctx.view,/QA12345/);assert.doesNotMatch(ctx.view,/data-resume-order/);
 // fresh context simulates no local order cache; remote method is called again.
 ctx.orderHistory=[];let called=0;const lookup=ctx.ShopStore.myOrders;ctx.ShopStore.myOrders=async()=>{called++;return lookup()};await ctx.renderMyOrders();assert.equal(called,1);assert.match(ctx.view,/QA12345/);
 console.log('PASS: both client and server delivery limits; read-only live history, remote refresh, carrier and tracking (mock).');
})().catch(e=>{console.error(e);process.exit(1)});
