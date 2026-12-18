'use strict';
(function(g){
 const cfg=g.ShopConfig;
 if(cfg?.mode==='local')return; // explicit QA fixture only; never fall back silently.
 const configured=cfg?.mode==='remote'&&/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(cfg.url)&&typeof cfg.publishableKey==='string'&&cfg.publishableKey.startsWith('sb_publishable_');
 const url=cfg?.url||'', key=cfg?.publishableKey||'';
 const storageKey='icmx.shop.lab.auth:'+url;
 const error=(message,code='')=>Object.assign(new Error(message),{code});
 let session=null, renewing=null, revision=0;
 try{const raw=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(typeof raw?.access_token==='string'&&typeof raw?.refresh_token==='string'&&Number.isFinite(raw.expiresAt))session=raw}catch{}
 const listeners=new Set(), channel=typeof BroadcastChannel==='function'?new BroadcastChannel('icmx-shop-remote-'+url):null;
 const emit=()=>listeners.forEach(fn=>fn());
 if(channel)channel.onmessage=emit;
 function persist(value){session=value;try{if(value)sessionStorage.setItem(storageKey,JSON.stringify(value));else sessionStorage.removeItem(storageKey)}catch{}}
 function clear(){revision++;persist(null)}
 async function api(path,body,token,method='POST'){
  if(!configured)throw error('La conexión de LAB no está configurada.','CONFIG');
  let response;
  try{response=await fetch(url+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})}),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(path.startsWith('/functions/')?60000:15000)})}
  catch{throw error('No se pudo conectar con LAB. Intenta nuevamente.','NETWORK')}
  let data=null;try{data=await response.json()}catch{}
  if(!response.ok){
   const code=data?.code||data?.error_code||String(response.status);
   if(response.status===429){if(path==='/auth/v1/recover'&&code==='over_email_send_rate_limit')throw error('Se alcanzó el límite de correos de recuperación de LAB. No vuelvas a solicitarlo por ahora.','RATE_LIMIT');throw error('Hay demasiadas solicitudes. Intenta más tarde.','RATE_LIMIT');}
   if(path==='/auth/v1/verify')throw error('El código o enlace no es válido o ya venció. Solicita uno nuevo.','RECOVERY_INVALID');
   if(path==='/auth/v1/recover')throw error('No se pudo solicitar el correo de recuperación. Intenta nuevamente.','RECOVERY_EMAIL');
   if(path==='/auth/v1/user'&&method==='PUT')throw error('No fue posible actualizar la contraseña. Usa una contraseña diferente, de al menos 12 caracteres.','RECOVERY_PASSWORD');
   if(response.status===401)throw error('Sesión inválida o vencida. Inicia sesión.','AUTH_REQUIRED');
   if(response.status===403||code==='42501')throw error('Esta cuenta no tiene acceso al administrador de LAB.','DENIED');
   throw error(path.startsWith('/auth/')?'No se pudo iniciar sesión con esas credenciales.':(typeof data?.message==='string'?data.message.slice(0,220):'No se pudo completar la operación.'),code);
  }
  return data;
 }
 function sessionFrom(data){if(typeof data?.access_token!=='string'||typeof data?.refresh_token!=='string'||!Number.isFinite(Number(data.expires_in)))throw error('Respuesta de sesión inválida.','AUTH_REQUIRED');return {access_token:data.access_token,refresh_token:data.refresh_token,expiresAt:Date.now()+Number(data.expires_in)*1000}}
 async function token(){
  if(!session)throw error('Inicia sesión en Administrador para realizar pedidos de LAB.','AUTH_REQUIRED');
  if(session.expiresAt>Date.now()+60000)return session.access_token;
  if(!renewing){
   const version=revision, refreshToken=session.refresh_token;
   renewing=(async()=>{try{const next=sessionFrom(await api('/auth/v1/token?grant_type=refresh_token',{refresh_token:refreshToken}));if(version!==revision)throw error('Sesión cerrada.','AUTH_REQUIRED');persist(next);return next.access_token}catch(e){if(version===revision)clear();throw e}finally{renewing=null}})();
  }
  return renewing;
 }
 async function rpc(name,args={},auth=false){try{return await api('/rest/v1/rpc/icmx_lab_shop_'+name,args,auth?await token():null)}catch(e){if(auth&&['AUTH_REQUIRED','DENIED'].includes(e.code))clear();throw e}}
 async function signIn(email,password){
   clear();const version=revision;
   const next=sessionFrom(await api('/auth/v1/token?grant_type=password',{email:email.trim(),password}));
   if(version!==revision)throw error('Sesión cerrada.','AUTH_REQUIRED');
   persist(next);
   try{await rpc('claim_admin',{},true);return await rpc('admin',{},true)}
   catch(e){await signOut().catch(()=>{});throw e}
 }
 // Recovery uses the same isolated project and a one-time email token, never a service key.
 function beginRecovery(email){
  const target=email.trim().toLowerCase();let recoveryToken=null,disposed=false;
  const live=()=>{if(disposed)throw error('La recuperación ya se cerró.','RECOVERY_CLOSED')};
  const parsed=value=>{
   if(/^\d{6,10}$/.test(value))return {body:{email:target,token:value,type:'recovery'}};
   let u;try{u=new URL(value)}catch{throw error('Pega el código o la dirección completa del enlace.','RECOVERY_INVALID')}
   if(u.origin===url&&u.pathname==='/auth/v1/verify'&&u.searchParams.get('type')==='recovery'){
    const token_hash=u.searchParams.get('token')||u.searchParams.get('token_hash');
    if(token_hash&&/^[\w-]{20,256}$/.test(token_hash))return {body:{token_hash,type:'recovery'}};
   }
   // Allow the already-opened recovery redirect only while Auth validates the session.
   const hash=new URLSearchParams(u.hash.slice(1)), token=hash.get('access_token');
   if(hash.get('type')==='recovery'&&token&&/^[\w.-]+$/.test(token))return {token};
   throw error('El enlace no corresponde a la tienda LAB. Solicita uno nuevo.','RECOVERY_INVALID');
  };
  return {
   async request(){live();recoveryToken=null;await api('/auth/v1/recover',{email:target});live()},
   async update(value,password){
    live();if(password.length<12)throw error('Usa al menos 12 caracteres.','RECOVERY_PASSWORD');
    if(!recoveryToken){
     const v=parsed(value.trim()), result=v.token?{access_token:v.token}:await api('/auth/v1/verify',v.body);
     live();if(typeof result?.access_token!=='string')throw error('No se obtuvo la sesión de recuperación.','RECOVERY_INVALID');
     const user=await api('/auth/v1/user',undefined,result.access_token,'GET');
     live();if(String(user?.email||'').toLowerCase()!==target)throw error('El enlace no corresponde a este correo.','RECOVERY_INVALID');
     // Only the existing LAB administrator can finish the recovery flow.
     await api('/rest/v1/rpc/icmx_lab_shop_admin',{},result.access_token);live();
     recoveryToken=result.access_token;
    }
    const user=await api('/auth/v1/user',{password},recoveryToken,'PUT');live();
    if(String(user?.email||'').toLowerCase()!==target)throw error('No se pudo verificar el cambio.','RECOVERY_INVALID');
    try{await api('/auth/v1/logout?scope=global',{},recoveryToken)}catch{}
    recoveryToken=null;clear();
   },
   hasVerified:()=>!!recoveryToken,
   dispose(){disposed=true;recoveryToken=null;}
  };
 }
 async function signOut(){const previous=session?.access_token;clear();try{if(previous)await api('/auth/v1/logout?scope=local',{},previous)}finally{emit()}}
 async function mutate(name,args){const r=await rpc(name,args,true);channel?.postMessage('change');emit();return r}
 // Cross-device state is always fetched from the server; refresh when visible.
 setInterval(()=>{if(!document.hidden)emit()},30000);
 g.ShopStore={
  mode:'remote',configured,
  hasSession:()=>!!session,
  signIn,signOut,beginRecovery,
  getCatalog:()=>rpc('catalog'),
  getAdmin:()=>rpc('admin',{},true),
  quoteShipping:async(x)=>api('/functions/v1/shop-lab-shipping',{...x,action:'quote'},await token()),
  placeShipping:async(x)=>{const r=await api('/functions/v1/shop-lab-shipping',{...x,action:'place'},await token());channel?.postMessage('change');emit();return r},
  place:x=>mutate('place',{request_id:x.requestId,p_method:x.method,p_items:x.items,expected_subtotal:x.expectedSubtotal}),
  card:async(args)=>{const r=await api('/functions/v1/shop-lab-card',args,await token());channel?.postMessage('change');emit();return r},
  saveProduct:x=>mutate('save',{p_id:x.id,p_price:x.price,p_active:x.active,p_on_hand:x.onHand,p_offer_price:x.offerPrice??null}),
  transition:(id,status)=>mutate('transition',{p_id:id,p_status:status}),
  subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}
 };
})(globalThis);
