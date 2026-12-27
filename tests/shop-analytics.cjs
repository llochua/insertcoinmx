'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {spawnSync}=require('node:child_process');
const create=require('../content/shop-analytics.js');
const item=(over={})=>({id:'nerv',name:'Nerv',size:'M',qty:2,unitPrice:29900,...over});
function setup({embedded=true,host='insertcoinmx.com',path='/tienda/index.html',active=false,storage=new Map(),kind='invitado',parentOrigin='https://insertcoinmx.com'}={}){
  let on=active,callback,scriptLoads=0;const calls=[];
  const gtag=(...args)=>calls.push(args);
  const view={classList:{contains:name=>name==='on'&&on}};
  const w={location:{hostname:host,protocol:'https:',origin:'https://'+host,pathname:path},
    document:{referrer:'https://example.test/path?email=private@example.test',createElement:()=>({}),head:{appendChild(){scriptLoads++}}},
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
    ShopStore:{analyticsBuyerKind:()=>kind},
    MutationObserver:class{constructor(fn){callback=fn}observe(){}}
  };
  if(embedded){w.parent={location:{origin:parentOrigin,pathname:'/'},gtag,document:{getElementById:()=>view}};w.frameElement={id:'tiendaFrame'}}
  else{w.parent=w;w.gtag=gtag}
  const a=create(w);
  return {a,w,calls,events:()=>calls.filter(x=>x[0]==='event'),scriptLoads:()=>scriptLoads,setActive(x){on=x;callback?.()},storage};
}
const order=(over={})=>({id:'10203040-aaaa-4bbb-8ccc-0123456789ab',status:'pending',method:'card',subtotal:47840,discount:11960,couponPct:20,shippingCost:9900,total:57740,items:[item()],mpState:null,...over});
test('preloaded hidden iframe emits nothing, true entry counted only once, re-entry counted again',()=>{
  const e=setup();e.a.observe();e.a.entry();e.a.viewItem([item()]);assert.equal(e.calls.length,0);
  e.setActive(true);e.a.entry();e.a.entry();
  assert.deepEqual(e.events().map(x=>x[1]),['tienda_entrada']);
  e.setActive(false);e.setActive(true);assert.equal(e.events().filter(x=>x[1]==='tienda_entrada').length,2);
  assert.equal(e.scriptLoads(),0);
});
test('standalone uses the existing GA property, one pageview and safe canonical URLs',()=>{
  const e=setup({embedded:false,active:true});e.a.observe();e.a.entry();
  assert.equal(e.calls.filter(x=>x[0]==='config').length,1);
  assert.equal(e.calls.find(x=>x[0]==='config')[1],'G-1PZ5B99JMH');
  assert.equal(e.calls.find(x=>x[0]==='config')[2].send_page_view,false);
  assert.deepEqual(e.events().map(x=>x[1]),['tienda_entrada','page_view']);
  assert.equal(e.events()[0][2].page_location,'https://insertcoinmx.com/tienda/');
  assert.equal(e.events()[0][2].page_referrer,'https://example.test/');
});
test('LAB, arbitrary path, and foreign-host iframe never send or initialize GA',()=>{
  for(const options of [{host:'localhost',embedded:false},{host:'insert-coin-mx-tienda-lab.curvedmeter1024.chatgpt.site',embedded:false},{path:'/qa/tienda/',embedded:false},{parentOrigin:'https://untrusted.test',embedded:true}]){
    const e=setup({...options,active:true});e.a.observe();e.a.viewItem([item()]);e.a.purchase(order({status:'confirmed',mpState:'approved'}));assert.equal(e.calls.length,0);assert.equal(e.scriptLoads(),0);
  }
});
test('funnel events have public items and no identity, address or payment information',()=>{
  const e=setup({active:true});const x=[item({email:'private@example.test',phone:'4441234567',delivery:{street:'Private Street'},token:'secret-test'})];
  e.a.observe();e.a.viewItem(x);e.a.addToCart(x);e.a.viewCart(x);e.a.removeFromCart(x);e.a.beginCheckout(x);
  e.a.quote('request',x);e.a.quote('success',x,[{cost:9900,postalCode:'78123'},{cost:15000}]);e.a.quote('failure',x);
  e.a.shippingSelected(x,9900);e.a.bonusOffered(x,20,11960);e.a.bonusOffered(x,20,11960);e.a.payment(x,'card',11960,20);
  const names=e.events().map(x=>x[1]);assert.deepEqual(names,['tienda_entrada','view_item','add_to_cart','view_cart','remove_from_cart','begin_checkout','shipping_quote_request','shipping_quote_success','shipping_quote_failed','add_shipping_info','bonus_seen_checkout','add_payment_info']);
  const quote=e.events().find(x=>x[1]==='shipping_quote_success')[2];assert.equal(quote.rate_count,2);assert.equal(quote.min_shipping_cost,99);
  const payment=e.events().at(-1)[2];assert.equal(payment.value,478.4);assert.equal(payment.coupon,'BONUS20');assert.equal(payment.buyer_kind,'invitado');
  const all=JSON.stringify(e.calls);for(const secret of ['private@example.test','4441234567','Private Street','secret-test','78123','postalCode','delivery'])assert.ok(!all.includes(secret),secret);
});
test('reservation and BONUS are not purchase; confirmed card only, dedup across loads',()=>{
 const e=setup({active:true});
 const o=order({delivery:{email:'person@example.test'},bonusId:'private-coupon-id',mpOrderId:'processor-id'});
 assert.equal(e.a.reserved(o),true);e.a.reserved(o);e.a.purchase(o);e.a.purchase({...o,status:'confirmed',mpState:'rejected'});
 assert.deepEqual(e.events().map(x=>x[1]),['order_reserved','bonus_applied']);
 assert.equal(e.a.purchase({...o,status:'confirmed',mpState:'approved'}),true);
 e.a.purchase({...o,status:'shipped',mpState:'approved'});
 assert.equal(e.events().filter(x=>x[1]==='purchase').length,1);
 const p=e.events().at(-1)[2];assert.equal(p.transaction_id,o.id);assert.equal(p.currency,'MXN');assert.equal(p.value,478.4);assert.equal(p.shipping,99);assert.equal(p.items[0].price,239.2);assert.equal(p.items[0].discount,59.8);
 for(const secret of ['private-coupon-id','processor-id','person@example.test'])assert.ok(!JSON.stringify(e.events()).includes(secret));
 const next=setup({storage:e.storage,active:true});assert.equal(next.a.purchase({...o,status:'confirmed',mpState:'approved'}),false);
});
test('manual transfer and deposit count confirmed only; free coupon covers one highest-value piece',()=>{
 const e=setup({active:true,kind:'registrado'});
 const lines=[item({qty:2,unitPrice:29900}),item({id:'gato',qty:1,unitPrice:19900})];
 const o=order({method:'transfer',items:lines,subtotal:49800,discount:29900,couponPct:100,shippingCost:12000,total:61800});
 assert.equal(e.a.purchase(o),false);assert.equal(e.a.purchase({...o,status:'expired'}),false);
 assert.equal(e.a.purchase({...o,status:'confirmed'}),true);
 const p=e.events().at(-1)[2];assert.equal(p.coupon,'GRATIS');assert.equal(p.buyer_kind,'registrado');assert.equal(p.value,498);
 assert.equal(p.items.filter(x=>x.price===0).reduce((n,x)=>n+x.quantity,0),1);
 assert.equal(p.items.reduce((n,x)=>n+Math.round(x.price*100)*x.quantity,0),49800);
 assert.equal(e.a.purchase({...o,id:'20203040-aaaa-4bbb-8ccc-0123456789ab',status:'shipped',method:'deposit'}),true);
});
test('rounding is exact for uneven prices; inconsistent or partial orders never report revenue',()=>{
 const e=setup({active:true});
 const lines=[item({unitPrice:29899,qty:3}),item({id:'gato',unitPrice:12999,qty:2})];const gross=115695,d=Math.round(gross*.3);
 const o=order({items:lines,subtotal:gross-d,discount:d,couponPct:30,shippingCost:15099,total:gross-d+15099,status:'confirmed',mpState:'approved'});
 assert.equal(e.a.purchase({...o,total:o.total+1}),false);assert.equal(e.a.purchase({...o,items:[]}),false);
 assert.equal(e.a.purchase(o),true);
 assert.equal(e.events().at(-1)[2].items.reduce((n,x)=>n+Math.round(x.price*100)*x.quantity,0),gross-d);
});
test('analytics failure and disabled storage are non-blocking',()=>{
 const e=setup({active:true});e.w.parent.gtag=()=>{throw Error('blocked')};assert.doesNotThrow(()=>e.a.purchase(order({status:'confirmed',mpState:'approved'})));assert.equal(e.a.entry(),false);
 const f=setup({active:true});f.w.localStorage={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.equal(f.a.purchase(order({status:'confirmed',mpState:'approved'})),true);assert.equal(f.a.purchase(order({status:'confirmed',mpState:'approved'})),false);
});
test('live HTML wires events to real actions and all inline JS parses',()=>{
 const h=readFileSync(new URL('../tienda/index.html','file://'+__filename),'utf8');
 for(const marker of ["shop-analytics.js?v=20261226local","window.ShopAnalytics?.entry()","window.ShopAnalytics?.viewItem(","window.ShopAnalytics?.beginCheckout(","window.ShopAnalytics?.quote('request'","window.ShopAnalytics?.quote('success'","window.ShopAnalytics?.quote('failure'","window.ShopAnalytics?.bonusOffered(","window.ShopAnalytics?.reserved(o)","if(approved)window.ShopAnalytics?.purchase(activeCardOrder)","if(paid)window.ShopAnalytics?.purchase(o)","rows.forEach(o=>window.ShopAnalytics?.purchase(o))"])assert.ok(h.includes(marker),marker);
 for(const [,script] of h.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)){if(!script.trim())continue;const result=spawnSync(process.execPath,['--check'],{input:script,encoding:'utf8'});assert.equal(result.status,0,result.stderr)}
});
