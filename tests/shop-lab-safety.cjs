const fs=require('node:fs'), vm=require('node:vm'),assert=require('node:assert/strict');
const scriptBlocks=html=>Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),x=>x[1]);
for(const route of ['sandbox','venta'])for(const page of ['index','admin']){
 const html=fs.readFileSync('dist/'+route+'/'+page+'.html','utf8');
 for(const [i,code] of scriptBlocks(html).entries())new vm.Script(code,{filename:route+'/'+page+'/'+i});
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
(async()=>{
 for(const route of ['sandbox','venta']){
  const html=fs.readFileSync('dist/'+route+'/index.html','utf8');
  const core=html.slice(html.indexOf('let placing=false,requestId=null'),html.indexOf(route==='sandbox'?'function openCart(){':'const manualKey='));
  const p={id:'test',stock:{M:2},price:29900};
  let list=[p],placed=0,render=0,notices=[],clear=0,gate=deferred(),auth=deferred(),pending=false;
  const btn={disabled:false,isConnected:true},radio={disabled:false},dialog={open:true,querySelectorAll:()=>[radio]};
  const ctx=vm.createContext({cart:{'test|M':2},PRODUCTS:[p],byId:{test:p},salePrice:p=>p.price,
   loginBusy:false,quoteBusy:false,cartStep:'cart',selectedPayment:'transfer',detail:null,shippingEnabled:false,
   ShopStore:{mode:'remote',hasSession:()=>true,ensureAlbumSession:()=>auth.promise,salesStatus:async()=>true,getCatalog:async()=>list,place:async()=>{placed++;return gate.promise}},
   ShopConfig:{mpPublicKey:'test'},$:id=>id==='placeTestOrder'?btn:id==='cartDialog'?dialog:{open:false},
   cartItems:()=>Object.entries(ctx.cart).flatMap(([key,n])=>ctx.byId[key.split('|')[0]]?[{key,n,p:ctx.byId[key.split('|')[0]]}]:[]),
   checkoutItems:()=>[],subtotal:()=>29900, crypto:{randomUUID:()=> 'order-id'}, clearQuote:()=>clear++,updateCart(){},renderCart:()=>render++,showToast:s=>notices.push(s),cartError:s=>notices.push(s),
   deliveryData:{},cartScreen(){},resultMarkup(){},rememberManual(){},manualResult(){},renderCheckoutLogin(){},renderDelivery(){},renderCardPayment(){}
  });
  vm.runInContext(core,ctx);
  // Stock loss and price changes must invalidate previously quoted totals.
  await vm.runInContext('refreshCatalog()',ctx);assert.equal(clear,0);
  list=[{...p,stock:{M:1}}];assert.equal(await vm.runInContext('refreshCatalog()',ctx),true);assert.equal(ctx.cart['test|M'],1);assert.ok(vm.runInContext('cartInventoryNotice',ctx));assert.equal(clear,1);
  dialog.open=false;list=[{...p,stock:{M:0}}];assert.equal(await vm.runInContext('refreshCatalog()',ctx),true);assert.equal(Object.keys(ctx.cart).length,0);assert.equal(notices.length,1);
  // A slower stale read must not override the latest catalog.
  const old=deferred();ctx.ShopStore.getCatalog=()=>old.promise;
  const stale=vm.runInContext('refreshCatalog()',ctx);ctx.ShopStore.getCatalog=async()=>[{...p,stock:{M:3}}];await vm.runInContext('refreshCatalog()',ctx);old.resolve([{...p,stock:{M:0}}]);await stale;assert.equal(ctx.byId.test.stock.M,3);
  ctx.cart={'test|M':1};dialog.open=true;const first=vm.runInContext('placeTestOrder()',ctx);const second=vm.runInContext('placeTestOrder()',ctx);await second;assert.equal(btn.disabled,true);assert.equal(radio.disabled,true);
  auth.resolve(true);await new Promise(r=>setImmediate(r));assert.equal(placed,1);gate.resolve({id:'order-id'});await first;assert.equal(vm.runInContext('placing',ctx),false);assert.equal(radio.disabled,false);assert.equal(Object.keys(ctx.cart).length,0);
  console.log('PASS '+route+': cart stock changes, quote invalidation, stale response, double submission');
 }
 console.log('PASS JavaScript syntax in all four pages');
})().catch(e=>{console.error(e);process.exit(1)});
