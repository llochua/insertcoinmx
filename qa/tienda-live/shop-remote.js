'use strict';
(function(g){
 const cfg=g.ShopConfig;
 if(cfg?.mode==='local')return; // explicit QA fixture only; never fall back silently.
 const configured=cfg?.mode==='remote'&&/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(cfg.url)&&typeof cfg.publishableKey==='string'&&cfg.publishableKey.startsWith('sb_publishable_');
 const url=cfg?.url||'', key=cfg?.publishableKey||'';
 const storageKey='icmx.shop.live.auth:'+url;
 // The album already stores its Supabase session on the same first-party origin.
 // Never copy its token across origins or into the LAB admin session.
 const albumOrigin=cfg?.albumEnabled===true&&(location.protocol==='https:'&&(['insertcoinmx.com','www.insertcoinmx.com'].includes(location.hostname)||(location.hostname==='llochua.github.io'&&location.pathname.startsWith('/insertcoinmx/'))));
 const privatePreview=location.protocol==='https:'&&location.hostname==='insert-coin-mx-tienda-lab.curvedmeter1024.chatgpt.site'&&location.pathname.startsWith('/venta/');
 const albumStorage='icmx-auth-qa-nov2026', previewStorage='icmx.shop.private.album';
 const recoveryRedirect='https://insert-coin-mx-tienda-lab.curvedmeter1024.chatgpt.site/venta/index.html';
 async function previewToken(grant,body){
  if(!privatePreview)throw error('Acceso privado requerido.');
  let res;try{res=await fetch(cfg.albumUrl+'/auth/v1/token?grant_type='+grant,{method:'POST',headers:{apikey:cfg.albumKey,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})}catch{throw error('No pudimos conectar. Revisa tu conexión e inténtalo nuevamente.')}
  const data=await res.json().catch(()=>({}));
  if(!res.ok){if(res.status===429)throw error('Demasiados intentos. Espera unos minutos.');if(data.error_code==='invalid_credentials'||data.code==='invalid_credentials'||res.status===400)throw error('Correo o contraseña incorrectos. Revisa tus datos o recupera la contraseña.');throw error('No pudimos iniciar sesión. Intenta nuevamente.')}
  if(!data.access_token||!data.user?.email_confirmed_at||data.user?.is_anonymous)throw error('Usa una cuenta registrada y con correo confirmado.');
  if(!Number.isFinite(data.expires_at))data.expires_at=Math.floor(Date.now()/1000)+Number(data.expires_in);
  sessionStorage.setItem(previewStorage,JSON.stringify(data));return data;
 }
 async function previewRecover(email){
  if(!privatePreview)throw error('Acceso privado requerido.');
  const res=await fetch(cfg.albumUrl+'/auth/v1/recover?redirect_to='+encodeURIComponent(recoveryRedirect),{method:'POST',headers:{apikey:cfg.albumKey,'Content-Type':'application/json'},body:JSON.stringify({email:email.trim()}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw error(res.status===429?'Espera antes de solicitar otro correo.':'No se pudo enviar el correo. Intenta recuperar la contraseña en el álbum.');
 }
 function previewBeginRecovery(email){
  const target=email.trim().toLowerCase();let recoveryToken=null,disposed=false;
  const live=()=>{if(disposed||!privatePreview)throw error('La recuperación ya se cerró.')};
  async function authCall(path,method,body,token){
   live();const r=await fetch(cfg.albumUrl+path,{method,headers:{apikey:cfg.albumKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
   const d=await r.json().catch(()=>({}));if(!r.ok)throw error(r.status===429?'Espera unos minutos antes de intentar de nuevo.':path==='/auth/v1/user'&&method==='PUT'?'No se pudo cambiar la contraseña. Usa una nueva contraseña de al menos 12 caracteres.':'El código o enlace no es válido o ya venció.');return d;
  }
  function parsed(value){
   if(/^\d{6,10}$/.test(value))return {body:{email:target,token:value,type:'recovery'}};
   let u;try{u=new URL(value)}catch{throw error('Pega el código o la dirección completa del enlace.')}
   if(u.origin===cfg.albumUrl&&u.pathname==='/auth/v1/verify'&&u.searchParams.get('type')==='recovery'){
    const token_hash=u.searchParams.get('token')||u.searchParams.get('token_hash');
    if(token_hash&&/^[\w-]{20,256}$/.test(token_hash))return {body:{token_hash,type:'recovery'}};
   }
   if(['https://insertcoinmx.com','https://www.insertcoinmx.com','https://llochua.github.io',new URL(recoveryRedirect).origin].includes(u.origin)){const h=new URLSearchParams(u.hash.slice(1));if(h.get('type')==='recovery'&&/^[\w.-]+$/.test(h.get('access_token')||''))return {token:h.get('access_token')}}
   throw error('El enlace no corresponde al álbum. Solicita uno nuevo.');
  }
  return {async request(){live();recoveryToken=null;await previewRecover(target);live()},
   async update(value,password){live();if(password.length<12)throw error('Usa al menos 12 caracteres.');
    if(!recoveryToken){const v=parsed(value.trim());const result=v.token?{access_token:v.token}:await authCall('/auth/v1/verify','POST',v.body);const t=result.access_token;if(!t)throw error('No se obtuvo una sesión de recuperación.');
     const u=await authCall('/auth/v1/user','GET',null,t);if(String(u?.email||'').toLowerCase()!==target)throw error('El enlace no corresponde a este correo.');
     const access=await api('/functions/v1/shop-live-shipping',{action:'access'},t,'POST','album');if(!access?.allowed)throw error('Esta cuenta no está autorizada para la validación privada.');recoveryToken=t;
    }
    const u=await authCall('/auth/v1/user','PUT',{password},recoveryToken);if(String(u?.email||'').toLowerCase()!==target)throw error('No se pudo verificar el cambio.');
    try{await authCall('/auth/v1/logout?scope=local','POST',{},recoveryToken)}catch{}
    recoveryToken=null;sessionStorage.removeItem(previewStorage);
   },hasVerified:()=>!!recoveryToken,dispose(){disposed=true;recoveryToken=null}};
 }
 async function previewRecoveryCallback(){
  if(!privatePreview)return null;
  const h=new URLSearchParams(location.hash.slice(1));
  if(h.get('type')!=='recovery'&&!h.has('error_code'))return null;
  const token=h.get('access_token')||'';
  history.replaceState(null,'',location.pathname+location.search);
  if(h.has('error_code')||!/^[-.\w]+$/.test(token))throw error('El enlace venció o ya fue utilizado. Solicita otro correo.');
  const response=await fetch(cfg.albumUrl+'/auth/v1/user',{headers:{apikey:cfg.albumKey,Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
  const user=await response.json().catch(()=>({}));
  if(!response.ok||!user.id||!user.email_confirmed_at||user.is_anonymous||!user.email)throw error('No se pudo verificar el enlace de recuperación.');
  const access=await api('/functions/v1/shop-live-shipping',{action:'access'},token,'POST','album');
  if(!access?.allowed)throw error('Esta cuenta no tiene acceso a la compra privada.');
  const flow=previewBeginRecovery(user.email);
  let secret=token;
  const wrapped={async update(_value,password){if(!secret&&!flow.hasVerified())throw error('Solicita un enlace nuevo.');await flow.update(recoveryRedirect+'#type=recovery&access_token='+encodeURIComponent(secret),password);secret='';try{await previewSignIn(user.email,password)}catch{}},hasVerified:()=>flow.hasVerified(),dispose(){secret='';flow.dispose()}};
  return {email:user.email,flow:wrapped};
 }
 async function previewSignIn(email,password){
  sessionStorage.removeItem(previewStorage);
  try{const s=await previewToken('password',{email:email.trim(),password});const access=await api('/functions/v1/shop-live-shipping',{action:'access'},s.access_token,'POST','album');if(!access?.allowed)throw error('Esta cuenta no tiene acceso a la compra privada.');}
  catch(e){sessionStorage.removeItem(previewStorage);throw e}
 }

 function albumSession(allowExpired=false){
  if(!albumOrigin&&!privatePreview)return null;
  try{const raw=JSON.parse((privatePreview?sessionStorage.getItem(previewStorage):localStorage.getItem(albumStorage))||'null'),u=raw?.user;
   if(typeof raw?.access_token!=='string'||!u?.id||u.is_anonymous===true||!u.email_confirmed_at||(u.user_metadata?.icmx_guest_upgrade===true&&u.user_metadata?.icmx_guest_password_set!==true))return null;
   if(!allowExpired&&(!Number.isFinite(raw.expires_at)||raw.expires_at*1000<=Date.now()+30000))return null;
   return raw;
  }catch{return null}
 }
 let albumRefresh=null;
 async function ensureAlbumSession(){
  if(albumSession())return true;if(!albumSession(true))return false;
  if(!albumRefresh)albumRefresh=(async()=>{try{
   if(privatePreview){await previewToken('refresh_token',{refresh_token:albumSession(true).refresh_token});return !!albumSession()}
   const sdk=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm');
   const client=sdk.createClient(cfg.albumUrl,cfg.albumKey,{auth:{storageKey:albumStorage,persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
   const {data,error}=await client.auth.getSession();return !error&&!!data.session&&!!albumSession();
  }catch{return false}finally{albumRefresh=null}})();
  return albumRefresh;
 }
 async function checkoutAuth(){

  if(await ensureAlbumSession())return {token:albumSession().access_token,source:'album'};
  throw error('Inicia sesión en el álbum para continuar.','AUTH_REQUIRED');
 }

 const error=(message,code='')=>Object.assign(new Error(message),{code});
 let session=null, renewing=null, revision=0;
 try{const raw=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(typeof raw?.access_token==='string'&&typeof raw?.refresh_token==='string'&&Number.isFinite(raw.expiresAt))session=raw}catch{}
 const listeners=new Set(), channel=typeof BroadcastChannel==='function'?new BroadcastChannel('icmx-shop-live-remote-'+url):null;
 const emit=()=>listeners.forEach(fn=>fn());
 if(channel)channel.onmessage=emit;
 function persist(value){session=value;try{if(value)sessionStorage.setItem(storageKey,JSON.stringify(value));else sessionStorage.removeItem(storageKey)}catch{}}
 function clear(){revision++;persist(null)}
 async function api(path,body,token,method='POST',source='lab'){
  if(!configured)throw error('La conexión de la tienda no está configurada.','CONFIG');
  let response;
  try{response=await fetch(url+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(source==='album'?{'x-icmx-identity':'album'}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})}),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(path.startsWith('/functions/')?60000:15000)})}
  catch{throw error('No se pudo conectar con la tienda. Intenta nuevamente.','NETWORK')}
  let data=null;try{data=await response.json()}catch{}
  if(!response.ok){
   const code=data?.code||data?.error_code||String(response.status);
   if(response.status===429){if(path==='/auth/v1/recover'&&code==='over_email_send_rate_limit')throw error('Se alcanzó el límite de correos de recuperación de la tienda. No vuelvas a solicitarlo por ahora.','RATE_LIMIT');throw error('Hay demasiadas solicitudes. Intenta más tarde.','RATE_LIMIT');}
   if(path==='/auth/v1/verify')throw error('El código o enlace no es válido o ya venció. Solicita uno nuevo.','RECOVERY_INVALID');
   if(path==='/auth/v1/recover')throw error('No se pudo solicitar el correo de recuperación. Intenta nuevamente.','RECOVERY_EMAIL');
   if(path==='/auth/v1/user'&&method==='PUT')throw error('No fue posible actualizar la contraseña. Usa una contraseña diferente, de al menos 12 caracteres.','RECOVERY_PASSWORD');
   if(response.status===401)throw error('Sesión inválida o vencida. Inicia sesión.','AUTH_REQUIRED');
   if(response.status===403||code==='42501')throw error(source==='album'?'Tu cuenta no tiene acceso a ese pedido.':'Esta cuenta no tiene acceso al administrador de la tienda.','DENIED');
   throw error(path.startsWith('/auth/')?'No se pudo iniciar sesión con esas credenciales.':(typeof data?.message==='string'?data.message.slice(0,220):'No se pudo completar la operación.'),code);
  }
  return data;
 }
 function sessionFrom(data){if(typeof data?.access_token!=='string'||typeof data?.refresh_token!=='string'||!Number.isFinite(Number(data.expires_in)))throw error('Respuesta de sesión inválida.','AUTH_REQUIRED');return {access_token:data.access_token,refresh_token:data.refresh_token,expiresAt:Date.now()+Number(data.expires_in)*1000}}
 async function token(){
  if(!session)throw error('Inicia sesión en Administrador para realizar pedidos de la tienda.','AUTH_REQUIRED');
  if(session.expiresAt>Date.now()+60000)return session.access_token;
  if(!renewing){
   const version=revision, refreshToken=session.refresh_token;
   renewing=(async()=>{try{const next=sessionFrom(await api('/auth/v1/token?grant_type=refresh_token',{refresh_token:refreshToken}));if(version!==revision)throw error('Sesión cerrada.','AUTH_REQUIRED');persist(next);return next.access_token}catch(e){if(version===revision)clear();throw e}finally{renewing=null}})();
  }
  return renewing;
 }
 async function rpc(name,args={},auth=false){try{return await api('/rest/v1/rpc/icmx_live_shop_'+name,args,auth?await token():null)}catch(e){if(auth&&['AUTH_REQUIRED','DENIED'].includes(e.code))clear();throw e}}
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
     await api('/rest/v1/rpc/icmx_live_shop_admin',{},result.access_token);live();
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
  hasSession:()=>!!session||!!albumSession(),
  albumOrigin,privatePreview,previewSignIn,previewRecover,previewBeginRecovery,previewRecoveryCallback,ensureAlbumSession,checkoutIdentityKey:()=>albumSession()?.user?.id?'album:'+albumSession().user.id:'none',
  signIn,signOut,beginRecovery,
  getCatalog:()=>rpc('catalog'),
  getAdmin:()=>rpc('admin',{},true),
  quoteShipping:async(x)=>{const a=await checkoutAuth();return api('/functions/v1/shop-live-shipping',{...x,action:'quote'},a.token,'POST',a.source)},
  placeShipping:async(x)=>{const a=await checkoutAuth();const r=await api('/functions/v1/shop-live-shipping',{...x,action:'place'},a.token,'POST',a.source);channel?.postMessage('change');emit();return r},
  salesStatus:async()=>{if(!albumOrigin&&!privatePreview)return rpc('status');const a=await checkoutAuth();return (await api('/functions/v1/shop-live-shipping',{action:'access'},a.token,'POST',a.source)).allowed===true}, buyerEmail:()=>albumSession()?.user?.email||'',
  readiness:async()=>api('/functions/v1/shop-live-shipping',{action:'readiness'},await token()),
  quoteCheck:async()=>api('/functions/v1/shop-live-shipping',{action:'quote_check'},await token()),
  card:async(args)=>{const a=(args.action==='status'&&args.admin===true&&session)?{token:await token(),source:'lab'}:await checkoutAuth();const r=await api('/functions/v1/shop-live-card',args,a.token,'POST',a.source);channel?.postMessage('change');emit();return r},
  saveProduct:x=>mutate('save',{p_id:x.id,p_price:x.price,p_active:x.active,p_on_hand:x.onHand,p_offer_price:x.offerPrice??null}),
  cancelUnpaidCard:async(id)=>{const a=await checkoutAuth();return api('/functions/v1/shop-live-shipping',{action:'cancel_card',orderId:id},a.token,'POST',a.source)},
  manualStatus:async(id)=>{const a=await checkoutAuth();return api('/functions/v1/shop-live-shipping',{action:'manual_status',orderId:id},a.token,'POST',a.source)},
  reviewManual:(id,status,reference)=>mutate('manual_review',{p_id:id,p_status:status,p_reference:reference||null}),
  recordShipment:(id,carrier,tracking)=>mutate('record_shipment',{p_id:id,p_carrier:carrier,p_tracking:tracking}),
  subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}
 };
})(globalThis);
