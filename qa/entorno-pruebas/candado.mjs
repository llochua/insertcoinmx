// Candado: importar este archivo antes que cualquier otro. Este proceso solo puede abrir conexiones a la propia máquina.
import net from 'node:net';import dns from 'node:dns';import dgram from 'node:dgram';import {syncBuiltinESMExports} from 'node:module';import fs from 'node:fs';import path from 'node:path';
import {PROD} from './config.mjs';
const local=h=>h===undefined||h==='localhost'||h==='::1'||/^127\.\d+\.\d+\.\d+$/.test(h);
export class Candado extends Error{constructor(m){super('CANDADO: '+m);this.name='Candado'}}
export const bloqueos=[];
const abrir=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...a){
 const o=Array.isArray(a[0])?a[0][0]:a[0],host=typeof o==='object'&&o?o.host:typeof a[1]==='string'?a[1]:undefined,socketLocal=typeof o==='object'&&o?.path;
 if(!socketLocal&&!local(host)){bloqueos.push(host);throw new Candado('conexión bloqueada a '+host)}
 return abrir.apply(this,a);
};
const buscar=dns.lookup;
dns.lookup=function(h,...r){if(!local(h)){bloqueos.push(h);const cb=r.at(-1);return process.nextTick(cb,new Candado('consulta bloqueada a '+h))}return buscar.call(this,h,...r)};
const pedir=globalThis.fetch;
globalThis.fetch=async(u,o)=>{const h=new URL(typeof u==='string'?u:u.url??String(u)).hostname;if(!local(h)){bloqueos.push(h);throw new Candado('petición bloqueada a '+h)}return pedir(u,o)};
// Otras vías de salida que las pruebas no necesitan.
const negar=via=>()=>{bloqueos.push(via);throw new Candado('vía bloqueada: '+via)};
for(const k of Object.keys(dns.promises))if(/^(lookup|resolve|reverse)/.test(k))dns.promises[k]=async()=>negar('dns')();
for(const k of Object.keys(dns))if(/^(resolve|reverse)/.test(k))dns[k]=negar('dns');
dgram.Socket.prototype.send=dgram.Socket.prototype.connect=negar('udp');
globalThis.WebSocket=class{constructor(){negar('websocket')()}};
syncBuiltinESMExports();

const rastros=()=>[PROD.tienda,PROD.album,...PROD.llaves];
export function revisarTexto(nombre,s,{proveedores=true}={}){
 for(const x of [...rastros(),...(proveedores?PROD.proveedores:[])])if(s.includes(x))throw new Candado(nombre+' contiene una dirección o llave de producción ('+x.slice(0,14)+'…)');
}
export function revisarCarpeta(dir){let n=0;for(const f of fs.readdirSync(dir,{recursive:true})){const p=path.join(dir,f);if(fs.statSync(p).isFile()){revisarTexto(f,fs.readFileSync(p,'utf8'));n++}}return n}
// Ninguna variable del sistema puede traer credenciales ni direcciones de producción.
export function revisarVariables(env=process.env){
 for(const [k,v] of Object.entries(env)){
  if(rastros().some(x=>String(v).includes(x)))throw new Candado('la variable '+k+' apunta a producción');
  if(/^(MP_|SKYDROPX_|SHOP_RESEND|RESEND_|SUPABASE_ACCESS|SUPABASE_DB|SUPABASE_SERVICE|ICMX_)/.test(k))throw new Candado('la variable '+k+' no debe existir en este entorno');
 }
}
export function revisarEntorno(e){
 for(const p of ['tienda','album']){
  for(const k of ['url','db'])if(!local(new URL(e[p][k]).hostname))throw new Candado(p+'.'+k+' no es una dirección local');
 }
 if(e.tienda.url===e.album.url||e.tienda.db===e.album.db)throw new Candado('tienda y álbum deben ser instancias separadas');
 revisarTexto('entorno.json',JSON.stringify(e));
}
