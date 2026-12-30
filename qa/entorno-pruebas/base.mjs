// Utilidades de las pruebas: sesiones, compras, base de datos y auditoría de existencias.
import './candado.mjs';
import {spawn} from 'node:child_process';import path from 'node:path';import {createHash,createHmac,randomUUID} from 'node:crypto';import pg from 'pg';
import {ARMADO,FUNCIONES,PUERTOS,PUENTE} from './config.mjs';import {estado,limpiar} from './proveedores.mjs';
export const id=randomUUID;
export class Falla extends Error{}
export class Pendiente extends Error{}   // la función a probar todavía no existe en esta versión
export const espera=(ok,obtenido)=>{if(!ok)throw new Falla(obtenido)};
// Un rechazo solo cuenta si es por la regla que se prueba: ni límite de intentos, ni sesión caída, ni error del servidor.
const pide=(r,buenos,que)=>{if(r.ok)throw new Falla(que);if(!buenos.includes(r.s)||r.d?.code==='42601'||r.d?.code==='PGRST202'&&!buenos.includes(406))throw Error('rechazo por un motivo inesperado: '+r.s+' '+JSON.stringify(r.d))};
export const rechaza=(r,que)=>pide(r,r.publica?[400,409]:[400,403,404,409,422],que); // regla del negocio
export const niega=(r,que)=>pide(r,[401,403],que);                                 // falta de permiso
export const oculta=(r,que)=>pide(r,[401,403,404,406],que);                        // no existe para el público
export const E={};                    // entorno activo
export const db={};                   // conexiones de preparación (no pasan por la tienda)
pg.types.setTypeParser(20,Number);
export function conectar(e){Object.assign(E,e);for(const p of ['tienda','album']){const pool=new pg.Pool({connectionString:e[p].db,max:6});db[p]=async(s,v)=>(await pool.query(s,v)).rows;db[p].pool=pool}}

// ---------- funciones reales ----------
let procesos=[];
export const deno=process.env.DENO_BIN||'deno';
const red=()=>['tienda','album'].map(p=>new URL(E[p].url).host).concat('127.0.0.1:'+PUERTOS.proveedores,...Object.keys(FUNCIONES).map(k=>'127.0.0.1:'+PUERTOS[k])).join(',');
export const permisos=()=>['run','--no-prompt','--no-check','--no-remote','--no-npm','--no-config','--allow-env','--allow-net='+red()];
export const ambiente=puerto=>({PATH:process.env.PATH,HOME:process.env.HOME,NO_COLOR:'1',SUPABASE_URL:E.tienda.url,SUPABASE_SERVICE_ROLE_KEY:E.tienda.service,MP_LIVE_ACCESS_TOKEN:'prueba-mp',SKYDROPX_LIVE_CLIENT_ID:'prueba',SKYDROPX_LIVE_CLIENT_SECRET:'prueba',SHOP_RESEND_API_KEY:'re_prueba',DENO_SERVE_ADDRESS:'tcp:127.0.0.1:'+puerto});
export async function encender(variante){
 await apagar();
 // Si otro proceso ya ocupa el puerto, las pruebas hablarían con una versión equivocada.
 for(const k of Object.keys(FUNCIONES)){let viejo=true;try{await fetch('http://127.0.0.1:'+PUERTOS[k],{method:'OPTIONS'})}catch{viejo=false}if(viejo)throw Error('el puerto '+PUERTOS[k]+' ya está ocupado: cierra la corrida anterior')}
 for(const [k,f] of Object.entries(FUNCIONES)){const p=spawn(deno,[...permisos(),path.join(ARMADO,variante,f,'index.ts')],{env:ambiente(PUERTOS[k]),stdio:['ignore','pipe','pipe']});p.salida='';for(const s of [p.stdout,p.stderr])s.on('data',d=>p.salida+=d);procesos.push(p)}
 for(const [i,k] of Object.keys(FUNCIONES).entries()){for(let n=0;;n++){if(procesos[i].exitCode!==null)throw Error('se cerró '+k+': '+procesos[i].salida);try{await fetch('http://127.0.0.1:'+PUERTOS[k],{method:'OPTIONS'});break}catch{if(n>100)throw Error('no arrancó '+k+': '+procesos[i].salida);await new Promise(r=>setTimeout(r,100))}}}
}
export const matar=()=>procesos.forEach(p=>p.kill('SIGKILL'));
export async function apagar(){await Promise.all(procesos.map(p=>new Promise(ok=>{if(p.exitCode!==null)return ok();p.on('exit',ok);p.kill('SIGKILL')})));procesos=[]}

