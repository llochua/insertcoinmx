// Máximo 5 playeras sin pagar por cuenta. PGlite y función simulada: sin red ni cobros.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{randomUUID:id}=require('node:crypto'),{stripTypeScriptTypes}=require('node:module');
const base=require('./bonus-gratis-base.cjs'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
(async()=>{const t=await base(),{one,query,exec}=t;try{
 for(const f of ['shop_live_local_delivery','shop_live_free_shipping_tbd','shop_live_free_local_only','shop_live_hold_limit','shop_live_hold_limit'])await exec(read('supabase/sql/'+f+'.sql'));
 const ship='{"quoteId":"qa","rateId":"qa","carrier":"QA"}',items=n=>JSON.stringify([{id:'qa',size:'M',qty:n}]);
 const place=(u,n,m='transfer',r=id())=>one('select public.icmx_live_shop_buyer_place($1,$2,$3,$4,$5,16000,$6,$7)',[u,r,m,items(n),29900*n,ship,t.delivery(500)]);
 const pct=(u,n)=>one('select public.icmx_live_shop_buyer_place_bonus_v25($1,$2,$3,$4,$5,16000,$6,$7,$8,20,$9)',[u,id(),'card',items(n),29900*n,ship,t.delivery(501),id(),Date.now()+864e5]);
 const free=(u,n)=>one('select public.icmx_live_shop_buyer_place_free($1,$2,$3,$4,$5,16000,$6,$7,$8,$9)',[u,id(),'card',items(n),29900*n,ship,t.delivery(502),id(),Date.now()+864e5]);
 const max=/Máximo 5 playeras por pedido/,held=/Puedes apartar hasta 5/,reserved=()=>one("select reserved from shop_live.inventory where product_id='qa' and size='M'");
 await exec("update shop_live.inventory set on_hand=200 where product_id='qa' and size='M'");
 let u=id(),r=id(),b=await reserved();
 for(const m of ['card','transfer','deposit'])await assert.rejects(place(u,6,m),max);await assert.rejects(pct(u,6),max);await assert.rejects(free(u,6),max);
 assert.equal(await reserved(),b,'un rechazo no aparta piezas');
 const three=await place(u,3,'transfer',r);assert.equal((await place(u,3,'transfer',r)).id,three.id,'reintento del mismo pedido');
 for(const f of [()=>place(u,3),()=>place(u,3,'card'),()=>pct(u,3),()=>free(u,3)])await assert.rejects(f(),held);
 await place(u,2);assert.equal(await reserved(),b+5);await place(id(),5);
 // Plazo de pago vencido, todavía en revisión: sigue contando (antes permitía apartar otra vez).
 u=id();const o=await place(u,5);await query("update shop_live.orders set expires_at=now()-interval '1 hour' where id=$1",[o.id]);await assert.rejects(place(u,1),held);
 await query("update shop_live.orders set expires_at=now()-interval '25 hours' where id=$1",[o.id]);await place(u,5);
 // Pagar o cancelar libera el cupo.
 u=id();let x=await place(u,5);await t.as(t.admin);await one("select public.icmx_live_shop_manual_review($1,'confirmed','REF1')",[x.id]);x=await place(u,5);
 await one('select public.icmx_live_shop_cancel_unpaid_manual($1,$2)',[u,x.id]);x=await place(u,5,'card');
 await one("select public.icmx_live_shop_buyer_mp($1,$2,'start',null,null)",[u,x.id]);await assert.rejects(place(u,1),held);
 assert.equal((await one("select public.icmx_live_shop_buyer_mp($1,$2,'result','approved','REMOTE123')",[u,x.id])).status,'confirmed');await place(u,5);
 // Función: mensajes que ve el comprador.
 let handler,dbError=null;const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s}),uid=id();
 const fetchMock=async url=>url.endsWith('/auth/v1/user')?json({id:uid,email_confirmed_at:'y'}):url.endsWith('buyer_place')&&dbError?json({message:dbError},400):json(true);
 vm.runInNewContext(stripTypeScriptTypes(read('supabase/functions/shop-live-shipping/index.ts')),{Deno:{env:{get:k=>k==='SUPABASE_URL'?'https://ncsloozpsjhflujpwqoi.supabase.co':'x'},serve:f=>handler=f},fetch:fetchMock,Response,Request,AbortSignal,URLSearchParams,crypto,TextEncoder,TextDecoder,Date,JSON,Math,RegExp,Error,Number,Array,Map,btoa,atob,Uint8Array,setTimeout,encodeURIComponent,console});
 const send=async x=>{const r=await handler(new Request('https://x.test',{method:'POST',headers:{Authorization:'Bearer t','x-icmx-identity':'album'},body:JSON.stringify(x)}));return {s:r.status,d:await r.json()}};
 const body=n=>({items:JSON.parse(items(n)),expectedSubtotal:29900*n,delivery:{name:'QA sintética',email:'qa@example.test',phone:'5555555555',street:'Prueba',number:'1',postalCode:'78000',reference:'QA',state:'San Luis Potosí',city:'San Luis Potosí',colony:'Centro'}});
 let q=await send({...body(6),action:'quote'});assert.equal(q.s,400);assert.match(q.d.message,max);q=await send({...body(5),action:'quote'});assert.equal(q.s,200);
 dbError='Puedes apartar hasta 5 playeras sin pagar. Paga o cancela tu pedido pendiente.';const p=await send({...body(5),action:'place',ticket:q.d.ticket,rateId:'local',method:'transfer',requestId:id()});assert.equal(p.s,409);assert.equal(p.d.message,dbError);
 console.log('PASS límite: 5 por cuenta en tarjeta, transferencia, depósito y cartas; reintento, vencimiento, pago, cancelación y mensajes.');
}finally{await t.db.close()}})().catch(e=>{console.error(e);process.exit(1)});
