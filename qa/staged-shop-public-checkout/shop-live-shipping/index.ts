const albumBase='https://ynugqxbtszhsupadqdkz.supabase.co', albumKey='sb_publishable_3wyMm9dwLqSb9GiYTh245Q_9TukyCLK';
// Production quotes only. No shipment creation. Quote and placed order linked by an HMAC.
const base=Deno.env.get('SUPABASE_URL')||'', service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const sky='https://api-pro.skydropx.com';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-icmx-identity, x-icmx-order-link','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const encoder=new TextEncoder();
let cached:{token:string,expires:number}|null=null, inFlight:Promise<string>|null=null;
async function json(url:string,opt:RequestInit){let r=await fetch(url,{...opt,signal:AbortSignal.timeout(18000),redirect:'error'});let d:any=null;try{d=await r.json()}catch{}return {ok:r.ok,status:r.status,d}}
const spHeaders={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
async function token(){
 if(cached&&cached.expires>Date.now()+60000)return cached.token;
 if(!inFlight)inFlight=(async()=>{try{
 const client_id=Deno.env.get('SKYDROPX_LIVE_CLIENT_ID'),client_secret=Deno.env.get('SKYDROPX_LIVE_CLIENT_SECRET');if(!client_id||!client_secret)throw Error('Credenciales Skydropx no configuradas.');
 const r=await json(sky+'/api/v1/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id,client_secret})});
 if(!r.ok||typeof r.d?.access_token!=='string')throw Error('Skydropx no autorizó la conexión.');
 cached={token:r.d.access_token,expires:Date.now()+Math.min(7200,Number(r.d.expires_in)||7200)*1000};return cached.token;
 }finally{inFlight=null}})();return inFlight;
}
const txt=(v:any,n=100)=>typeof v==='string'?v.trim().slice(0,n):'';
function destination(x:any){if(!x||!/^\d{5}$/.test(x.postalCode||''))throw Error('Código postal inválido.');const d={postalCode:x.postalCode,city:txt(x.city),state:txt(x.state),colony:txt(x.colony)};if(!d.city||!d.state||!d.colony)throw Error('Completa estado, municipio y colonia.');return d}
function streetOnly(street:string,number:string):string{
 // Quita el número repetido al final de la calle. "Calle 5" con número 5 se conserva: ahí el número es el nombre.
 const s=street.trim(),n=number.trim(),head=s.slice(0,s.length-n.length);
 if(!n||s.toLowerCase().slice(-n.length)!==n.toLowerCase()||!/[\s,#.]$/.test(head))return s;
 const rest=head.replace(/(?:[\s,#]|(?:^|[\s,#])(?:n[uú]mero|n[uú]m|no)\.?(?=[\s,#]|$))+$/i,'').trim();
 const generic=/^(?:calle|c\.?|avenida|av\.?|ave\.?|calzada|calz\.?|boulevard|bulevar|blvd\.?|privada|priv\.?|cerrada|cda\.?|andador|and\.?|circuito|eje|carretera|carr\.?|km\.?|kil[oó]metro|retorno|prolongaci[oó]n|prol\.?|diagonal|pasaje|paseo|callej[oó]n|norte|sur|oriente|poniente|ote\.?|pte\.?|nte\.?)$/i;
 return !rest||rest.split(/\s+/).every((w:string)=>generic.test(w))?s:streetOnly(rest,n);
}
function delivery(x:any){
 const trim=(v:any)=>typeof v==='string'?v.trim():'';
 const d={...destination(x),name:trim(x.name),email:txt(x.email,254),phone:trim(x.phone).replace(/[^0-9]/g,'').replace(/^52(?=\d{10}$)/,''),street:x.streetNumberIsName==='1'||x.streetNumberIsName===true?trim(x.street):streetOnly(trim(x.street),trim(x.number)),streetNumberIsName:x.streetNumberIsName==='1'||x.streetNumberIsName===true,number:trim(x.number),interior:trim(x.interior),reference:trim(x.reference)};
 if(d.name.length<3||d.name.length>30)throw Error('Completa nombre de 3 a 30 caracteres.');
 if(!d.reference||d.reference.length>40)throw Error('Completa referencias de 1 a 40 caracteres.');
 if(!d.street||!d.number||[d.street,d.number,d.interior?'Int. '+d.interior:''].filter(Boolean).join(' ').length>45)throw Error('Completa calle y números: máximo 45 caracteres en total.');
 if(!/^\S+@\S+\.\S+$/.test(d.email)||!/^\d{10}$/.test(d.phone)||!/^[+()\d\s-]{10,30}$/.test(trim(x.phone)))throw Error('Completa correo y teléfono de entrega.');
 return d;
}
function cart(b:any){if(!Array.isArray(b.items)||b.items.length<1||b.items.length>116||!Number.isInteger(b.expectedSubtotal)||b.expectedSubtotal<100||b.expectedSubtotal>10000000)throw Error('Carrito inválido.');
 const map=new Map<string,any>();for(const x of b.items){if(!/^[a-z0-9_-]{1,64}$/.test(x?.id)||!['S','M','L','XL'].includes(x?.size)||!Number.isInteger(x?.qty)||x.qty<1||x.qty>20)throw Error('Carrito inválido.');const k=x.id+'|'+x.size,mapItem=map.get(k);map.set(k,{id:x.id,size:x.size,qty:x.qty+(mapItem?.qty??0)})}
 const items=[...map.values()].sort((a,b)=>(a.id+'|'+a.size).localeCompare(b.id+'|'+b.size));const count=items.reduce((n,x)=>n+x.qty,0);if(count<1||count>5)throw Error('Máximo 5 playeras por pedido.');return {items,count,subtotal:b.expectedSubtotal}}
function b64(s:Uint8Array){return btoa(String.fromCharCode(...s)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')}
function from64(s:string){return Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))}
async function key(){return crypto.subtle.importKey('raw',encoder.encode('ICMX-LIVE-SHIPPING-V1:'+service),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function sign(o:any){const data=b64(encoder.encode(JSON.stringify(o)));return data+'.'+b64(new Uint8Array(await crypto.subtle.sign('HMAC',await key(),encoder.encode(data))))}
async function verify(s:any){if(typeof s!=='string'||s.length>16000)throw Error('Cotización inválida.');const [d,h,...rest]=s.split('.');if(!d||!h||rest.length||!await crypto.subtle.verify('HMAC',await key(),from64(h),encoder.encode(d)))throw Error('Cotización inválida.');const x=JSON.parse(new TextDecoder().decode(from64(d)));if(x.expires<Date.now())throw Error('La cotización venció. Vuelve a cotizar.');return x}
// Entrega a convenir en San Luis Potosí capital, Villa de Pozos y Soledad: la tienda no cobra envío. Debe coincidir con shop_live.is_local_delivery.
async function verifiedPostal(d:any){const p=await json(base+'/rest/v1/rpc/icmx_live_shop_postal_match',{method:'POST',headers:spHeaders,body:JSON.stringify({p_cp:d.postalCode,p_city:d.city,p_state:d.state})});if(!p.ok)throw Error('No pudimos validar el domicilio. Intenta nuevamente.');if(p.d?.valid!==true)throw Error('El código postal, municipio y estado no coinciden. Corrige tu domicilio.');return p.d.local===true}
const localRate={rateId:'local',carrier:'Entrega local',service:'A convenir',cost:0,days:''};
const money=(s:any)=>typeof s==='string'&&/^\d+(?:\.\d{1,2})?$/.test(s)?Math.round(Number(s)*100):null;
function cleanRates(x:any){return (Array.isArray(x.rates)?x.rates:[]).filter((r:any)=>r.success===true&&r.currency_code==='MXN'&&uuid.test(r.id||'')&&money(r.total)!==null&&(money(r.total)??0)>0&&!r.office_delivery_only&&!r.requires_origin_verification).map((r:any)=>({rateId:r.id,carrier:txt(r.provider_display_name||r.provider_name),service:txt(r.provider_service_name),cost:money(r.total),days:txt(String(r.days??''),30)})).sort((a:any,b:any)=>a.cost-b.cost).slice(0,8)}
// Carta de descuento vigente: se pregunta al álbum con la sesión del propio jugador, nunca se confía en el navegador.
async function albumBonus(auth:string){const r=await json(albumBase+'/rest/v1/rpc/icmx_my_bonus',{method:'POST',headers:{apikey:albumKey,Authorization:auth,'Content-Type':'application/json'},body:'{}'});const b=r.ok?r.d:null;return b&&uuid.test(b.id||'')&&[20,30,40].includes(b.pct)&&Number(b.expiresAt)>Date.now()?{id:b.id,pct:b.pct,expiresAt:Number(b.expiresAt)}:null}
// Carta «Playera gratis»: cubre una pieza a elegir. También se verifica con la sesión del jugador.
async function albumFree(auth:string){try{const r=await json(albumBase+'/rest/v1/rpc/icmx_my_free',{method:'POST',headers:{apikey:albumKey,Authorization:auth,'Content-Type':'application/json'},body:'{}'});const b=r.ok?r.d:null;return b&&uuid.test(b.id||'')&&b.pct===100&&Number(b.expiresAt)>Date.now()?{id:b.id,pct:100,expiresAt:Number(b.expiresAt),reserved:b.reserved===true}:null}catch{return null}}
// Enlace privado del correo: abre un solo pedido, sin sesión y solo para consultarlo. La firma la pone shop-live-mail.
async function linkedOrder(link:any){
 const m=typeof link==='string'&&link.length<=100?/^([0-9a-f-]{36})\.([\w-]{43})$/.exec(link):null;if(!m||!uuid.test(m[1]))return null;
 const k=await crypto.subtle.importKey('raw',encoder.encode('ICMX-ORDER-LINK-V1:'+service),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('HMAC',k,from64(m[2]),encoder.encode(m[1])))return null;
 const r=await json(base+'/rest/v1/rpc/icmx_live_shop_order_link',{method:'POST',headers:spHeaders,body:JSON.stringify({p_id:m[1]})});if(!r.ok)throw Error('rpc');return r.d;
}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST'||base!=='https://ncsloozpsjhflujpwqoi.supabase.co'||!service)return response({message:'Función de tienda no disponible.'},403);
 if(req.headers.get('x-icmx-order-link')==='1'){
  try{const raw=await req.text();const o=raw.length<=300?await linkedOrder(JSON.parse(raw)?.link):null;return o?response(o):response({message:'Este enlace no es válido. Ábrelo desde tu correo o escríbenos.'},404)}
  catch{return response({message:'No pudimos consultar tu pedido. Intenta de nuevo.'},503)}
 }
 const auth=req.headers.get('Authorization')||'';if(!/^Bearer [\w.-]+$/.test(auth))return response({message:'Inicia sesión en la tienda.'},401);
 try{
 const source=req.headers.get('x-icmx-identity')==='album'?'album':'lab';
 const u=await json((source==='album'?albumBase:base)+'/auth/v1/user',{headers:{apikey:source==='album'?albumKey:service,Authorization:auth}});if(!u.ok||!uuid.test(u.d?.id||''))return response({message:'Sesión inválida.'},401);
 const guest=source==='album'&&u.d?.is_anonymous===true;
 let playerGuest=false;
 if(guest){const allowed=await json(albumBase+'/rest/v1/rpc/icmx_shop_buyer_kind',{method:'POST',headers:{apikey:albumKey,Authorization:auth,'Content-Type':'application/json'},body:'{}'});playerGuest=allowed.ok&&allowed.d==='guest'}
 // Una sesión anónima válida puede comprar sin ser jugador; los beneficios conservan su regla anterior.
 else if(!u.d?.email_confirmed_at||u.d?.is_anonymous===true||(source==='album'&&u.d?.user_metadata?.icmx_guest_upgrade===true&&u.d?.user_metadata?.icmx_guest_password_set!==true))return response({message:'Sesión inválida.'},401);
 const raw=await req.text();if(raw.length>24000)return response({message:'Solicitud demasiado larga.'},400);const b=JSON.parse(raw);
 // Read-only history is independent of the sales gate. A verified Album account can only read its own orders.
 if(b.action==='orders'){
  if(source!=='album')return response({message:'Inicia sesión en el álbum.'},403);
  const result=await json(base+'/rest/v1/rpc/icmx_live_shop_my_orders_v25',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id,p_offset:Number.isInteger(b.offset)&&b.offset>=0&&b.offset<=10000?b.offset:0})});
  if(!result.ok||!Array.isArray(result.d))return response({message:'No pudimos consultar tus pedidos. Intenta nuevamente.'},503);
  return response(result.d);
 }
 if(b.action==='bonus'){
  if(source!=='album'||(guest&&!playerGuest))return response({bonus:null,free:null});
  const [bonus,free]=await Promise.all([albumBonus(auth).catch(()=>null),guest?null:albumFree(auth)]);if(!bonus)return response({bonus:null,free});
  const st=await json(base+'/rest/v1/rpc/icmx_live_bonus_state',{method:'POST',headers:spHeaders,body:JSON.stringify({p_id:bonus.id})});
  if(!st.ok||!['free','reserved'].includes(st.d))return response({bonus:null,free});
  return response({bonus:{...bonus,reserved:st.d==='reserved'},free});
 }
 if(b.action==='cancel_card'){
  if(source!=='album')return response({message:'Inicia sesión en el álbum.'},403);
 if(!uuid.test(b.orderId||''))return response({message:'Pedido inválido.'},400);
 const result=await json(base+'/rest/v1/rpc/icmx_live_shop_cancel_unpaid_card',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id,p_id:b.orderId})});
 return result.ok?response(result.d):response({message:'No se pudo cancelar: consulta primero el estado del pago.'},409);
 }
 if(b.action==='cancel_manual'){
  if(source!=='album')return response({message:'Inicia sesión en el álbum.'},403);
 if(!uuid.test(b.orderId||''))return response({message:'Pedido inválido.'},400);
 const result=await json(base+'/rest/v1/rpc/icmx_live_shop_cancel_unpaid_manual',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id,p_id:b.orderId})});
 return result.ok?response(result.d):response({message:'No se pudo liberar la reserva. Consulta tu pedido.'},409);
 }
 if(b.action==='manual_status'){
  if(source!=='album')return response({message:'Inicia sesión en el álbum.'},403);
 if(!uuid.test(b.orderId||''))return response({message:'Pedido inválido.'},400);
 const result=await json(base+'/rest/v1/rpc/icmx_live_shop_manual_status',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id,p_id:b.orderId})});
 return result.ok?response(result.d):response({message:'No se pudo consultar el pedido.'},404);
 }

 const gate=await json(base+'/rest/v1/rpc/icmx_live_shop_status',{method:'POST',headers:spHeaders,body:'{}'});
 const preview=b.action==='quote_check'&&source==='lab';
 if((b.action==='readiness'||preview)&&source==='lab'){
  const a=await json(base+'/rest/v1/rpc/icmx_live_shop_admin',{method:'POST',headers:{apikey:service,Authorization:auth,'Content-Type':'application/json'},body:'{}'});
  if(!a.ok)return response({message:'Acceso privado requerido.'},403);
  if(!preview){
  let skydropx=false,mercadopago=false;
  try{skydropx=!!await token()}catch{}
  try{const mp=Deno.env.get('MP_LIVE_ACCESS_TOKEN');if(mp){const r=await json('https://api.mercadolibre.com/users/me',{headers:{Authorization:'Bearer '+mp}});mercadopago=r.ok&&r.d?.site_id==='MLM'&&Array.isArray(r.d?.tags)&&!r.d.tags.includes('test_user')}}catch{}
  return response({skydropx,mercadopago,salesEnabled:gate.d===true});
  }
 }
 if(!preview&&source!=='album')return response({message:'Inicia sesión en el álbum.'},403);
 if(!preview){
 const access=await json(base+'/rest/v1/rpc/icmx_live_shop_buyer_access',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id})});
 if(b.action==='access')return response({allowed:access.ok&&access.d===true});
 if(!access.ok||access.d!==true)return response({message:'La tienda aún no está abierta.'},403);
 }

 // Apartar el carrito al entrar al checkout: el reloj lo lleva la base; aquí solo se identifica a la persona.
 if(!preview&&b.action==='hold'){
  const h=await json(base+'/rest/v1/rpc/icmx_live_shop_hold_start',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id,p_items:cart(b).items})});
  if(h.ok&&h.d)return response(h.d);
  const why=String(h.d?.message||'');
  return response({message:['La tienda aún no está abierta.','Máximo 5 playeras por pedido.','Puedes apartar hasta 5 playeras sin pagar. Paga o cancela tu pedido pendiente.','Inventario cambió: revisa tu carrito','Demasiados intentos por hoy. Escríbenos por WhatsApp y te ayudamos.','Este apartado venció. Puedes volver mañana o escríbenos por WhatsApp y te ayudamos.','Ya apartaste esta playera por hoy. Puedes volver mañana o escríbenos por WhatsApp y te ayudamos.'].includes(why)?why:'No pudimos apartar tus playeras. Intenta nuevamente.'},409);
 }
 // Con el código postal se llenan municipio y estado; al cotizar se vuelve a validar.
 if(!preview&&b.action==='postal'){
  if(typeof b.postalCode!=='string'||!/^\d{5}$/.test(b.postalCode))return response({message:'Código postal inválido.'},400);
  const p=await json(base+'/rest/v1/rpc/icmx_live_shop_postal_lookup',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id,p_cp:b.postalCode})});
  if(p.ok&&p.d?.limited)return response({message:'Demasiadas consultas. Escribe tu estado y municipio.'},429);
  return p.ok&&Array.isArray(p.d)?response({places:p.d}):response({message:'No pudimos consultar el código postal.'},503);
 }
 if(!preview&&b.action==='hold_release'){
  const h=await json(base+'/rest/v1/rpc/icmx_live_shop_hold_release',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id})});
  return h.ok?response(h.d):response({message:'No pudimos soltar tus playeras. Se liberan solas en unos minutos.'},503);
 }
 const c=preview?{count:1,subtotal:29900,items:[]}:cart(b),d=preview?{postalCode:'64000',state:'Nuevo León',city:'Monterrey',colony:'Centro'}:delivery(b.delivery);
 const local=!preview?await verifiedPostal(d):false;
 if(!preview&&gate.d!==true&&c.count!==1)return response({message:'La validación privada permite una sola playera.'},400);
 if(b.action==='quote'||preview){
 if(!preview&&local)return response({local:true,rates:[localRate],ticket:await sign({uid:u.d.id,source,expires:Date.now()+15*60*1000,cart:c,destination:destination(d),quoteId:'local',rates:[localRate]})});
 // Retoma la misma cotización si Skydropx seguía trabajando: no crea otra ni gasta otro intento.
 let resumeId='';
 if(!preview&&b.resume!==undefined){const w=await verify(b.resume);if(w.kind!=='resume'||w.uid!==u.d.id||w.source!==source||JSON.stringify(w.cart)!==JSON.stringify(c)||JSON.stringify(w.destination)!==JSON.stringify(destination(d)))return response({message:'La compra cambió. Vuelve a cotizar.'},409);resumeId=w.quoteId}
 if(!resumeId&&(source==='album'||preview)){const limit=await json(base+'/rest/v1/rpc/icmx_live_shop_buyer_quote_guard',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id})});if(!limit.ok||limit.d!==true)return response({message:'Has alcanzado el límite temporal de cotizaciones. Intenta más tarde.'},429);}
 // Quote one parcel per order using provisional envelope footprint and 0.3 kg per shirt.
 const t=await token(),headers={Authorization:'Bearer '+t,'Content-Type':'application/json'};
 const started=Date.now();
 const q=resumeId?await json(sky+'/api/v1/quotations/'+encodeURIComponent(resumeId),{headers}):await json(sky+'/api/v1/quotations',{method:'POST',headers,body:JSON.stringify({quotation:{address_from:{country_code:'MX',postal_code:'78000',area_level1:'San Luis Potosí',area_level2:'San Luis Potosí',area_level3:'Centro'},address_to:{country_code:'MX',postal_code:d.postalCode,area_level1:d.state,area_level2:d.city,area_level3:d.colony},parcels:[{length:28,width:21.5,height:Math.max(1,c.count),weight:Math.max(1,Math.round(30*c.count)/100),declared_amount:c.subtotal/100}]}})});
 if(resumeId&&(!q.ok||q.d?.id!==resumeId))q.d={id:resumeId,is_completed:false,rates:[]};
 else if(!q.ok||!uuid.test(q.d?.id||''))return response({message:'Skydropx no pudo cotizar ese domicilio. Revisa código postal, estado, municipio y colonia.'},422);
 let x=q.d,failedPolls=0;for(let i=0;i<12&&!x.is_completed;i++){
  // Tras unos 6 segundos basta con las tarifas que ya llegaron; no se espera a la paquetería más lenta.
  if(i>=6&&cleanRates(x).length)break;
  await new Promise(r=>setTimeout(r,900));const p=await json(sky+'/api/v1/quotations/'+encodeURIComponent(q.d.id),{headers}).catch(()=>null);if(p?.ok&&p.d)x=p.d;else failedPolls++}
 const rates=cleanRates(x);
 // Diagnóstico sin datos personales.
 if(!x.is_completed||!rates.length)console.log(JSON.stringify({event:'quote_slow',completed:x.is_completed===true,resumed:!!resumeId,usable:rates.length,total:Array.isArray(x.rates)?x.rates.length:0,failedPolls,ms:Date.now()-started}));
 if(!rates.length&&!x.is_completed){
  if(preview)return response({message:'La cotización aún no termina. Intenta nuevamente.'},503);
  return response({pending:true,resume:await sign({kind:'resume',uid:u.d.id,source,expires:Date.now()+3*60*1000,cart:c,destination:destination(d),quoteId:q.d.id})},202);
 }
 if(!rates.length)return response({message:'No hay tarifas disponibles para el domicilio indicado.'},422);
 if(preview)return response({rates,origin:'78000',destination:'64000',parcel:{length:28,width:21.5,height:1,weight:1}});
 const ticket=await sign({uid:u.d.id,source,expires:Date.now()+15*60*1000,cart:c,destination:destination(d),quoteId:q.d.id,rates});
 return response({rates,ticket});
 }
 if(b.action==='place'){
 if(!uuid.test(b.requestId||'')||!['card','transfer','deposit'].includes(b.method))return response({message:'Pedido inválido.'},400);
 const q=await verify(b.ticket);if(q.uid!==u.d.id||q.source!==source||JSON.stringify(q.cart)!==JSON.stringify(c)||JSON.stringify(q.destination)!==JSON.stringify(destination(d)))return response({message:'La compra cambió. Vuelve a cotizar.'},409);
 const r=(Array.isArray(q.rates)?q.rates:[]).find((x:any)=>x.rateId===b.rateId);if(!r)return response({message:'Tarifa inválida.'},400);
 let bonus:any=null,free:any=null;
 if(b.freeId!==undefined&&b.freeId!==null){if(b.bonusId!==undefined&&b.bonusId!==null)return response({message:'Usa una sola carta por pedido.'},400);free=source==='album'&&!guest?await albumFree(auth):null;if(!free||free.id!==b.freeId)return response({message:'Tu carta Playera gratis ya no está vigente. Revisa tu total.'},409)}
 if(b.bonusId!==undefined&&b.bonusId!==null){bonus=source==='album'&&(!guest||playerGuest)?await albumBonus(auth):null;if(!bonus||bonus.id!==b.bonusId)return response({message:'Tu carta de descuento ya no está vigente. Revisa tu total.'},409)}
 const order=await json(base+'/rest/v1/rpc/'+(free?'icmx_live_shop_buyer_place_free':bonus?'icmx_live_shop_buyer_place_bonus_v25':source==='album'?'icmx_live_shop_buyer_place':'icmx_live_shop_place_shipping'),{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id,...(source==='album'?{request_id:b.requestId,p_method:b.method,p_items:c.items,expected_subtotal:c.subtotal}:{p_id:b.requestId,p_method:b.method,p_items:c.items,p_subtotal:c.subtotal}),p_shipping_cost:r.cost,p_shipping:{quoteId:q.quoteId,rateId:r.rateId,carrier:r.carrier,service:r.service,days:r.days},p_delivery:d,...(bonus?{p_bonus_id:bonus.id,p_pct:bonus.pct,p_expires_at_ms:bonus.expiresAt}:free?{p_bonus_id:free.id,p_expires_at_ms:free.expiresAt}:{})})});
 if(!order.ok){const reason=String(order.d?.message||'');const messages=['Ya existe una compra de validación. Consulta ese pedido.','La tienda aún no está abierta.','Tienes pedidos pendientes. Consulta su estado antes de crear otro.','Máximo 5 playeras por pedido.','Puedes apartar hasta 5 playeras sin pagar. Paga o cancela tu pedido pendiente.','El precio cambió: revisa tu carrito','Inventario cambió: revisa tu carrito','La validación privada permite una sola playera.','Tu carta ya está en uso en otro pedido.','Tu carta de descuento ya no está vigente.','Tienes una carta reservada en otro pedido.','La Playera gratis es una por persona.','Este apartado venció. Puedes volver mañana o escríbenos por WhatsApp y te ayudamos.','Ya apartaste esta playera por hoy. Puedes volver mañana o escríbenos por WhatsApp y te ayudamos.'];return response({message:messages.includes(reason)?reason:'No se pudo reservar el pedido. Revisa el inventario y vuelve a intentar.'},409)}
 const o=order.d;delete o.delivery;delete o.manualReference;
 if(b.method!=='card'){
 const result=await json(base+'/rest/v1/rpc/icmx_live_shop_manual_status',{method:'POST',headers:spHeaders,body:JSON.stringify({p_user:u.d.id,p_id:b.requestId})});
 if(!result.ok)return response(o);
 return response(result.d);
 }return response(o);
 }
 return response({message:'Acción inválida.'},400);
 }catch(e){return response({message:e instanceof Error&&/^(Código postal inválido|El código postal, municipio y estado no coinciden|No pudimos validar el domicilio|Completa |Carrito inválido|Máximo 5 playeras|Cotización inválida|La cotización venció|Credenciales Skydropx|Skydropx no autorizó)/.test(e.message)?e.message:'No fue posible completar la solicitud de envío.'},400)}
});
