// LAB only. Paid orders, one creation attempt, only sandbox credentials.
const base=Deno.env.get('SUPABASE_URL')||'',service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',sky='https://sb-pro.skydropx.com';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function json(url:string,opt:RequestInit){const r=await fetch(url,{...opt,redirect:'error',signal:AbortSignal.timeout(22000)});let d:any=null;try{d=await r.json()}catch{}return {ok:r.ok,status:r.status,d}}
const serviceHeaders={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
async function rpc(user:string,id:string,action:string,data?:any){const r=await json(base+'/rest/v1/rpc/icmx_lab_shop_guide',{method:'POST',headers:serviceHeaders,body:JSON.stringify({p_user:user,p_id:id,p_action:action,p_data:data??null})});if(!r.ok||!r.d)throw Error('Pedido no elegible o acceso no autorizado.');return r.d}
async function skyHeaders(){const client_id=Deno.env.get('SKYDROPX_CLIENT_ID'),client_secret=Deno.env.get('SKYDROPX_CLIENT_SECRET');if(!client_id||!client_secret)throw Error('Credenciales Skydropx no configuradas.');const t=await json(sky+'/api/v1/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id,client_secret})});if(!t.ok||typeof t.d?.access_token!=='string')throw Error('Skydropx no autorizó la conexión.');return {Authorization:'Bearer '+t.d.access_token,'Content-Type':'application/json'}}
const text=(s:any,max:number)=>typeof s==='string'?s.trim().slice(0,max):'';
function streetOnly(street:string,number:string):string{
 // Quita el número repetido al final de la calle. "Calle 5" con número 5 se conserva: ahí el número es el nombre.
 const s=street.trim(),n=number.trim(),head=s.slice(0,s.length-n.length);
 if(!n||s.toLowerCase().slice(-n.length)!==n.toLowerCase()||!/[\s,#.]$/.test(head))return s;
 const rest=head.replace(/(?:[\s,#]|(?:^|[\s,#])(?:n[uú]mero|n[uú]m|no)\.?(?=[\s,#]|$))+$/i,'').trim();
 const generic=/^(?:calle|c\.?|avenida|av\.?|ave\.?|calzada|calz\.?|boulevard|bulevar|blvd\.?|privada|priv\.?|cerrada|cda\.?|andador|and\.?|circuito|eje|carretera|carr\.?|km\.?|kil[oó]metro|retorno|prolongaci[oó]n|prol\.?|diagonal|pasaje|paseo|callej[oó]n|norte|sur|oriente|poniente|ote\.?|pte\.?|nte\.?)$/i;
 return !rest||rest.split(/\s+/).every((w:string)=>generic.test(w))?s:streetOnly(rest,n);
}
function address(x:any,origin:boolean){
 const trim=(v:any)=>typeof v==='string'?v.trim():'';
 const name=trim(x?.name),email=text(x?.email,254),phone=text(x?.phone,30).replace(/[^0-9]/g,'').replace(/^52(?=\d{10}$)/,''),street1=origin?trim(x?.street):[(x?.streetNumberIsName===true?trim(x?.street):streetOnly(trim(x?.street),trim(x?.number))),trim(x?.number),trim(x?.interior)?'Int. '+trim(x.interior):''].filter(Boolean).join(' '),reference=trim(x?.reference);
 if(name.length<3||name.length>30||!/^\S+@\S+\.\S+$/.test(email)||!/^\d{10}$/.test(phone)||!/^[+()\d\s-]{10,30}$/.test(trim(x?.phone))||!street1||street1.length>45||(!origin&&(!trim(x?.street)||!trim(x?.number)))||!reference||reference.length>(origin?30:40))throw Error(origin?'Completa los datos del remitente: nombre 3–30, domicilio máximo 45, referencia 1–30 y teléfono a 10 dígitos.':'Los datos del destinatario requieren revisión: nombre 3–30, domicilio máximo 45, referencia 1–40 y teléfono a 10 dígitos.');
 return {name,company:origin?'Insert Coin MX':name,email,phone,street1,reference};
}
// Never persist raw provider messages, field values, request/response bodies, or tokens.
// Normalize only recognized provider fields and reason categories; unrecognized errors stay explicitly unknown.
function rejection(status:number,body:any){
 const fields=['address_from','address_to','name','company','email','phone','street1','reference','rate_id','package_type','consignment_note','packages','postal_code'];
 const entries:{field:string,reason:string}[]=[];
 function visit(v:any,path:string[]=[],depth=0){
  if(depth>8||entries.length>=12||v==null)return;
  if(Array.isArray(v)){for(const x of v.slice(0,12))visit(x,path,depth+1);return}
  if(typeof v==='object'){
   if(typeof v.detail==='string'||typeof v.message==='string'||typeof v.code==='string'){
    const pointer=String(v.source?.pointer||v.source?.parameter||v.field||v.attribute||'');
    visit([v.code,v.detail,v.message,v.title].filter(x=>typeof x==='string').join(' '),[...path,...pointer.split(/[./\[\]]+/)],depth+1);return;
   }
   for(const [k,x] of Object.entries(v).slice(0,30))visit(x,[...path,k],depth+1);
   return;
  }
  if(typeof v!=='string')return;
  const known=path.flatMap(x=>x.split(/[./\[\]]+/)).filter(x=>fields.includes(x));
  // Only allowlisted names may be inferred even when the provider embeds them in text.
   const inferred=fields.filter(f=>new RegExp('(?:^|[^a-z_])'+f.replace('_','[ _]')+'(?:$|[^a-z_])','i').test(v));
   const field=[...new Set(known.length?known:inferred)].join('.')||'unknown';
  const reason=/required|blank|missing|presence|obligatori|vac[ií]o|requerid/i.test(v)?'required':/too.short|minimum|min.length|muy corto|m[ií]nimo/i.test(v)?'too_short':/too.long|maximum|max.length|length|characters|caracteres|longitud/i.test(v)?'too_long':/format|invalid|inv[aá]lid/i.test(v)?'invalid':/expired|vencid|expirad/i.test(v)?'expired':/not.found|no encontr/i.test(v)?'not_found':/unsupported|not.allowed|no permit/i.test(v)?'not_allowed':'unknown';
  if(!entries.some(x=>x.field===field&&x.reason===reason))entries.push({field,reason});
 }
 visit(body?.errors??body?.error??body);
 return {http_status:status,errors:entries.length?entries:[{field:'unknown',reason:'unknown'}]};
}
const cents=(v:any)=>typeof v==='string'&&/^\d+(?:\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):null;
function labelInfo(d:any,expected:string|null=null){
 const item=d?.data;if(!uuid.test(item?.id||'')||(expected&&item.id!==expected))return null;
 const a=item.attributes??{},ids=new Set((item.relationships?.packages?.data??[]).map((x:any)=>x.id));
 const pkg=(Array.isArray(d.included)?d.included:[]).filter((x:any)=>ids.has(x.id)).map((x:any)=>x.attributes??{}).find((x:any)=>x.label_url||x.tracking_number)??{};
 let label_url:string|null=null;
 try{const url=new URL(pkg.label_url||a.label_url||'');if(url.protocol==='https:'&&!url.username&&!url.password&&url.href.length<=4096)label_url=url.href}catch{}
 const tracking=text(pkg.tracking_number||a.master_tracking_number||a.tracking_number,120)||null;
 return {state:label_url&&tracking?'ready':'processing',shipment_id:item.id,tracking,label_url,provider_status:text(a.workflow_status||a.status||'processing',100)};
}
const safeError=(e:any)=>e instanceof Error&&/^(Completa los datos|Los datos del destinatario|Credenciales Skydropx|Skydropx no autorizó|Pedido no elegible|Cotización vencida o modificada|Skydropx no devolvió el código)/.test(e.message)?e.message:'No fue posible consultar o crear la guía.';
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST'||base!=='https://ncsloozpsjhflujpwqoi.supabase.co'||!service)return response({message:'Función LAB no disponible.'},403);
 const auth=req.headers.get('Authorization')||'';if(!/^Bearer [\w.-]+$/.test(auth))return response({message:'Inicia sesión en el administrador.'},401);
 let uid='',id='',claimed=false;
 try{
  const u=await json(base+'/auth/v1/user',{headers:{apikey:service,Authorization:auth}});if(!u.ok||!uuid.test(u.d?.id||'')||!u.d?.email_confirmed_at||u.d?.is_anonymous===true)return response({message:'Sesión inválida.'},401);
  uid=u.d.id;const a=await json(base+'/rest/v1/rpc/icmx_lab_shop_admin',{method:'POST',headers:{apikey:service,Authorization:auth,'Content-Type':'application/json'},body:'{}'});if(!a.ok)return response({message:'Acceso de administrador requerido.'},403);
  const raw=await req.text();if(raw.length>5000)return response({message:'Solicitud inválida.'},400);const b=JSON.parse(raw);id=b.orderId;
  if(!uuid.test(id||'')||!['create','status'].includes(b.action))return response({message:'Solicitud inválida.'},400);
  const row=await rpc(uid,id,'read'),o=row.order,g=row.guide;
  if(b.action==='status'){
   if(!g?.shipment_id||g.state==='ready')return response({guide:g});
   const h=await skyHeaders(),r=await json(sky+'/api/v1/shipments/'+g.shipment_id,{headers:h});if(!r.ok)return response({message:'Skydropx no pudo consultar el envío.'},502);
   const info=labelInfo(r.d,g.shipment_id);if(!info)return response({message:'No se pudo identificar el envío.'},502);
   return response({guide:(await rpc(uid,id,'finish',info)).guide});
  }
  if(g||o.status!=='confirmed')return response({guide:g,message:'Ya existe un intento para este pedido.'},409);
  const from=address(b.origin,true),to=address(o.delivery,false);const rateId=o.shipping?.rateId,quoteId=o.shipping?.quoteId;
  if(!uuid.test(rateId||'')||!uuid.test(quoteId||''))return response({message:'Cotización inválida.'},409);
  const h=await skyHeaders(),q=await json(sky+'/api/v1/quotations/'+quoteId,{headers:h});
  if(!q.ok||q.d?.id!==quoteId||!q.d?.rates?.some((r:any)=>r.id===rateId&&r.success===true&&r.currency_code==='MXN'&&cents(r.total)===o.shippingCost))throw Error('Cotización vencida o modificada. Comprueba la tarifa en Skydropx antes de generar la guía.');
  // Sandbox: catalog code 5H4 (film plastic bag), validated in the real provider catalog.
  // Confirm the actual mailer material before enabling production.
  await new Promise(r=>setTimeout(r,600));
  const pk=await json(sky+'/api/v1/shipments/packagings?per_page=20',{headers:h});
  const envelope=(Array.isArray(pk.d?.data)?pk.d.data:[]).find((x:any)=>x?.code==='5H4');
  if(!pk.ok||!envelope)throw Error('Skydropx no devolvió el código de embalaje 5H4. Revisa la disponibilidad antes de generar.');
  const r=await rpc(uid,id,'begin');if(!r.canCreate)return response({guide:r.guide,message:'Ya existe un intento.'},409);
  claimed=true;
  // Shipment uses the saved rate exclusively; door-to-door, one quoted package.
  const payload={shipment:{rate_id:rateId,unique_shipment:true,printing_format:'standard',address_from:from,address_to:to,packages:[{package_number:'1',package_protected:false,consignment_note:'53103000',package_type:envelope.code}]}};
  await new Promise(r=>setTimeout(r,600));
  const result=await json(sky+'/api/v1/shipments/',{method:'POST',headers:h,body:JSON.stringify(payload)});
  const info=result.ok?labelInfo(result.d):null;
  if(!info){const saved=await rpc(uid,id,'finish',{state:'review',provider_status:'http_'+result.status,rejection_details:rejection(result.status,result.d)});return response({guide:saved.guide,message:'Skydropx no confirmó la guía. Revisa el envío en su panel; no se volverá a enviar la solicitud automáticamente.'});}
  const saved=await rpc(uid,id,'finish',info);return response({guide:saved.guide});
 }catch(e){if(claimed){try{await rpc(uid,id,'finish',{state:'review',provider_status:'unconfirmed'})}catch{}return response({message:'Envío sin confirmar. Revisa Skydropx antes de volver a actuar.'},502)}return response({message:safeError(e)},400)}
});
