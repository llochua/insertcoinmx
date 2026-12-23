/* Legendary de la colección Original. Una por diseño, solo si su ilustración está aprobada.
   Viven en S.leg ({id_l: copias}), aparte de S.have: no cuentan para completar, desbloquear,
   canjear ni avatares. Solo suman puntos. Para agregar una: cartas/legendary/<id>.webp (960×1440),
   cartas/legendary/thumb/<id>.webp (400×600), el id aquí y en private_sync.legendary_pool. */
(function(root){
'use strict';
const ids=Object.freeze(["arcade", "abuket", "asteroids", "aku", "collector", "continue", "controls", "bitwars", "blooper", "gatosamurai", "humangamer", "mainstream", "mapa", "n64", "nerv", "ochentas", "samus", "sonic", "sv001", "blowme", "challenger", "chocarreros", "fatman", "futbolito", "pizzcipher", "poketaco", "virtual"]);
const VARIANTS=['b','e','r','f'];
const BASE_SHARE=1/74; // 1 % global: sale de las Base (74 %), que quedan en 73 %
const complete=(have,id)=>VARIANTS.every(v=>Number(have?.[id+'_'+v])>0);
/* Elegibles: diseños habilitados para la cuenta, con las 4 variantes ANTES de abrir el sobre. */
const eligible=(have,allowed)=>{const on=new Set(allowed);return ids.filter(id=>on.has(id)&&complete(have,id))};
/* Solo LAB: en producción sortea el servidor. Sin elegibles, la Base se queda como Base. */
function roll(hand,{have,allowed,card,share=BASE_SHARE,rng=Math.random}){
 const pool=eligible(have,allowed);
 if(!pool.length)return hand;
 return hand.map(c=>c.v==='b'&&rng()<share?{...card(pool[Math.min(pool.length-1,Math.floor(rng()*pool.length))])}:c);
}
const api=Object.freeze({ids,BASE_SHARE,complete,eligible,roll});
if(typeof module==='object'&&module.exports)module.exports=api;else root.ICMX_LEGENDARY_CARDS=api;
})(typeof globalThis!=='undefined'?globalThis:this);