// ---------- peticiones ----------
async function pedir(url,o){const r=await fetch(url,o);let d=null;const t=await r.text();try{d=JSON.parse(t)}catch{d=t||null}return {s:r.status,ok:r.ok,d}}
const post=(url,h,b)=>pedir(url,{method:'POST',headers:{'content-type':'application/json',...h},body:JSON.stringify(b)});
const fn=k=>(s,b,h={})=>post('http://127.0.0.1:'+PUERTOS[k],{...(s?{authorization:'Bearer '+s.token,'x-icmx-identity':s.origen||'album'}:{}),...h},b);
export const envio=fn('envio'),tarjeta=fn('tarjeta'),correo=()=>post('http://127.0.0.1:'+PUERTOS.correo,{},{});
// Llamada directa a la base por la puerta pública, como lo haría un atacante con la llave del sitio.
export const rpc=(p,token,f,args={})=>post(E[p].url+'/rest/v1/rpc/'+f,{apikey:E[p].anon,authorization:'Bearer '+(token||E[p].anon)},args).then(r=>({...r,publica:true}));
export const tabla=(p,token,t,esquema)=>pedir(E[p].url+'/rest/v1/'+t+'?limit=1',{headers:{apikey:E[p].anon,authorization:'Bearer '+(token||E[p].anon),...(esquema?{'accept-profile':esquema}:{})}});

// ---------- personas ----------
let serie=0;
const alta=async(p,b)=>{const r=await post(E[p].url+'/auth/v1/signup',{apikey:E[p].anon},b);const s=r.d?.session||r.d,u=r.d?.user;if(!s?.access_token||!u?.id)throw Error('no se creó la sesión de prueba: '+r.s+' '+JSON.stringify(r.d));return {token:s.access_token,uid:u.id}};
// jugador=false: visitante que nunca entró al álbum (solo compra en la versión candidata).
export async function invitado({jugador=true}={}){const s=await alta('album',{});if(jugador)await db.album('insert into private_sync.guest_public_identities(user_id,ini,handle) values($1,$2,$3)',[s.uid,'QAA','QA'+(++serie)]);return {...s,tipo:'invitado'}}
export async function registrado(){return {...await alta('album',{email:`qa${++serie}.${id().slice(0,8)}@example.test`,password:'Prueba-'+id()}),tipo:'registrado'}}
export async function cuentaTienda(admin=false){const s=await alta('tienda',{email:`op${++serie}.${id().slice(0,8)}@example.test`,password:'Prueba-'+id()});if(admin){await db.tienda('delete from shop_live.admins');await db.tienda('insert into shop_live.admins values($1)',[s.uid])}return {...s,origen:'lab'}}
export const entrega=(o={})=>{const n=String(++serie).padStart(4,'0');return {name:'Prueba Sintetica',email:`compra${n}@example.test`,phone:'555100'+n,postalCode:'64000',state:'Nuevo León',city:'Monterrey',colony:'Centro',street:'Calle Prueba '+n,number:'1',interior:'',reference:'Datos falsos',...o}};

