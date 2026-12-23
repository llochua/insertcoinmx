/* Carta de descuento: aparece una vez, después del resumen del sobre donde salió. */
(()=>{
const SEEN='icmx-bonus-seen',seen=()=>{try{return localStorage.getItem(SEEN)}catch{return null}},mark=id=>{try{localStorage.setItem(SEEN,id)}catch{}};
const css=document.createElement('style');css.textContent=`
#bonusFound{border:0;padding:0;margin:auto;background:none;color:#fff;max-width:min(340px,calc(100vw - 48px));max-height:calc(100dvh - 32px);overflow:visible;text-align:center;font-family:AV,Avenir,system-ui,sans-serif}
#bonusFound::backdrop{background:#05041af2}
#bonusFound h2{margin:0 0 16px;font-size:24px;line-height:1.2;outline:0}
.obs{display:block;width:min(300px,76vw,calc((100dvh - 290px)*.7164));aspect-ratio:960/1340;height:auto;margin:0 auto 14px;filter:drop-shadow(0 18px 34px #000c);animation:obsIn .5s cubic-bezier(.2,.9,.3,1.1)}
#bonusFound p{margin:0 0 18px;font-size:15px;line-height:1.45;color:#d9d5ec}
#bonusFound button{display:block;width:100%;min-height:48px;border-radius:12px;font:700 16px AV,Avenir,system-ui,sans-serif}
#bonusGo{background:#ffd400;color:#171224}#bonusLater{background:none;color:#fff;margin-top:6px}
@keyframes obsIn{from{transform:translateY(26px) rotate(-5deg);opacity:0}}
@media(prefers-reduced-motion:reduce){.obs{animation:none}}`;
document.head.append(css);
function show(b){
 let d=document.getElementById('bonusFound');if(!d){d=document.createElement('dialog');d.id='bonusFound';d.setAttribute('aria-labelledby','bonusTitle');document.body.append(d)}
 const until=new Date(b.expiresAt).toLocaleDateString('es-MX',{day:'numeric',month:'long'});
 d.innerHTML='<h2 id="bonusTitle" tabindex="-1">¡Salió una carta de descuento!</h2><img class="obs" src="content/bonus/'+Number(b.pct)+'.webp" width="960" height="1340" alt="Carta BONUS: '+Number(b.pct)+'% de descuento en una playera"><p>Vence el '+until+'. Se aplica sola cuando pagues en la tienda.</p><button type="button" id="bonusGo">Ver playeras</button><button type="button" id="bonusLater">Después</button>';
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
