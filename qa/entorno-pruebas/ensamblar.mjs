// Arma la copia de prueba: mismo código, solo cambian las direcciones. Si algo de producción queda, se detiene.
import {revisarTexto,revisarCarpeta,Candado} from './candado.mjs';
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
import {AQUI,REPO,ARMADO,PROD,PUERTOS,FUNCIONES} from './config.mjs';
export const sha=s=>createHash('sha256').update(s).digest('hex');
const P='http://127.0.0.1:'+PUERTOS.proveedores;
export const cambios=e=>[
 ['https://'+PROD.tienda+'.supabase.co',e.tienda.url],['https://'+PROD.album+'.supabase.co',e.album.url],
 [PROD.llaves[0],e.tienda.anon],[PROD.llaves[1],e.album.anon],
 ['https://api.mercadopago.com',P+'/mp'],['https://api.mercadolibre.com',P+'/ml'],['https://api-pro.skydropx.com',P+'/sky'],['https://api.resend.com',P+'/resend'],
];
// Dentro de la base del álbum, la tienda se alcanza por la red interna de contenedores.
export const cambiosSql=e=>[['https://'+PROD.tienda+'.supabase.co',e.puente],[PROD.llaves[0],e.tienda.anon]];
export const aplicar=(s,l)=>l.reduce((t,[a,b])=>t.replaceAll(a,b),s);
export const deshacer=(s,l)=>[...l].reverse().reduce((t,[a,b])=>t.replaceAll(b,a),s);
export const ORIGEN={produccion:path.join(AQUI,'funciones-produccion'),candidata:path.join(REPO,'qa/staged-shop-public-checkout')};
export function armarFunciones(e){
 fs.rmSync(ARMADO,{recursive:true,force:true});const resumen=[],l=cambios(e);
 for(const [v,dir] of Object.entries(ORIGEN))for(const f of Object.values(FUNCIONES))for(const a of fs.readdirSync(path.join(dir,f))){
  const s=fs.readFileSync(path.join(dir,f,a),'utf8'),t=aplicar(s,l);
  revisarTexto(v+'/'+f+'/'+a,t);
  if(deshacer(t,l)!==s)throw new Candado(f+': la copia de prueba no equivale al original');
  const A=s.split('\n'),B=t.split('\n');resumen.push({variante:v,funcion:f,archivo:a,sha256:sha(s),lineas:A.length,lineasCambiadas:A.filter((x,i)=>x!==B[i]).length});
  fs.mkdirSync(path.join(ARMADO,v,f),{recursive:true});fs.writeFileSync(path.join(ARMADO,v,f,a),t);
 }
 revisarCarpeta(ARMADO);return resumen;
}
export function sql(e,carpeta){
 const d=path.join(AQUI,'sql',carpeta);
 return fs.readdirSync(d).filter(f=>f.endsWith('.sql')).sort().map(f=>{
  let t=aplicar(fs.readFileSync(path.join(d,f),'utf8'),cambiosSql(e));revisarTexto(f,t);return [f,t]});
}
// Identifica exactamente qué se probó: candidata y pruebas. El veredicto lo vuelve a calcular.
export function identidad(){
 const h=(dir,quitar=()=>false)=>sha(fs.readdirSync(dir,{recursive:true}).map(String).filter(f=>!quitar(f)&&fs.statSync(path.join(dir,f)).isFile()).sort().map(f=>f+':'+sha(fs.readFileSync(path.join(dir,f)))).join('\n'));
 return {candidata:h(ORIGEN.candidata),pruebas:h(AQUI,f=>/^(node_modules|\.armado|\.reporte|\.temp|entorno\.json|package-lock\.json)/.test(f))};
}
export const sqlCandidata=()=>['shop_live_postal_catalog.sql','shop_live_order_link.sql','shop_live_hold_limit.sql','shop_live_checkout_hold.sql'].map(f=>[f,fs.readFileSync(path.join(ORIGEN.candidata,'sql',f),'utf8')]);
