/* Avance y cierre de una colección de temporada. El total incluye la Legendary (25 en Navidad Gamer), sin decir cuál falta.
   · Resumen del sobre: el de la carta que cierra la colección celebra el evento, una sola vez.
   · Menú principal: quien ya la había completado lo ve al entrar, una sola vez.
   · Álbum: junto al título queda el número en que se quedó cada quien, también cuando el evento termina.
   Solo lee el progreso; no toca cartas ni servidor.
   Otra colección: agregar su renglón a EVENTS. */
(()=>{
const EVENTS={
 navidad:{season:'navidad',key:'navidad-gamer',name:'Navidad Gamer',title:'NAVIDAD GAMER',file:'navidad-gamer-completa.png'},
 hoodieranger:{season:'hoodieranger',key:'hoodie-ranger',name:'Hoodie Ranger',title:'HOODIE RANGER',file:'hoodie-ranger-completa.png'}};
const now=()=>EVENTS[ngKey()];
const cards=E=>{const all=NG_DESIGNS.filter(d=>seasonOf(d)===E.season),legendary=d=>NG_CARDS[d.id+'_l'],of=d=>VL.map(v=>NG_CARDS[d.id+'_'+v]).filter(Boolean);
 return [...VL.flatMap(v=>all.filter(d=>!legendary(d)).map(d=>NG_CARDS[d.id+'_'+v])),...all.filter(legendary).flatMap(d=>[...of(d),legendary(d)])]};
// Igual que el álbum: una Navidad Gamer de la colección original también cuenta.
const owns=c=>ngCount(c)>0||(c.original==='navidadgamer'&&c.v!=='l'&&S.have['navidadgamer_'+c.v]>0);
const count=E=>cards(E).filter(owns).length;
const done=E=>{const n=total(E);return n>0&&count(E)===n};
const total=E=>cards(E).length;
const api=f=>key=>f(EVENTS[key]||now());
window.icmxEventComplete={done:api(done),total:api(total),count:api(count),get name(){return now().name}};

const seenKey=E=>'icmx-evento-completo-'+E.key+'-'+(cloudSync?.navidadIdentity?.()||'local');
const seen=E=>{try{return !!localStorage.getItem(seenKey(E))}catch{return true}};
const mark=E=>{try{localStorage.setItem(seenKey(E),today())}catch{}};

const css=document.createElement('style');css.textContent=`
.ev-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:0;padding:0;list-style:none}
.ev-grid .fx{--rad:5px;display:block;width:100%;aspect-ratio:480/670;pointer-events:none}
.rs2 .ev-sum{padding:4px 20px 18px}
.rs2 .ev-sum .rs-share,#evDone .rs-share{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;margin-top:14px;border:1px solid rgba(255,255,255,.27);border-radius:10px;background:rgba(255,255,255,.09);color:#fff;font:700 14px AV,system-ui,sans-serif;cursor:pointer}
.ev-sum .rs-share svg,#evDone .rs-share svg{width:17px;height:17px;flex:none}
#evDone{position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(420px,calc(100vw - 32px));height:max-content;max-width:none;max-height:calc(100dvh - 32px);padding:20px;border:1px solid #ffffff2e;border-radius:16px;background:#0f0d2b;color:#fff;overflow:auto;font-family:AV,system-ui,sans-serif;box-shadow:0 18px 80px #000b}
#evDone::backdrop{background:#080719c7}
#evDone .rs-finish-top{padding-right:44px;justify-content:flex-start}
#evDone h2{margin:12px 0 4px;font:800 26px/1.16 AV,system-ui,sans-serif;letter-spacing:-.025em;outline:0}
#evDone p{margin:0 0 14px;font:500 14px/1.4 AV,system-ui,sans-serif;color:#ffffffbf}
#evDone .rs-main{box-sizing:border-box;width:100%;min-height:50px;margin-top:16px}
#evDone .rs-share{margin-top:10px}
#evDone .ev-close{all:unset;position:absolute;top:8px;right:8px;display:grid;place-items:center;width:44px;height:44px;cursor:pointer}
#evDone button:focus-visible,.ev-sum .rs-share:focus-visible{outline:2px solid #ffd400;outline-offset:2px}
#album .album-season-divider .ev-tag{color:#ffd400}
@media(max-height:560px) and (min-width:640px){#evDone{width:min(560px,calc(100vw - 32px))}#evDone .ev-grid{grid-template-columns:repeat(13,minmax(0,1fr))}#evDone .ev-act{display:grid;grid-template-columns:1fr 1fr;gap:10px}#evDone .ev-act button{margin-top:16px}}
`;document.head.append(css);

const grid=E=>'<ul class="ev-grid" aria-label="Las '+total(E)+' cartas de '+E.name+'">'+cards(E).map(c=>'<li aria-label="'+esc(c.n)+', '+VSHORT[c.v]+'"><span class="fx idle r-'+c.r+'" data-k="'+c.k+'"><img alt="" decoding="async"></span></li>').join('')+'</ul>';
/* Las mismas cartas del álbum, en su miniatura. */
const mountGrid=root=>root.querySelectorAll('.ev-grid .fx').forEach(fx=>{Promise.resolve(ngMountFace(fx,NG_CARDS[fx.dataset.k])).catch(e=>console.warn('Miniatura no disponible:',e))});
const shareIcon='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.1m-6.6 6.7 6.6 4.1"/></svg>';
const shareButton='<button type="button" class="rs-share ev-share">'+shareIcon+'<span>COMPARTIR COLECCIÓN</span></button>';
const share=E=>{ga('evento_completado_compartir',{evento:E.key});return shareGrid('EVENTO COMPLETADO',cards(E).map(c=>c.k),E.file).catch(e=>{console.error(e);toast('NO SE PUDO PREPARAR LA IMAGEN')})};
const step=E=>total(E)+' DE '+total(E);
const text=E=>'Tienes las '+total(E)+' cartas de '+E.name+'.';

/* Resumen: solo el sobre que completa la colección; si el resumen se vuelve a pintar, se conserva. */
let closing=null;
function celebrate(){
 const E=EVENTS[hand[0]?.season||'navidad'];
 if(!ngPack||!done(E))return;
 if(closing!==hand){if(seen(E))return;closing=hand;mark(E);ga('evento_completado',{evento:E.key,origen:'sobre'})}
 const head=$('sum').querySelector('.rs-finish');if(!head)return;
 head.querySelector('.rs-finish-top span:last-child').textContent=step(E);
 head.querySelector('h2').textContent='¡Evento completado!';head.querySelector('p').textContent=text(E);
 const block=document.createElement('section');block.className='ev-sum';block.innerHTML=grid(E)+shareButton;head.after(block);
 mountGrid(block);block.querySelector('.ev-share').onclick=()=>share(E);
}
const sum0=showSum;showSum=function(){const out=sum0.apply(this,arguments);try{celebrate()}catch(e){console.warn('Evento completado no disponible:',e)}return out};

/* Menú: para quien completó la colección sin ver el resumen de ese sobre. */
const box=document.createElement('dialog');box.id='evDone';box.setAttribute('aria-labelledby','evDoneTitle');document.body.append(box);
function announce(){
 const E=Object.values(EVENTS).find(E=>done(E)&&!seen(E));
 if(!E||cur!=='home'||box.open||!onStarted||needsEntryAccess())return;
 if($('title')?.classList.contains('on')||$('onb')?.classList.contains('on')||!$('entryAccount').hidden||($('icmxGuestGate')&&!$('icmxGuestGate').hidden)||document.querySelector('dialog[open]'))return;
 box.innerHTML='<div class="rs-finish-top"><span>'+E.title+'</span><span>'+step(E)+'</span></div><h2 id="evDoneTitle" tabindex="-1" autofocus>¡Evento completado!</h2><p>'+text(E)+'</p>'+grid(E)+'<div class="ev-act"><button type="button" class="rs-main">VER MI ÁLBUM</button>'+shareButton+'</div><button type="button" class="ev-close" aria-label="Cerrar"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5l12 12M17 5L5 17"/></svg></button>';
 box.querySelector('.ev-close').onclick=()=>box.close();
 box.querySelector('.rs-main').onclick=()=>{box.close();go('album')};
 box.querySelector('.ev-share').onclick=()=>{box.close();share(E)};
 box.showModal();mountGrid(box);mark(E);ga('evento_completado',{evento:E.key,origen:'menu'});
}
const home0=renderHome;renderHome=function(){const out=home0.apply(this,arguments);try{announce()}catch(e){console.warn('Evento completado no disponible:',e)}return out};
if(cur==='home')try{announce()}catch{}
})();
