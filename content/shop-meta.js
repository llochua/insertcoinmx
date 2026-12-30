/* Insert Coin MX · Píxel de Meta, solo tienda. No envía contacto, domicilio, credenciales ni datos de tarjeta. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory;
  else root.ShopMeta=factory(root);
})(typeof window!=='undefined'?window:globalThis,function(w){
  'use strict';
  const PIXEL='1018631294885578';
  const names={view_item:'ViewContent',add_to_cart:'AddToCart',begin_checkout:'InitiateCheckout',add_payment_info:'AddPaymentInfo',purchase:'Purchase'};
  const safeParams=/^(utm_[a-z_]+|fbclid|gclid|igsh|igshid|mibextid|playera)$/;
  const sent=new Set();
  let ready=false;
  // Meta recibe la dirección completa: con un enlace privado (#pedido=…) o un parámetro desconocido no se carga.
  function cleanUrl(){
    const l=w.location;
    if(l.hash)return false;
    return [...new URLSearchParams(l.search||'').keys()].every(k=>safeParams.test(k));
  }
  function start(){
    if(ready)return true;
    if(!w.fbq){
      const f=w.fbq=function(){f.callMethod?f.callMethod.apply(f,arguments):f.queue.push(arguments)};
      w._fbq=f;f.push=f;f.loaded=true;f.version='2.0';f.queue=[];
      const s=w.document.createElement('script');s.async=true;
      s.src='https://connect.facebook.net/en_US/fbevents.js';
      w.document.head.appendChild(s);
    }
    w.fbq.disablePushState=true;
    w.fbq('set','autoConfig',false,PIXEL); // sin lectura automática de botones ni formularios
    w.fbq('init',PIXEL);
    return ready=true;
  }
  // ShopAnalytics llama aquí solo con la tienda visible y en el dominio oficial.
  function track(event,p={}){
    try{
      if(!cleanUrl())return false;
      if(event==='tienda_entrada'){if(!start())return false;w.fbq('trackSingle',PIXEL,'PageView');return true}
      const name=names[event];
      if(!name||!Array.isArray(p.items)||!p.items.length)return false;
      const data={currency:'MXN',value:p.value,content_type:'product',
        content_ids:[...new Set(p.items.map(x=>x.item_id))],
        contents:p.items.map(x=>({id:x.item_id,quantity:x.quantity,item_price:x.price})),
        num_items:p.items.reduce((n,x)=>n+x.quantity,0)};
      if(name!=='Purchase'){start();w.fbq('trackSingle',PIXEL,name,data);return true}
      // Un canje de Playera gratis no es venta: no debe enseñarle a Meta a buscar canjes.
      if(!(p.value>0)||!p.transaction_id)return false;
      const key='icmx.meta.purchase.v1:'+p.transaction_id;
      if(sent.has(key))return false;
      try{if(w.localStorage.getItem(key)==='1')return false}catch{}
      start();
      // La API de conversiones debe usar este mismo event_id para no contar doble.
      w.fbq('trackSingle',PIXEL,'Purchase',data,{eventID:p.transaction_id});
      sent.add(key);try{w.localStorage.setItem(key,'1')}catch{}
      return true;
    }catch{return false}
  }
  return Object.freeze({track});
});
