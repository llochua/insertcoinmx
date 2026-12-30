const albumBase='https://ynugqxbtszhsupadqdkz.supabase.co', albumKey='sb_publishable_3wyMm9dwLqSb9GiYTh245Q_9TukyCLK';
// Production card processing. Card data is tokenized by Mercado Pago.js; never log request or provider payload.
const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-icmx-identity','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const response = (body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const base=Deno.env.get('SUPABASE_URL')||'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const mp=Deno.env.get('MP_LIVE_ACCESS_TOKEN')||'';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const remoteId=/^[A-Za-z0-9_-]{8,100}$/;
type Obj=Record<string,any>;
async function jsonFetch(url:string,options:RequestInit){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(15000),redirect:'error'});
 let data:Obj|null=null;try{data=await r.json()}catch{}
 return {ok:r.ok,status:r.status,data};
}
async function rpc(uid:string,id:string,action:string,outcome:string|null=null,remote:string|null=null,source='lab'){
 const r=await jsonFetch(base+'/rest/v1/rpc/'+(source==='album'?'icmx_live_shop_buyer_mp':'icmx_live_shop_mp'),{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({p_user:uid,p_id:id,p_action:action,p_outcome:outcome,p_remote_id:remote})});
 if(!r.ok||!r.data)throw new Error('RPC');
 return r.data;
}
const mpHeaders=()=>({Authorization:'Bearer '+mp,'Content-Type':'application/json'});
const cents=(v:unknown)=>typeof v==='string'&&/^\d+\.\d{2}$/.test(v)?Math.round(Number(v)*100):null;
// Bank verification (3DS). Off until Mercado Pago's challenge page opens inside the shop: it answered 403 on 27 Dec 2026.
const bankCheck=false;
const cardTypes=['credit_card','debit_card','prepaid_card'];
function classify(o:Obj,order:Obj){
 const payment=o.transactions?.payments?.[0], expected=order.total??order.subtotal;
 if(o.external_reference!==order.id||o.country_code!=='MEX'||o.currency!=='MXN'||cents(o.total_amount)!==expected||!remoteId.test(o.id||'')||o.transactions?.payments?.length!==1||cents(payment?.amount)!==expected||!cardTypes.includes(payment?.payment_method?.type))return {outcome:'review',id:null};
 if(o.status==='processed'&&o.status_detail==='accredited'&&payment.status==='processed'&&payment.status_detail==='accredited'&&cents(o.total_paid_amount)===expected&&cents(payment.paid_amount)===expected)return {outcome:'approved',id:o.id};
 if(['failed','canceled','cancelled','expired'].includes(o.status)&&['failed','canceled','cancelled','expired'].includes(payment.status))return {outcome:'rejected',id:o.id};
 return {outcome:'review',id:o.id};
}
// The bank asks the buyer to confirm (3DS): only a Mercado Pago page may be shown.
function challengeUrl(o:Obj){
 const p=o.transactions?.payments?.[0];
 if(o.status!=='action_required'||p?.status_detail!=='pending_challenge')return null;
 try{const u=new URL(p.payment_method.transaction_security.url);return u.protocol==='https:'&&/(^|\.)mercadopago\.com(\.[a-z]{2})?$/.test(u.hostname)?u.href:null}catch{return null}
}
async function reconcile(uid:string,o:Obj,source:string):Promise<{o:Obj,challenge:string|null}>{
 let challenge:string|null=null;
 try{
  let id=o.mpOrderId;
  if(!id){
   const begin=new Date(Math.max(o.createdAt-60000,Date.now()-29*86400000)).toISOString();
   const query=new URLSearchParams({external_reference:o.id,begin_date:begin,end_date:new Date().toISOString()});
   const found=await jsonFetch('https://api.mercadopago.com/v1/orders?'+query,{headers:mpHeaders()});
   const rows=found.data?.data??found.data?.results??found.data?.orders??[];
   if(found.ok&&Array.isArray(rows)){
    const matches=rows.filter((x:Obj)=>x.external_reference===o.id&&remoteId.test(x.id||''));
    if(matches.length===1)id=matches[0].id;
   }
  }
  if(id&&remoteId.test(id)){
   const found=await jsonFetch('https://api.mercadopago.com/v1/orders/'+encodeURIComponent(id),{headers:mpHeaders()});
   if(found.ok&&found.data){const c=classify(found.data,o);o=await rpc(uid,o.id,'result',c.outcome,c.id,source);if(o.status==='pending'&&c.id)challenge=challengeUrl(found.data)}
  }
 }catch{/* Keep reservation and show unresolved state. */}
 return {o,challenge};
}
async function serviceRpc(name:string,body:Obj){
 const r=await jsonFetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok||!r.data)throw new Error('RPC');
 return r.data;
}
// Scheduled check: no buyer data in or out; the claim limits how often each order is asked.
async function reconcileDue(){
 const due=await serviceRpc('icmx_live_shop_card_claim',{p_limit:10});let checked=0;
 for(const x of Array.isArray(due)?due:[]){try{const o=await rpc(x.user,x.id,'status',null,null,'album');if(o.status==='pending'&&o.mpState){await reconcile(x.user,o,'album');checked++}}catch{/* next run retries */}}
 return checked;
}
// Buyer data the shop already collects, so Mercado Pago can tell real purchases from fraud.
const cut=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max).trim():'';
const filled=(x:Obj)=>Object.fromEntries(Object.entries(x).filter(([,v])=>v!==''));
function buyerDetails(order:Obj,amount:string){
 const d=order.delivery??{}, words=cut(d.name,60).split(/\s+/).filter(Boolean), digits=cut(d.phone,30).replace(/\D/g,'').slice(-10);
 const payer:Obj=filled({first_name:words[0]??'',last_name:words.slice(1).join(' ')});
 if(digits.length===10)payer.phone={area_code:digits.slice(0,3),number:digits.slice(3)};
 const address=filled({zip_code:cut(d.postalCode,20),street_name:cut(d.street,100),street_number:cut(d.number,10),state:cut(d.state,50),city:cut(d.city,40),complement:cut(d.interior,60)});
 if(Object.keys(address).length)payer.address=address;
 const shirts=(Array.isArray(order.items)?order.items:[]).map((x:Obj)=>`${x.name} ${x.size} x${x.qty}`).join(', ');
 // One line for the exact charge: discounts and shipping are already inside the total.
 return {payer,description:'Playeras Insert Coin MX',items:[{title:cut('Pedido Insert Coin MX: '+shirts,256),unit_price:amount,quantity:1}]};
}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return response({message:'Método no permitido'},405);
 if(base!=='https://ncsloozpsjhflujpwqoi.supabase.co'||!service||!mp)return response({message:'Configuración de la tienda incompleta'},503);
 const raw=await req.text();if(raw.length>6000)return response({message:'Solicitud inválida'},400);
 let b:Obj;try{b=JSON.parse(raw)}catch{return response({message:'Solicitud inválida'},400)}
 if(b?.action==='reconcile'){try{return response({checked:await reconcileDue()})}catch{return response({message:'Revisión no disponible'},503)}}
 const auth=req.headers.get('Authorization')||'';
 if(!/^Bearer [\w.-]+$/.test(auth))return response({message:'Inicia sesión en la tienda'},401);
 try{
  const source=req.headers.get('x-icmx-identity')==='album'?'album':'lab';
  const user=await jsonFetch((source==='album'?albumBase:base)+'/auth/v1/user',{headers:{apikey:source==='album'?albumKey:service,Authorization:auth}});
  if(!user.ok||!user.data?.id||!uuid.test(user.data.id))return response({message:'Sesión inválida'},401);
   const guest=source==='album'&&user.data.is_anonymous===true;
   if(guest){const allowed=await jsonFetch(albumBase+'/rest/v1/rpc/icmx_shop_buyer_kind',{method:'POST',headers:{apikey:albumKey,Authorization:auth,'Content-Type':'application/json'},body:'{}'});if(!allowed.ok||String(allowed.data)!=='guest')return response({message:'Sesión de invitado inválida'},401)}
   else if(!user.data.email_confirmed_at||user.data.is_anonymous===true||(source==='album'&&user.data.user_metadata?.icmx_guest_upgrade===true&&user.data.user_metadata?.icmx_guest_password_set!==true))return response({message:'Sesión inválida'},401);
  const uid=user.data.id;
  if(b?.action==='pay'&&source!=='album')return response({message:'Compra disponible solo con cuenta del álbum.'},403);
  if(!b||!uuid.test(b.orderId||'')||!['pay','status'].includes(b.action))return response({message:'Solicitud inválida'},400);
  let o:Obj;try{o=await rpc(uid,b.orderId,'status',null,null,source)}catch{return response({message:'Pedido de tarjeta de la tienda no disponible'},403)}
  const orderPayerEmail=(order:Obj)=>guest?order.delivery?.email:user.data?.email;
   const validEmail=(email:unknown):email is string=>typeof email==='string'&&email.length<=254&&/^\S+@\S+\.\S+$/.test(email);
   const publicOrder=(order:Obj,challenge:string|null=null)=>({...(challenge?{challengeUrl:challenge}:{}),...(guest&&order.status==='pending'&&!order.mpState&&validEmail(orderPayerEmail(order))?{payerEmail:orderPayerEmail(order)}:{}),id:order.id,status:order.status,mpState:order.mpState,mpOrderId:order.mpOrderId,subtotal:order.subtotal,discount:order.discount??0,couponPct:order.couponPct??null,shippingCost:order.shippingCost??0,total:order.total??order.subtotal});
  if(o.status!=='pending')return response(publicOrder(o));
  if(b.action==='pay'&&!o.mpState){
   // Restrict LAB to card-only, single installment, test holder/card checks at SDK side.
   if(typeof b.token!=='string'||! /^[A-Za-z0-9_-]{10,200}$/.test(b.token)||typeof b.methodId!=='string'||! /^[a-z0-9_]{2,32}$/.test(b.methodId)||!cardTypes.includes(b.type)||b.installments!==1||!validEmail(orderPayerEmail(o)))return response({message:'Datos de tarjeta  inválidos'},400);
   // Refuse all payments if this LAB credential no longer belongs to a Mexican test account.
   const account=await jsonFetch('https://api.mercadolibre.com/users/me',{headers:mpHeaders()});
   if(!account.ok||account.data?.site_id!=='MLM'||!Array.isArray(account.data?.tags)||account.data.tags.includes('test_user'))return response({message:'Mercado Pago no está configurado como cuenta mexicana de producción. No se envió ningún pago.'},503);
   o=await rpc(uid,b.orderId,'start',null,null,source);
   if(o.canSubmit){
    const amount=((o.total??o.subtotal)/100).toFixed(2);let challenge:string|null=null;
    try{
     const email=orderPayerEmail(o), extra=buyerDetails(o,amount);
     const basic={type:'online',processing_mode:'automatic',external_reference:o.id,total_amount:amount,payer:{email},transactions:{payments:[{amount,payment_method:{id:b.methodId,type:b.type,token:b.token,...(b.type==='prepaid_card'?{}:{installments:1})}}]}};
     const security=bankCheck?{capture_mode:'automatic_async',config:{online:{transaction_security:{validation:'on_fraud_risk',liability_shift:'required'}}}}:{};
     const device=typeof b.deviceId==='string'&&/^[\w.:-]{8,200}$/.test(b.deviceId)?{'X-meli-session-id':b.deviceId}:{};
     const send=(key:string,body:Obj)=>jsonFetch('https://api.mercadopago.com/v1/orders',{method:'POST',headers:{...mpHeaders(),...device,'X-Idempotency-Key':key},body:JSON.stringify(body)});
     let result=await send(o.id,{...basic,...security,...extra,payer:{...extra.payer,email}});
     // 400 with a field error means no order was created: retry once with the minimum fields.
     const fieldErrors=['unsupported_properties','required_properties','minimum_properties','property_type','property_value','invalid_properties','minimum_items','maximum_items'];
     if(result.status===400&&Array.isArray(result.data?.errors)&&result.data.errors.length&&result.data.errors.every((e:Obj)=>fieldErrors.includes(e?.code)))result=await send(o.id+'-min',basic);
     // A declined card answers 402 with the order inside `data`.
     const created=result.ok?result.data:result.status===402?result.data?.data:null;
     if(created){const c=classify(created,o);o=await rpc(uid,o.id,'result',c.outcome,c.id,source);if(o.status==='pending'&&c.id)challenge=challengeUrl(created)}
     // Request refused: Mercado Pago created no order, so nothing can be charged.
     else if(result.status===400&&Array.isArray(result.data?.errors)&&!result.data?.data?.id)o=await serviceRpc('icmx_live_shop_card_not_sent',{p_user:uid,p_id:o.id});
     else{o=await rpc(uid,o.id,'result','review',null,source)}
    }catch{try{o=await rpc(uid,o.id,'result','review',null,source)}catch{}}
    return response(publicOrder(o,challenge));
   }
  }
  // Reconcile server-to-server; never repeat a charge after an uncertain outcome.
  let challenge:string|null=null;
  if(o.mpState)({o,challenge}=await reconcile(uid,o,source));
  return response(publicOrder(o,challenge));
 }catch{return response({message:'No se pudo verificar el resultado. Consulta el pedido antes de reintentar.'},503)}
});