// ---------- cartas ----------
export async function bonus(s,pct=20,{dias=30}={}){const [r]=await db.album("insert into private_sync.bonus_cards(user_id,pct,pack_id,expires_at) values($1,$2,'qa',now()+make_interval(days=>$3)) returning id",[s.uid,pct,dias]);return r.id}
export async function gratis(s,{dias=7}={}){const c=id();await db.album("insert into private_sync.bonus_free_cards(id,user_id,pack_id,expires_at) values($1,$2,'qa',now()+make_interval(days=>$3))",[c,s.uid,dias]);return c}

// ---------- compra ----------
export const PRECIO=29900;
export const art=(i,size,qty)=>({id:i,size,qty});
const sub=items=>items.reduce((n,x)=>n+x.qty*PRECIO,0);
export const cotizar=(s,items,d,o={})=>envio(s,{action:'quote',items,expectedSubtotal:sub(items),delivery:d,...o});
export async function apartar(s,items,o={}){
 const d=o.entrega||entrega(),q=o.cotizacion||await cotizar(s,items,d);if(!q.ok)return {...q,etapa:'cotizar'};
 const requestId=o.pedido||id(),b={action:'place',requestId,method:o.metodo||'transfer',items,expectedSubtotal:sub(items),delivery:d,ticket:q.d.ticket,rateId:q.d.rates[0].rateId,...(o.bonus?{bonusId:o.bonus}:{}),...(o.gratis?{freeId:o.gratis}:{}),...o.extra};
 const r=await envio(s,b);return {...r,etapa:'apartar',pedido:requestId,cotizacion:q,entrega:d,cuerpo:b};
}
export const debe=r=>{if(!r.ok)throw Error('la preparación de la prueba no pudo apartar: '+r.etapa+' '+r.s+' '+JSON.stringify(r.d));return r};
export const pagar=(s,p,caso='aprobado',o={})=>tarjeta(s,{action:'pay',orderId:p,token:'tok_'+caso+'_'+id().slice(0,8),methodId:'visa',type:'credit_card',installments:1,...o});
export const consultar=(s,p)=>tarjeta(s,{action:'status',orderId:p});
export const confirmar=(admin,p,ref='REF '+id().slice(0,8),st='confirmed')=>rpc('tienda',admin.token,'icmx_live_shop_manual_review',{p_id:p,p_status:st,p_reference:ref});
export const pedido=async p=>(await db.tienda('select * from shop_live.orders where id=$1',[p]))[0];
export const existencias=async(i,size)=>(await db.tienda('select on_hand,reserved from shop_live.inventory where product_id=$1 and size=$2',[i,size]))[0];
export const surtir=(i,size,n)=>db.tienda('update shop_live.inventory set on_hand=$3 where product_id=$1 and size=$2',[i,size,n]).then(()=>{inicial[i+size]=n});
// Mueve el reloj del pedido hacia atrás en lugar de esperar horas.
export const envejecer=(p,minutos)=>db.tienda('update shop_live.orders set created_at=created_at-make_interval(secs=>$2),updated_at=updated_at-make_interval(secs=>$2),expires_at=expires_at-make_interval(secs=>$2) where id=$1',[p,minutos*60]);
// Adelanta el reloj de toda la tienda: pedidos y topes de cotización.
export const avanzar=async m=>{await db.tienda('update shop_live.orders set created_at=created_at-make_interval(secs=>$1),updated_at=updated_at-make_interval(secs=>$1),expires_at=expires_at-make_interval(secs=>$1)',[m*60]);await db.tienda('update shop_live.buyer_quote_limits set window_start=window_start-make_interval(secs=>$1)',[m*60]);if((await db.tienda("select to_regclass('shop_live.checkout_holds') is not null x"))[0].x)await db.tienda('update shop_live.checkout_holds set held_from=held_from-make_interval(secs=>$1),expires_at=expires_at-make_interval(secs=>$1),window_start=window_start-make_interval(secs=>$1)',[m*60])};
export const catalogo=()=>rpc('tienda',null,'icmx_live_shop_catalog');
export const llaveTienda=(uso,datos)=>{const d=Buffer.from(JSON.stringify(datos)).toString('base64url');return d+'.'+createHmac('sha256',uso+':'+E.tienda.service).update(d).digest('base64url')};
export const huella=s=>createHash('md5').update(s.replace(/\s+/g,'')).digest('hex');
export const varios=(n,f)=>Promise.all(Array.from({length:n},(_,i)=>f(i)));

