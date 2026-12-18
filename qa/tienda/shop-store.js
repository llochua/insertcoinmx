'use strict';
(function(g){
 if(g.ShopConfig?.mode!=='local')return; // only explicit local QA fixtures
 const C=g.ShopCore, DB='icmx-shop-lab-v3', KEY='state';
 // Test-only, separate from all album storage. A single read/write transaction
 // serializes stock changes across tabs on this origin.
 let current;
 const db=()=>current||=(new Promise((resolve,reject)=>{
   const req=indexedDB.open(DB,1);
   req.onupgradeneeded=()=>req.result.createObjectStore('shop');
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>{current=null;reject(req.error)};
   req.onblocked=()=>{current=null;reject(new Error('Cierra otras pestañas de LAB e intenta de nuevo.'))};
 }));
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(DB):null;
 const listeners=new Set();
 if(channel)channel.onmessage=()=>listeners.forEach(fn=>fn());
 async function transaction(fn,notify=false){
   const d=await db();
   return new Promise((resolve,reject)=>{
     const tx=d.transaction('shop','readwrite'), store=tx.objectStore('shop'), req=store.get(KEY);
     let result,err;
     req.onsuccess=()=>{try{const st=req.result||C.seed();C.expire(st);result=fn(st);store.put(st,KEY)}catch(e){err=e;tx.abort()}};
     tx.oncomplete=()=>{if(notify){channel?.postMessage('change');listeners.forEach(fn=>fn())}resolve(result)};
     tx.onabort=()=>reject(err||tx.error||new Error('No se pudo guardar'));
     tx.onerror=()=>reject(err||tx.error);
   });
 }
 g.ShopStore={
   mode:'local',
   getCatalog:()=>transaction(st=>C.catalog(st)),
   getAdmin:()=>transaction(st=>({products:C.catalog(st,true),orders:st.orders})),
   place:input=>transaction(st=>C.place(st,input),true),
   saveProduct:input=>transaction(st=>C.saveProduct(st,input),true),
   transition:(id,status)=>transaction(st=>C.transition(st,id,status),true),
   subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},
   reset:async()=>{const d=await db();await new Promise((res,rej)=>{const t=d.transaction('shop','readwrite');t.objectStore('shop').delete(KEY);t.oncomplete=res;t.onabort=()=>rej(t.error)});channel?.postMessage('change');listeners.forEach(fn=>fn())}
 };
})(globalThis);
