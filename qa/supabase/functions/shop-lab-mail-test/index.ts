// No scheduler, no buyer data, no arbitrary destination or message.
import {deliverLabEmail,salesRecipients} from "./resend-lab.mjs";
const BASE=Deno.env.get('SUPABASE_URL')||'';
const SR=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const TO=salesRecipients.to;
const id='347120e1-11e4-4457-95b7-3b01faa37efb';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const out=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers:{...cors,'Content-Type':'application/json'}});
async function call(path:string,token:string,body?:unknown){
 const r=await fetch(BASE+path,{headers:{apikey:SR,Authorization:'Bearer '+token,'Content-Type':'application/json'},method:body===undefined?'GET':'POST',...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(15000)});
 let d:any=null;try{d=await r.json()}catch{}return {ok:r.ok,d};
}
const rpc=async(action:string,providerId?:string)=>call('/rest/v1/rpc/icmx_lab_mail_smoke',SR,{p_action:action,p_provider_id:providerId??null});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST'||BASE!=='https://ncsloozpsjhflujpwqoi.supabase.co'||!SR)return out({message:'Solo LAB.'},403);
 try{
 const auth=req.headers.get('Authorization')||'';
 if(!/^Bearer [\w.-]+$/.test(auth))return out({message:'Inicia sesión.'},401);
 const token=auth.slice(7), u=await call('/auth/v1/user',token);
 if(!u.ok||!u.d?.id||!u.d?.email_confirmed_at||u.d?.is_anonymous===true)return out({message:'Sesión inválida.'},401);
 const admin=await call('/rest/v1/rpc/icmx_lab_shop_admin',token,{});
 if(!admin.ok)return out({message:'Acceso de administrador requerido.'},403);
 const raw=await req.text();if(raw.length>1000)return out({message:'Solicitud inválida.'},400);
 const b=JSON.parse(raw);if(!['status','send'].includes(b.action))return out({message:'Acción inválida.'},400);
 const key=Deno.env.get('SHOP_LAB_RESEND_API_KEY')||'';
 const from=Deno.env.get('SHOP_LAB_MAIL_FROM')||'';
 const ready=key.startsWith('re_')&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from);
 const state=await rpc('status');if(!state.ok)return out({message:'No se pudo consultar la prueba.'},503);
 if(b.action==='status')return out({configured:ready,hasKey:key.startsWith('re_'),hasSender:/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from),recipient:TO,cc:salesRecipients.cc,state:state.d.state});
 if(!ready)return out({message:'Falta configurar la clave de Resend y/o el remitente verificado.'},409);
 if(state.d.state!=='ready')return out({message:'Esta prueba ya fue intentada. Consulta su estado; no se repetirá automáticamente.'},409);
 const c=await rpc('claim');if(!c.ok||!c.d.claimed)return out({message:'La prueba ya está siendo procesada.'},409);
 const event={id,event:'payment_confirmed',audience:'operations',state:'queued',firstAttemptAt:new Date().toISOString(),payload:{order_id:id,method:'card',subtotal:29900,shipping_cost:11369,total:41269,items:[{name:'Playera de prueba',size:'M',qty:1,unit_price:29900}]}};
 try{
  const result=await deliverLabEmail(event,{enabled:true,testAddress:TO,approvedTestAddress:TO,fromAddress:from},async (request:any)=>{
   const r=await fetch(request.url,{method:'POST',headers:{...request.headers,Authorization:'Bearer '+key},body:JSON.stringify(request.body),redirect:'error',signal:AbortSignal.timeout(15000)});
   let d:any=null;try{d=await r.json()}catch{}return {ok:r.ok,id:d?.id};
  });
  const saved=await rpc('accepted',result.providerId);
  if(!saved.ok||saved.d.state!=='accepted')return out({message:'Proveedor aceptó la prueba; no se pudo registrar. No vuelvas a enviarla.'},503);
  return out({state:'accepted',message:'Resend aceptó el correo de prueba. Confirma su recepción en ambas bandejas.'});
 }catch{
  await rpc('failed').catch(()=>{});
  return out({message:'No se pudo confirmar el envío. Revisa configuración y registro de Resend antes de repetir.'},502);
 }
 }catch{return out({message:'No se pudo completar la prueba de correo.'},503)}
});