// ---------- estado limpio y auditoría ----------
let inicial={};
export async function limpiarTodo(){
 limpiar();
 await db.tienda('truncate shop_live.orders,shop_live.mail_outbox,shop_live.shipment_corrections,shop_live.order_archive,shop_live.free_prizes,shop_live.bonus_retirements_v25,shop_live.buyer_quote_limits,shop_live.inventory,shop_live.products cascade');
 if((await db.tienda("select to_regclass('shop_live.checkout_holds') is not null x"))[0].x)await db.tienda('truncate shop_live.checkout_holds');
 if((await db.tienda("select to_regclass('shop_live.expired_hold_items') is not null x"))[0].x)await db.tienda('truncate shop_live.expired_hold_items,shop_live.held_item_time,shop_live.postal_lookup_limits');
 await db.album('truncate private_sync.bonus_cards,private_sync.bonus_free_cards,private_sync.pack_issues');
 await db.tienda(`insert into shop_live.products(id,name,price) select 'qa_'||l,'Prueba '||upper(l),${PRECIO} from unnest(array['a','b','c']) l`);
 await db.tienda("insert into shop_live.inventory(product_id,size,on_hand) select 'qa_'||l,t,20 from unnest(array['a','b','c']) l cross join unnest(array['S','M','L','XL']) t");
 inicial={};for(const l of 'abc')for(const t of ['S','M','L','XL'])inicial['qa_'+l+t]=20;
}
// Después de cada prueba: lo apartado y lo vendido deben cuadrar pieza por pieza con los pedidos.
export async function auditar(){
 const inv=await db.tienda('select product_id||size k,on_hand,reserved from shop_live.inventory'),o=await db.tienda("select x->>'id' i,x->>'size' t,(x->>'qty')::int q,status from shop_live.orders,jsonb_array_elements(items) x"),mal=[];
 // Lo apartado al entrar al checkout (solo candidata) también cuenta como apartado.
 const h=(await db.tienda("select to_regclass('shop_live.checkout_holds') is not null x"))[0].x?await db.tienda("select x->>'id' i,x->>'size' t,(x->>'qty')::int q from shop_live.checkout_holds,jsonb_array_elements(items) x where items is not null"):[];
 for(const r of inv){const enReloj=h.filter(x=>x.i+x.t===r.k).reduce((a,x)=>a+x.q,0),mios=o.filter(x=>x.i+x.t===r.k),n=(...st)=>mios.filter(x=>st.includes(x.status)).reduce((a,x)=>a+x.q,0);
  if(r.reserved!==n('pending')+enReloj)mal.push(`${r.k}: ${r.reserved} apartadas, ${n('pending')} en pedidos pendientes y ${enReloj} en checkout`);
  if(r.on_hand!==inicial[r.k]-n('confirmed','shipped'))mal.push(`${r.k}: quedan ${r.on_hand}, deberían ser ${inicial[r.k]-n('confirmed','shipped')}`)}
 if(estado.inesperadas.length)mal.push('llamadas no previstas a proveedores: '+estado.inesperadas.splice(0).join(', '));
 return mal;
}
// ---------- registro ----------
export const pruebas=[];
export const prueba=(clave,familia,titulo,gravedad,esperado,correr,variantes=['produccion','candidata'])=>pruebas.push({clave,familia,titulo,gravedad,esperado,correr,variantes});
export {estado,PUENTE};
