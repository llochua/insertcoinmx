/* Insert Coin MX · GA4 tienda. No envío de contacto, domicilio, credenciales ni datos de tarjeta. */
(function(root, factory){
  if(typeof module==='object'&&module.exports)module.exports=factory;
  else root.ShopAnalytics=factory(root);
})(typeof window!=='undefined'?window:globalThis,function(w){
  'use strict';
  const measurement='G-1PZ5B99JMH', page='https://insertcoinmx.com/tienda/';
  const sizes=new Set(['S','M','L','XL']), methods=new Set(['card','transfer','deposit']);
  const coupons={20:'BONUS20',30:'BONUS30',40:'BONUS40',100:'GRATIS'};
  const money=n=>Math.round(n)/100;
  const cents=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000;
  const isId=x=>typeof x==='string'&&/^[a-z0-9_-]{1,80}$/i.test(x);
  const orderId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
  const own=new Set();
  let entered=false, initialized=false, observing=false, bonusShown=new Set();
  let parentView=null, host=null, supported=false;
  try{
    const l=w.location, canonical=['insertcoinmx.com','www.insertcoinmx.com'].includes(l.hostname), github=l.hostname==='llochua.github.io';
    const path=canonical?'/tienda/':github?'/insertcoinmx/tienda/':'';
    supported=l.protocol==='https:'&&!!path&&(l.pathname===path||l.pathname===path+'index.html');
    if(supported&&w.parent!==w){
      host=w.parent;
      const p=host.location, album=canonical?['/','/index.html']:['/insertcoinmx/','/insertcoinmx/index.html'];
      supported=p.origin===l.origin&&album.includes(p.pathname)&&w.frameElement?.id==='tiendaFrame';
      if(supported)parentView=host.document.getElementById('tienda');
      supported=!!parentView&&supported;
    }
  }catch{supported=false}
  const visible=()=>supported&&(!host||parentView?.classList.contains('on')===true);
  const referrer=()=>{try{return w.document.referrer?new URL(w.document.referrer).origin+'/':''}catch{return ''}};
  function target(){
    if(!visible())return null;
    if(host)return typeof host.gtag==='function'?host:null;
    if(!initialized){
      if(typeof w.gtag!=='function'){
        w.dataLayer=w.dataLayer||[];
        w.gtag=function(){w.dataLayer.push(arguments)};
        const s=w.document.createElement('script');s.async=true;
        s.src='https://www.googletagmanager.com/gtag/js?id='+measurement;
        w.document.head.appendChild(s);
      }
      w.gtag('js',new Date());
      w.gtag('config',measurement,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:page,page_referrer:referrer()});
      initialized=true;
    }
    return w;
  }
  function emit(event,params={}){
    if(visible())try{w.ShopMeta?.track(event,params)}catch{}
    try{const t=target();if(!t)return false;
      const kind=w.ShopStore?.analyticsBuyerKind?.(),buyer_kind=['invitado','registrado','sin_sesion'].includes(kind)?kind:'sin_sesion';
      t.gtag('event',event,{...params,buyer_kind,send_to:measurement,page_location:page,page_referrer:referrer(),page_title:'Tienda · Insert Coin MX'});return true;
    }catch{return false}
  }
  function entry(){
    if(!visible()){entered=false;return false}
    if(entered)return true;
    if(!emit('tienda_entrada',{entrada:host?'album':'directa'}))return false;
    entered=true;
    // The embedded album already sends one virtual page_view on go('tienda').
    if(!host)emit('page_view');
    return true;
  }
  function observe(){
    try{
      if(supported&&host&&!observing&&typeof w.MutationObserver==='function'){
        observing=true;new w.MutationObserver(()=>entry()).observe(parentView,{attributes:true,attributeFilter:['class']});
      }
      entry();
    }catch{}
  }
  // Items come only from the published catalog or the server-owned order snapshot.
  function clean(lines){
    if(!Array.isArray(lines)||!lines.length||lines.length>116)return null;
    const a=[];let count=0;
    for(const x of lines){
      if(!isId(x?.id)||!cents(x.unitPrice)||!Number.isSafeInteger(x.qty)||x.qty<1||x.qty>100||(x.size!=null&&!sizes.has(x.size)))return null;
      const name=typeof x.name==='string'&&x.name.trim()?x.name.trim().slice(0,100):x.id;
      a.push({id:x.id,name,size:x.size||null,qty:x.qty,unitPrice:x.unitPrice});count+=x.qty;
    }
    return count<=200?a:null;
  }
  function basket(lines,discount=0,pct=0){
    const a=clean(lines);if(!a)return null;
    const gross=a.reduce((n,x)=>n+x.qty*x.unitPrice,0);
    if(!cents(gross)||!cents(discount)||discount>gross||(discount&&!Object.hasOwn(coupons,pct)))return null;
    // Server rounds the discount at order level. Allocate integer cents across pieces so item revenue equals value exactly.
    const pieces=a.flatMap(x=>Array.from({length:x.qty},()=>({...x,qty:1})));
    let freeIndex=-1;
    if(pct===100&&discount>0){
      freeIndex=pieces.findIndex(x=>x.unitPrice===discount);
      if(freeIndex<0||discount!==Math.max(...pieces.map(x=>x.unitPrice)))return null;
    }
    let cumulative=0, allocated=0;const map=new Map();
    pieces.forEach((x,i)=>{
      cumulative+=x.unitPrice;
      const newTotal=discount&&pct!==100?Math.floor(discount*cumulative/gross):0;
      const cut=pct===100?(i===freeIndex?discount:0):newTotal-allocated;
      allocated=newTotal;
      const net=x.unitPrice-cut,k=JSON.stringify([x.id,x.size,net,cut]);
      const item=map.get(k)||{item_id:x.id,item_name:x.name,item_category:'Playeras',...(x.size?{item_variant:x.size}:{}),price:money(net),quantity:0,...(cut?{discount:money(cut),coupon:coupons[pct]}:{})};
      item.quantity++;map.set(k,item);
    });
    if([...map.values()].reduce((n,x)=>n+Math.round(x.price*100)*x.quantity,0)!==gross-discount)return null;
    return {currency:'MXN',value:money(gross-discount),items:[...map.values()],...(discount?{coupon:coupons[pct]}:{})};
  }
  function safeCall(fn){try{return fn()}catch{return false}}
  function cartEvent(event,lines){return safeCall(()=>{const p=basket(lines);return p?emit(event,p):false})}
  function beginCheckout(lines){bonusShown=new Set();return cartEvent('begin_checkout',lines)}
  function quote(stage,lines,rates){
    return safeCall(()=>{
      const p=basket(lines);if(!p)return false;
      if(stage==='request')return emit('shipping_quote_request',p);
      if(stage==='failure')return emit('shipping_quote_failed',p);
      if(stage!=='success'||!Array.isArray(rates))return false;
      const costs=rates.map(r=>r?.cost).filter(cents);if(!costs.length)return false;
      return emit('shipping_quote_success',{...p,rate_count:costs.length,min_shipping_cost:money(Math.min(...costs))});
    });
  }
  function shippingSelected(lines,cost,tier='paqueteria'){return safeCall(()=>{const p=basket(lines);return p&&cents(cost)?emit('add_shipping_info',{...p,shipping_tier:tier,shipping:money(cost)}):false})}
  function bonusOffered(lines,pct,cut){
    return safeCall(()=>{
      if(!Object.hasOwn(coupons,pct)||!cents(cut)||!cut)return false;
      const p=basket(lines,cut,pct),k=pct+':'+cut;if(!p||bonusShown.has(k))return false;
      const sent=emit('bonus_seen_checkout',{...p,discount_value:money(cut),bonus_pct:pct});
      if(sent)bonusShown.add(k);return sent;
    });
  }
  function payment(lines,method,cut=0,pct=0){return safeCall(()=>{const p=basket(lines,cut,pct);return p&&methods.has(method)?emit('add_payment_info',{...p,payment_type:method}):false})}
  function orderPayload(o){
    if(!orderId(o?.id)||!methods.has(o.method)||!cents(o.subtotal)||!cents(o.discount??0)||!cents(o.shippingCost??0))return null;
    const d=o.discount??0,pct=o.couponPct??0,p=basket(o.items,d,pct);
    if(!p||Math.round(p.value*100)!==o.subtotal||(o.total!=null&&o.total!==o.subtotal+(o.shippingCost??0)))return null;
    return {...p,shipping:money(o.shippingCost??0),payment_type:o.method};
  }
  function once(kind,id,event,params){
    const key='icmx.ga4.'+kind+'.v1:'+id;
    if(own.has(key))return false;
    try{if(w.localStorage.getItem(key)==='1'){own.add(key);return false}}catch{}
    if(!emit(event,params))return false;
    own.add(key);try{w.localStorage.setItem(key,'1')}catch{}
    return true;
  }
  function reserved(o){
    return safeCall(()=>{
      if(!['pending','confirmed','shipped'].includes(o?.status))return false;
      const p=orderPayload(o);if(!p)return false;
      const sent=once('reserved',o.id,'order_reserved',p);
      if((o.discount??0)>0&&Object.hasOwn(coupons,o.couponPct))
        once('bonus',o.id,'bonus_applied',{...p,discount_value:money(o.discount),bonus_pct:o.couponPct});
      return sent;
    });
  }
  function purchase(o){
    return safeCall(()=>{
      if(!['confirmed','shipped'].includes(o?.status)||(o.method==='card'&&o.mpState!=='approved'))return false;
      const p=orderPayload(o);if(!p)return false;
      return once('purchase',o.id,'purchase',{...p,transaction_id:o.id});
    });
  }
  return Object.freeze({entry,observe,viewItem:lines=>cartEvent('view_item',lines),addToCart:lines=>cartEvent('add_to_cart',lines),removeFromCart:lines=>cartEvent('remove_from_cart',lines),viewCart:lines=>cartEvent('view_cart',lines),beginCheckout,quote,shippingSelected,bonusOffered,payment,reserved,purchase});
});
