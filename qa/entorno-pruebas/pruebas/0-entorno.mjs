import {prueba,espera,db,E,permisos,ambiente,deno,huella,estado} from '../base.mjs';
import {bloqueos,revisarTexto,revisarVariables} from '../candado.mjs';import {cambiosSql,deshacer} from '../ensamblar.mjs';import {PROD,AQUI} from '../config.mjs';
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';
const F='0. Entorno y candado';const H=JSON.parse(fs.readFileSync(path.join(AQUI,'huellas-produccion.json')));
const Q=(filtro)=>`select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' f,p.prosrc s,concat_ws('|',p.prosecdef,has_function_privilege('anon',p.oid,'execute'),has_function_privilege('authenticated',p.oid,'execute'),has_function_privilege('service_role',p.oid,'execute')) a from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind='f' and ${filtro}`;
const b=s=>s.replace(/\bt\b/g,'true').replace(/\bf\b/g,'false');
const compara=(filas,ref,quitar=[])=>{const m=new Map(filas.map(r=>[r.f,huella(quitar.length?deshacer(r.s,quitar):r.s)+'|'+b(r.a)])),mal=[];for(const [k,v] of Object.entries(ref)){if(!m.has(k))mal.push('falta '+k);else if(m.get(k)!==v)mal.push('distinta '+k+' '+m.get(k).slice(33)+' vs '+v.slice(33));m.delete(k)}return [mal,[...m.keys()]]};
prueba('ENT-01',F,'La tienda de prueba es idéntica a producción','Crítica','65 funciones con el mismo código y los mismos permisos; mismos disparadores, restricciones e índices',async()=>{
 const [mal,extra]=compara(await db.tienda(Q("(n.nspname='shop_live' or (n.nspname='public' and p.proname like 'icmx_live_%'))")),H.tienda.funciones);
 const L=async(s,k)=>{const a=(await db.tienda(s)).map(r=>r.d);for(const x of H.tienda[k])if(!a.includes(x))mal.push('falta '+k+': '+x);for(const x of a)if(!H.tienda[k].includes(x))extra.push(k+': '+x)};
 await L("select pg_get_triggerdef(t.oid) d from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='shop_live' and not t.tgisinternal",'disparadores');
 await L("select c.relname||': '||pg_get_constraintdef(k.oid) d from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='shop_live' and k.contype<>'n'",'restricciones');
 await L("select indexdef d from pg_indexes where schemaname='shop_live'",'indices');
 espera(!mal.length&&!extra.length,[...mal,...extra.map(x=>'sobra '+x)].join('; '));return '65 de 65 funciones idénticas, permisos incluidos; 5 disparadores, 48 restricciones y 25 índices iguales'},['produccion']);
prueba('ENT-02',F,'Las cartas del álbum son idénticas a producción','Crítica','15 funciones de BONUS y Gratis con el mismo código y permisos',async()=>{
 const [mal]=compara(await db.album(Q("n.nspname in ('public','private_sync') and p.proname ~ '(bonus|icmx_my_free|buyer_kind)'")),H.album.funciones,cambiosSql(E));espera(!mal.length,mal.join('; '));return '15 de 15 funciones idénticas; solo cambia la dirección de la tienda'},['produccion']);
prueba('ENT-03',F,'Las funciones de servidor solo cambian de dirección','Crítica','El único cambio es la dirección de Supabase y de los proveedores',async({v})=>{
 const a=E.armado.filter(x=>x.variante===v);espera(a.length===4&&a.every(x=>x.lineasCambiadas<=8),JSON.stringify(a));return a.filter(x=>x.archivo==='index.ts').map(x=>`${x.funcion}: ${x.lineasCambiadas} de ${x.lineas} líneas`).join('; ')});
prueba('ENT-04',F,'El proceso de pruebas no puede salir a internet','Crítica','Bloquea ambos Supabase de producción, los proveedores y cualquier otro sitio, antes de abrir la conexión',async()=>{
 const net=await import('node:net'),sitios=[PROD.tienda+'.supabase.co',PROD.album+'.supabase.co','db.'+PROD.tienda+'.supabase.co',...PROD.proveedores,'example.com'];
 for(const h of sitios){const n=bloqueos.length;let ok=false;try{await fetch('https://'+h)}catch(e){ok=/CANDADO/.test(e.message)}espera(ok&&bloqueos.length>n,'salió una petición a '+h);
  ok=false;try{net.connect(443,h)}catch(e){ok=/CANDADO/.test(e.message)}espera(ok,'se abrió una conexión a '+h)}
 return sitios.length+' destinos bloqueados por petición y por conexión directa'},['produccion']);
prueba('ENT-05',F,'Las funciones de servidor no pueden salir a internet','Crítica','Deno niega la salida a ambos Supabase de producción y a los proveedores reales',async()=>{
 const sitios=[PROD.tienda+'.supabase.co',PROD.album+'.supabase.co',...PROD.proveedores];const f=path.join(AQUI,'.armado-salida.ts');
 fs.writeFileSync(f,`const r=[];for(const h of ${JSON.stringify(sitios)}){try{await fetch('https://'+h);r.push('SALIO')}catch(e){r.push(e.name)}}console.log(JSON.stringify(r))`);
 try{const x=spawnSync(deno,[...permisos(),f],{env:ambiente(9199)});const r=JSON.parse(x.stdout.toString()||'[]');espera(r.length===sitios.length&&r.every(n=>n==='NotCapable'||n==='PermissionDenied'),x.stdout+' '+x.stderr);return r.length+' destinos negados con los mismos permisos que usan las funciones'}finally{fs.rmSync(f,{force:true})}},['produccion']);
prueba('ENT-06',F,'Las bases de datos no pueden llegar a producción','Crítica','Una petición hecha desde la base no obtiene respuesta de producción ni de internet',async()=>{
 for(const h of [PROD.tienda+'.supabase.co',PROD.album+'.supabase.co','example.com']){let st;try{st=(await db.album("select status s from extensions.http(('GET',$1,null,null,null)::extensions.http_request)",['https://'+h+'/']))[0].s}catch(e){st='bloqueada'}espera(st==='bloqueada','la base recibió '+st+' de '+h)}
 const [c]=await db.album("select status s from extensions.http(('POST',$1,array[extensions.http_header('apikey',$2)],'application/json','{\"p_id\":\"00000000-0000-4000-8000-000000000000\"}')::extensions.http_request)",[E.puente+'/rest/v1/rpc/icmx_live_bonus_used',E.tienda.anon]);espera(c.s===200,'la base tampoco llega a la tienda de prueba ('+c.s+'): el bloqueo no demuestra nada');
 return 'Las 3 peticiones quedaron bloqueadas; la misma herramienta sí llega a la tienda de prueba'},['produccion']);
prueba('ENT-07',F,'El candado detecta una configuración peligrosa','Crítica','Se detiene si aparece una dirección, llave o credencial de producción',async()=>{
 const casos=[()=>revisarTexto('x','https://'+PROD.tienda+'.supabase.co'),()=>revisarTexto('x','https://'+PROD.album+'.supabase.co'),()=>revisarTexto('x',PROD.llaves[0]),()=>revisarTexto('x','https://api.resend.com/emails'),()=>revisarVariables({MP_LIVE_ACCESS_TOKEN:'x'}),()=>revisarVariables({OTRA:'postgres://db.'+PROD.album+'.supabase.co'})];
 let n=0;for(const c of casos){try{c()}catch{n++}}espera(n===casos.length,n+' de '+casos.length+' detectados');return n+' de '+n+' configuraciones peligrosas detenidas'},['produccion']);
