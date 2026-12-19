'use strict';
(function(g){
 const sizes=['S','M','L','XL'], methods=['card','transfer','deposit'];
 const fail=m=>{throw new Error(m)};
 const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 function seed(){
   return {products:g.ShopSeed.data.map(([id,name,...counts])=>({id,name,price:29900,offerPrice:null,active:true,mockup:g.ShopSeed.mockups.includes(id)?'mockups/'+id+'.webp':null,onHand:Object.fromEntries(sizes.map((s,i)=>[s,counts[i]])),reserved:Object.fromEntries(sizes.map(s=>[s,0]))})),orders:[]};
 }
 const find=(state,id)=>state.products.find(p=>p.id===id)||fail('Diseño no disponible');
 const effectivePrice=p=>p.offerPrice??p.price;
 function catalog(state,admin=false){
   return state.products.filter(p=>admin||p.active).map(p=>({...p,offerPrice:p.offerPrice??null,effectivePrice:effectivePrice(p),stock:Object.fromEntries(sizes.map(s=>[s,p.onHand[s]-p.reserved[s]]))}));
 }
 function expire(st,now=Date.now()){
   for(const o of st.orders)if(o.status==='pending'&&o.expiresAt<=now){
     for(const x of o.items)find(st,x.id).reserved[x.size]-=x.qty;
     o.status='expired';o.updatedAt=now;
   }
 }
 function normalize(input){
   if(!Array.isArray(input)||!input.length||input.length>116)fail('Carrito inválido');
   const result=new Map();
   for(const x of input){
     if(!x||typeof x.id!=='string'||!sizes.includes(x.size)||!integer(x.qty,1,99))fail('Cantidad o talla inválida');
     const k=x.id+'|'+x.size, n=(result.get(k)?.qty||0)+x.qty;
     if(n>99)fail('Cantidad inválida');
     result.set(k,{id:x.id,size:x.size,qty:n});
   }
   return [...result.values()].sort((a,b)=>(a.id+'|'+a.size).localeCompare(b.id+'|'+b.size));
 }
 function place(st,{requestId,method,items,expectedSubtotal},now=Date.now()){
   expire(st,now);
   if(typeof requestId!=='string'||!/^[0-9a-f-]{36}$/i.test(requestId)||!methods.includes(method)||!integer(expectedSubtotal,1,100000000))fail('Pedido inválido');
   const normalized=normalize(items);
   const fingerprint=JSON.stringify([method,normalized,expectedSubtotal]);
   const prev=st.orders.find(o=>o.id===requestId);
   if(prev){if(prev.fingerprint!==fingerprint)fail('Identificador ya utilizado');return prev}
   const lines=normalized.map(x=>{
     const p=find(st,x.id);
     if(!p.active||p.onHand[x.size]-p.reserved[x.size]<x.qty)fail('Inventario cambió: revisa tu carrito.');
     return {...x,name:p.name,unitPrice:effectivePrice(p)};
   });
   const subtotal=lines.reduce((t,x)=>t+x.qty*x.unitPrice,0);
   if(subtotal!==expectedSubtotal)fail('El precio cambió: revisa tu carrito.');
   for(const x of lines)find(st,x.id).reserved[x.size]+=x.qty;
   const o={id:requestId,fingerprint,method,items:lines,subtotal,status:'pending',createdAt:now,updatedAt:now,expiresAt:now+(method==='card'?15*60*1000:24*60*60*1000)};
   st.orders.unshift(o);return o;
 }
 function saveProduct(st,{id,price,offerPrice=null,active,onHand},now=Date.now()){
   expire(st,now);const p=find(st,id);
   if(!integer(price,100,10000000)||typeof active!=='boolean'||!onHand)fail('Precio o estado inválido');
   if(offerPrice!==null&&!integer(offerPrice,100,price-1))fail('La oferta debe ser menor al precio normal y de al menos $1 MXN.');
   for(const s of sizes)if(!integer(onHand[s],p.reserved[s],999))fail('La talla '+s+' no puede quedar por debajo de '+p.reserved[s]+' reservadas.');
   p.price=price;p.offerPrice=offerPrice;p.active=active;p.onHand={...onHand};return p;
 }
 function transition(st,id,status,now=Date.now()){
   expire(st,now); const o=st.orders.find(o=>o.id===id)||fail('Pedido no encontrado');
   if(o.status===status)return o;
   if(o.status==='pending'&&['confirmed','cancelled'].includes(status)){
     for(const x of o.items){const p=find(st,x.id);p.reserved[x.size]-=x.qty;if(status==='confirmed')p.onHand[x.size]-=x.qty}
   }else if(!(o.status==='confirmed'&&status==='shipped'))fail('Cambio de estado no permitido');
   o.status=status;o.updatedAt=now;return o;
 }
 g.ShopCore={sizes,seed,effectivePrice,catalog,expire,place,saveProduct,transition};
})(globalThis);
