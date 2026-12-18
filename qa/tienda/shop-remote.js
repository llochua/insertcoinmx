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
 async function api(path,body,token){
  if(!configured)throw error('La conexión de LAB no está configurada.','CONFIG');
  let response;
  try{response=await fetch(url+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body??{}),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(path.startsWith('/functions/')?60000:15000)})}
  catch{throw error('No se pudo conectar con LAB. Intenta nuevamente.','NETWORK')}
  let data=null;try{data=await response.json()}catch{}
  if(!response.ok){
   const code=data?.code||data?.error_code||String(response.status);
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
 async function signOut(){const previous=session?.access_token;clear();try{if(previous)await api('/auth/v1/logout?scope=local',{},previous)}finally{emit()}}
 async function mutate(name,args){const r=await rpc(name,args,true);channel?.postMessage('change');emit();return r}
 // Cross-device state is always fetched from the server; refresh when visible.
 setInterval(()=>{if(!document.hidden)emit()},30000);
 g.ShopStore={
  mode:'remote',configured,
  hasSession:()=>!!session,
  signIn,signOut,
  getCatalog:()=>rpc('catalog'),
  getAdmin:()=>rpc('admin',{},true),
  place:x=>mutate('place',{request_id:x.requestId,p_method:x.method,p_items:x.items,expected_subtotal:x.expectedSubtotal}),
  card:async(args)=>{const r=await api('/functions/v1/shop-lab-card',args,await token());channel?.postMessage('change');emit();return r},
  saveProduct:x=>mutate('save',{p_id:x.id,p_price:x.price,p_active:x.active,p_on_hand:x.onHand,p_offer_price:x.offerPrice??null}),
  transition:(id,status)=>mutate('transition',{p_id:id,p_status:status}),
  subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}
 };
})(globalThis);
