/**
 * Insert Coin MX — motor matemático de colección y popularidad (v1).
 * Puro y sin lecturas/escrituras: NO atribuye votos ni puntos a jugadores.
 * La identidad, autenticidad de sobres y anti-duplicados se validarán en Supabase.
 */
export const SCORING_VERSION = 'public-2026-value-v3';
export const VARIANT_POINTS = Object.freeze({b:10,e:25,r:50,f:100});
export const POPULARITY_WEIGHTS = Object.freeze({tiers:1,reta:0});
export const TIER_VALUES = Object.freeze({goty:1,genial:2/3,ok:1/3,mmm:0});
export const BAYES_PRIOR_VOTES = 10;
const CARD_KEY=/^[a-z0-9]{1,40}_[berf]$/;
const DESIGN_KEY=/^[a-z0-9]{1,40}$/;
const VALID=Object.freeze(['b','e','r','f']);
const safeCount=(n,key)=>{
 if(!Number.isSafeInteger(n)||n<0)throw new RangeError(key+' debe ser un entero no negativo');
 return n;
};
const arrayKeys=(keys,label)=>{
 if(!Array.isArray(keys)&&!(keys instanceof Set))throw new TypeError(label+' debe ser una lista o Set');
 return keys;
};
function canonicalEarned(keys,validCardKeys){
 arrayKeys(keys,'earnedKeys');
 const allowed=new Set(arrayKeys(validCardKeys,'validCardKeys'));
 return [...new Set(keys)].filter(k=>typeof k==='string'&&CARD_KEY.test(k)&&allowed.has(k)).sort();
}
/**
 * Una variante da puntos una sola vez, independientemente de sus duplicados.
 * earnedKeys es un histórico de descubrimientos, NO el inventario actual:
 * canjear repetidas nunca reduce los puntos otorgados.
 * validCardKeys es el catálogo permitido por el servidor, sin bonus ni diseños retirados.
 */
export function collectionPoints(earnedKeys,validCardKeys){
 const keys=canonicalEarned(earnedKeys,validCardKeys);
 const byVariant={b:0,e:0,r:0,f:0};
 for(const key of keys)byVariant[key.at(-1)]++;
 const points=VALID.reduce((sum,v)=>sum+byVariant[v]*VARIANT_POINTS[v],0);
 return {points,uniqueVariants:keys.length,byVariant};
}
/** Acumula únicamente primeras apariciones verificadas; nunca elimina un logro. */
export function awardDiscoveries(previousEarned,newCards,validCardKeys){
 const existing=canonicalEarned(previousEarned,validCardKeys);
 const earned=canonicalEarned([...existing,...arrayKeys(newCards,'newCards')],validCardKeys);
 const old=new Set(existing);
 const newlyEarned=earned.filter(k=>!old.has(k));
 return {earnedKeys:earned,newlyEarned,...collectionPoints(earned,validCardKeys)};
}
// Solo Tier List. Ajuste neutral equivalente a diez valoraciones.
// Mantener la fracción exacta para ordenar; el score interno nunca se muestra.
function tierFraction({tiers={}}={}){
 const c=Object.fromEntries(Object.keys(TIER_VALUES).map(k=>[k,safeCount(tiers[k]??0,'tiers.'+k)]));
 const total=Object.values(c).reduce((a,b)=>a+b,0);
 if(!Number.isSafeInteger(total))throw new RangeError('Demasiados votos de Tier');
 const num=3n*BigInt(c.goty)+2n*BigInt(c.genial)+BigInt(c.ok)+15n;
 const den=3n*(BigInt(total)+BigInt(BAYES_PRIOR_VOTES));
 return {total,num,den};
}
function publicFields(f){
 if(!f.total)return {score:null,status:'unranked',interactions:0,components:{tiers:null,reta:null},counts:{tiers:0,reta:0}};
 const score=Math.round(1000*Number(f.num)/Number(f.den));
 return {score,status:'ranked',interactions:f.total,components:{tiers:score,reta:null},counts:{tiers:f.total,reta:0}};
}
export function scoreDesign(entry={}){return publicFields(tierFraction(entry))}
export function rankDesigns(designs){
 if(!Array.isArray(designs))throw new TypeError('designs debe ser un arreglo');
 const ids=new Set();
 const rows=designs.map(entry=>{
  if(!entry||typeof entry.id!=='string'||!DESIGN_KEY.test(entry.id)||ids.has(entry.id))throw new TypeError('Diseño inválido o repetido');
  ids.add(entry.id);
  return {id:entry.id,...tierFraction(entry)};
 });
 const compare=(a,b)=>{const d=b.num*a.den-a.num*b.den;return d>0n?1:d<0n?-1:0};
 rows.sort((a,b)=>{
  if(!a.total)return !b.total?a.id.localeCompare(b.id):1;
  if(!b.total)return -1;
  return compare(a,b)||b.total-a.total||a.id.localeCompare(b.id);
 });
 let previous=null,position=0;
 return rows.map((r,i)=>{
  if(!r.total)return {id:r.id,...publicFields(r),position:null};
  if(!previous||compare(r,previous)!==0)position=i+1;
  previous=r;
  return {id:r.id,...publicFields(r),position};
 });
}
/** El servidor proporciona la posición de ayer; jamás se infiere del navegador. */
export function popularityTrend(position,previousPosition,hasHistory){
 if(!hasHistory)return {kind:'unknown',label:'···',aria:'Sin historial diario'};
 if(previousPosition==null||previousPosition>10)return {kind:'new',label:'NUEVO',aria:'Nueva entrada al top 10'};
 const delta=previousPosition-position;
 return delta>0?{kind:'up',label:'▲ '+delta,aria:'Subió '+delta+' posiciones'}:
  delta<0?{kind:'down',label:'▼ '+(-delta),aria:'Bajó '+(-delta)+' posiciones'}:
  {kind:'same',label:'—',aria:'Sin cambio'};
}
