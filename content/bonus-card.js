/* Carta de descuento: aparece una vez, después del resumen del sobre donde salió. */
(()=>{
const SEEN='icmx-bonus-seen',seen=()=>{try{return localStorage.getItem(SEEN)}catch{return null}},mark=id=>{try{localStorage.setItem(SEEN,id)}catch{}};
const css=document.createElement('style');css.textContent=`
#bonusFound{border:0;padding:0;margin:auto;background:none;color:#fff;max-width:min(340px,calc(100vw - 48px));max-height:calc(100dvh - 32px);overflow:visible;text-align:center;font-family:AV,Avenir,system-ui,sans-serif}
#bonusFound::backdrop{background:#05041af2}
#bonusFound h2{margin:0 0 16px;font-size:24px;line-height:1.2;outline:0}
.obs{position:relative;width:min(240px,62vw,38dvh);aspect-ratio:5/7;margin:0 auto 18px;border-radius:16px;overflow:hidden;background:#0b0a10;box-shadow:0 0 0 2px #ffd400,0 18px 50px #000c;animation:obsIn .5s cubic-bezier(.2,.9,.3,1.1)}
.obs svg{position:absolute;inset:0;width:100%;height:100%}
.obs-t{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:9% 8%}
.obs-t small{font-weight:700;font-size:13px;color:#fff}.obs-t img{width:26%;border-radius:50%}
.obs-t b{font-size:clamp(64px,22vw,86px);line-height:.95;color:#ffd400;letter-spacing:-.04em}.obs-t span{display:block;font-weight:700;font-size:15px;line-height:1.3}
#bonusFound p{margin:0 0 18px;font-size:15px;line-height:1.45;color:#d9d5ec}
#bonusFound button{display:block;width:100%;min-height:48px;border-radius:12px;font:700 16px AV,Avenir,system-ui,sans-serif}
#bonusGo{background:#ffd400;color:#171224}#bonusLater{background:none;color:#fff;margin-top:6px}
@keyframes obsIn{from{transform:translateY(26px) rotate(-5deg);opacity:0}}
@media(prefers-reduced-motion:reduce){.obs{animation:none}}`;
document.head.append(css);
/* Obsidiana: roca negra con cortes planos y reflejo frío. */
const stone='<svg viewBox="0 0 250 350" preserveAspectRatio="none" aria-hidden="true"><defs><filter id="obsN" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012 .05" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 .62  0 0 0 0 .6  0 0 0 0 .72  .9 0 0 0 -.38"/></filter></defs><path fill="#0b0a10" d="M0 0h250v350H0z"/><path fill="#1e1c26" d="M0 0h118L64 86 0 58z"/><path fill="#15131b" d="M118 0h132v70l-78 34L64 86z"/><path fill="#2a2734" d="M250 70v92l-52 18-26-76z"/><path fill="#121018" d="m0 58 64 28 24 102L0 226z"/><path fill="#08070c" d="m64 86 108 18 26 76-60 74-50-66z"/><path fill="#1a1822" d="m250 162-52 18-60 74 38 96h74z"/><path fill="#23202c" d="m0 226 88-38 50 66-46 96H0z"/><path fill="#100e15" d="m138 254 38 96H92z"/><path d="M0 0h250v350H0z" filter="url(#obsN)" opacity=".34"/><g fill="none" stroke="#b9b5cc" stroke-opacity=".3" stroke-width=".8"><path d="M118 0 64 86 0 58M64 86l108 18 78-34M172 104l26 76 52-18M198 180l-60 74-50-66L64 86M88 188 0 226M138 254l38 96M138 254l-46 96"/></g></svg>';
function show(b){
 let d=document.getElementById('bonusFound');if(!d){d=document.createElement('dialog');d.id='bonusFound';d.setAttribute('aria-labelledby','bonusTitle');document.body.append(d)}
 const until=new Date(b.expiresAt).toLocaleDateString('es-MX',{day:'numeric',month:'long'});
 d.innerHTML='<h2 id="bonusTitle" tabindex="-1">¡Salió una carta de descuento!</h2><div class="obs">'+stone+'<div class="obs-t"><small>Insert Coin MX</small><div><b>'+Number(b.pct)+'%</b><span>menos en una playera</span></div><img src="coin.png" alt=""></div></div><p>Es de un solo uso y vence el '+until+'. Se aplica sola cuando pagues en la tienda.</p><button type="button" id="bonusGo">Ver playeras</button><button type="button" id="bonusLater">Después</button>';
 d.querySelector('#bonusLater').onclick=()=>d.close();d.querySelector('#bonusGo').onclick=()=>{d.close();go('tienda')};
 mark(b.id);d.showModal();d.querySelector('h2').focus({preventScroll:true});try{ga('carta_descuento',{porcentaje:b.pct})}catch{}
}
async function check(reveal){
 if(!tiendaOpen||!cloudSync?.myBonus)return;const b=await cloudSync.myBonus();tiendaBonus=b;if(cur==='home')renderHome();
 if(!reveal||!b||seen()===b.id)return;
 /* Espera a que cierren los avisos de nivel o avatar. */
 const t=setInterval(()=>{if(cur!=='pack'){clearInterval(t);return}if(document.querySelector('dialog[open]'))return;clearInterval(t);show(b)},500);
}
document.addEventListener('icmx:avatar-reward-summary',()=>check(true));
document.addEventListener('icmx:tienda-abierta',()=>{let n=0;const t=setInterval(()=>{if(cloudSync?.myBonus||++n>20){clearInterval(t);check(false)}},1000)});
globalThis.icmxShowBonus=show;
})();
