'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const meta=require('../content/shop-meta.js'),analytics=require('../content/shop-analytics.js');
const item={id:'nerv',name:'Nerv',size:'M',qty:2,unitPrice:29900,email:'private@example.test'};
const order=(o={})=>({id:'10203040-aaaa-4bbb-8ccc-0123456789ab',status:'confirmed',method:'transfer',subtotal:47840,discount:11960,couponPct:20,shippingCost:9900,total:57740,items:[item],delivery:{phone:'4441234567'},...o});
function setup({host='insertcoinmx.com',search='',hash='',storage=new Map()}={}){
  const scripts=[];
  const w={location:{hostname:host,protocol:'https:',origin:'https://'+host,pathname:'/tienda/',search,hash},gtag(){},
    document:{referrer:'',createElement:()=>({}),head:{appendChild:s=>scripts.push(s.src)}},
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}};
  w.parent=w;w.ShopMeta=meta(w);
  return {a:analytics(w),w,scripts,calls:()=>(w.fbq?.queue||[]).map(x=>[...x]),tracked:()=>(w.fbq?.queue||[]).map(x=>[...x]).filter(x=>x[0]==='trackSingle')};
}
test('embudo en orden, sin datos personales y sin lectura automática',()=>{
  const e=setup({search:'?utm_source=meta&fbclid=abc&igsh=x&mibextid=y&playera=nerv'});
  e.a.entry();e.a.viewItem([item]);e.a.addToCart([item]);e.a.beginCheckout([item]);e.a.payment([item],'card');e.a.reserved(order({status:'pending'}));e.a.purchase(order());
  assert.deepEqual(e.tracked().map(x=>x[2]),['PageView','ViewContent','AddToCart','InitiateCheckout','AddPaymentInfo','Purchase']);
  const p=e.tracked().at(-1);assert.equal(p[3].value,478.4);assert.equal(p[3].num_items,2);assert.equal(p[4].eventID,order().id);
  assert.deepEqual(e.calls()[0],['set','autoConfig',false,'1018631294885578']);
  assert.equal(e.scripts.filter(x=>x.includes('facebook')).length,1);
  for(const s of ['private@example.test','4441234567'])assert.ok(!JSON.stringify(e.calls()).includes(s));
});
test('la compra se envía una vez, también al recargar',()=>{
  const storage=new Map(),e=setup({storage});e.a.purchase(order());e.a.purchase(order());assert.equal(e.tracked().length,1);
  const r=setup({storage});r.a.purchase(order());assert.equal(r.tracked().length,0);
});
test('ni pago pendiente, ni tarjeta sin aprobar, ni Playera gratis cuentan como venta',()=>{
  const e=setup();e.a.purchase(order({status:'pending'}));e.a.purchase(order({method:'card',mpState:'rejected'}));
  e.a.purchase(order({subtotal:0,discount:29900,couponPct:100,total:9900,items:[{...item,qty:1}]}));
  assert.equal(e.tracked().length,0);
});
test('enlace privado, parámetro desconocido u otro dominio no cargan Meta',()=>{
  for(const o of [{hash:'#pedido=secreto'},{search:'?token=secreto'},{host:'localhost'}]){
    const e=setup(o);e.a.entry();e.a.viewItem([item]);e.a.purchase(order());
    assert.equal(e.w.fbq,undefined);assert.ok(!e.scripts.some(x=>x.includes('facebook')));
  }
});
