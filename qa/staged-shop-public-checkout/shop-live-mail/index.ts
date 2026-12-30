// Envía los correos pendientes de la tienda. Cualquiera puede despertarla: solo vacía la cola, no recibe ni devuelve datos.
import {render} from './template.mjs';
const base=Deno.env.get('SUPABASE_URL')||'',service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const key=Deno.env.get('SHOP_RESEND_API_KEY')||'';
const out=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const address=/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
async function rpc(name:string,body:unknown){
 const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('rpc');const t=await r.text();return t?JSON.parse(t):null;
}
// Firma el enlace privado del comprador; shop-live-shipping lo valida con la misma llave.
async function orderLink(id:string){
 const e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode('ICMX-ORDER-LINK-V1:'+service),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return id+'.'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',k,e.encode(id))))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST'||base!=='https://ncsloozpsjhflujpwqoi.supabase.co'||!service)return out({message:'No disponible.'},403);
 if(!key.startsWith('re_'))return out({configured:false});
 let sent=0,failed=0;
 try{
  for(const m of await rpc('icmx_live_mail_claim',{p_limit:10})){
   let provider:string|null=null,error='',permanent=false;
   try{
    if(!address.test(m.to||'')||!address.test(m.from||''))throw Error('address');
    const x=render(m.audience==='buyer'?{...m,link:await orderLink(m.order.id)}:m);
    const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'icmx-live-'+m.id},body:JSON.stringify({from:'Insert Coin MX <'+m.from+'>',to:[m.to],...(address.test(m.cc||'')?{cc:[m.cc]}:{}),reply_to:m.replyTo,...x}),redirect:'error',signal:AbortSignal.timeout(15000)});
    const d=await r.json().catch(()=>null);
    if(r.ok&&typeof d?.id==='string')provider=d.id;else{error='http_'+r.status;permanent=r.status===422}
   }catch(e){const code=e instanceof Error?e.message:'';error=['address','event','amount'].includes(code)?code:'transport_or_render_error';permanent=['address','event','amount'].includes(error)}
   if(provider)sent++;else failed++;
   await rpc('icmx_live_mail_finish',{p_id:m.id,p_provider_id:provider,p_error:provider?null:error,p_permanent:permanent});
   await new Promise(r=>setTimeout(r,550));
  }
  return out({configured:true,sent,failed});
 }catch{return out({configured:true,sent,failed,message:'Se reintentará.'},503)}
});
