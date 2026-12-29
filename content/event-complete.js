/* Avance y cierre de una colección de temporada. El total incluye la Legendary (25 en Navidad Gamer), sin decir cuál falta.
   · Resumen del sobre: el de la carta que cierra la colección celebra el evento, una sola vez.
   · Menú principal: quien ya la había completado lo ve al entrar, una sola vez.
   · Álbum: junto al título queda el número en que se quedó cada quien, también cuando el evento termina.
   Solo lee el progreso; no toca cartas ni servidor.
   Otra colección: cambiar EVENT por la suya. */
(()=>{
const EVENT={key:'navidad-gamer',name:'Navidad Gamer',title:'NAVIDAD GAMER',designs:()=>NG_DESIGNS,file:'navidad-gamer-completa.png'};
const cards=()=>{const all=EVENT.designs(),legendary=d=>NG_CARDS[d.id+'_l'],of=d=>VL.map(v=>NG_CARDS[d.id+'_'+v]);
 return [...VL.flatMap(v=>all.filter(d=>!legendary(d)).map(d=>NG_CARDS[d.id+'_'+v])),...all.filter(legendary).flatMap(d=>[...of(d),legendary(d)])]};
// Igual que el álbum: una Navidad Gamer de la colección original también cuenta.
const owns=c=>ngCount(c)>0||(c.original==='navidadgamer'&&c.v!=='l'&&S.have['navidadgamer_'+c.v]>0);
const count=()=>cards().filter(owns).length;
const done=()=>{const n=total();return n>0&&count()===n};
const total=()=>cards().length;
window.icmxEventComplete={done,total,count,name:EVENT.name};

const seenKey=()=>'icmx-evento-completo-'+EVENT.key+'-'+(cloudSync?.navidadIdentity?.()||'local');
const seen=()=>{try{return !!localStorage.getItem(seenKey())}catch{return true}};
const mark=()=>{try{localStorage.setItem(seenKey(),today())}catch{}};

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

const grid=()=>'<ul class="ev-grid" aria-label="Las '+total()+' cartas de '+EVENT.name+'">'+cards().map(c=>'<li aria-label="'+esc(c.n)+', '+VSHORT[c.v]+'"><span class="fx idle r-'+c.r+'" data-k="'+c.k+'"><img alt="" decoding="async"></span></li>').join('')+'</ul>';
/* Las mismas cartas del álbum, en su miniatura. */
const mountGrid=root=>root.querySelectorAll('.ev-grid .fx').forEach(fx=>{Promise.resolve(ngMountFace(fx,NG_CARDS[fx.dataset.k])).catch(e=>console.warn('Miniatura no disponible:',e))});
const shareIcon='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.1m-6.6 6.7 6.6 4.1"/></svg>';
const shareButton='<button type="button" class="rs-share ev-share">'+shareIcon+'<span>COMPARTIR COLECCIÓN</span></button>';
const share=()=>{ga('evento_completado_compartir',{evento:EVENT.key});return shareGrid('EVENTO COMPLETADO',cards().map(c=>c.k),EVENT.file).catch(e=>{console.error(e);toast('NO SE PUDO PREPARAR LA IMAGEN')})};
const step=()=>total()+' DE '+total();
const text=()=>'Tienes las '+total()+' cartas de '+EVENT.name+'.';

/* Resumen: solo el sobre que completa la colección; si el resumen se vuelve a pintar, se conserva. */
let closing=null;
function celebrate(){
 if(!ngPack||!done())return;
 if(closing!==hand){if(seen())return;closing=hand;mark();ga('evento_completado',{evento:EVENT.key,origen:'sobre'})}
 const head=$('sum').querySelector('.rs-finish');if(!head)return;
 head.querySelector('.rs-finish-top span:last-child').textContent=step();
 head.querySelector('h2').textContent='¡Evento completado!';head.querySelector('p').textContent=text();
 const block=document.createElement('section');block.className='ev-sum';block.innerHTML=grid()+shareButton;head.after(block);
 mountGrid(block);block.querySelector('.ev-share').onclick=share;
}
const sum0=showSum;showSum=function(){const out=sum0.apply(this,arguments);try{celebrate()}catch(e){console.warn('Evento completado no disponible:',e)}return out};

/* Menú: para quien completó la colección sin ver el resumen de ese sobre. */
const box=document.createElement('dialog');box.id='evDone';box.setAttribute('aria-labelledby','evDoneTitle');document.body.append(box);
function announce(){
 if(cur!=='home'||box.open||!onStarted||needsEntryAccess()||!done()||seen())return;
 if($('title')?.classList.contains('on')||$('onb')?.classList.contains('on')||!$('entryAccount').hidden||($('icmxGuestGate')&&!$('icmxGuestGate').hidden)||document.querySelector('dialog[open]'))return;
 box.innerHTML='<div class="rs-finish-top"><span>'+EVENT.title+'</span><span>'+step()+'</span></div><h2 id="evDoneTitle" tabindex="-1" autofocus>¡Evento completado!</h2><p>'+text()+'</p>'+grid()+'<div class="ev-act"><button type="button" class="rs-main">VER MI ÁLBUM</button>'+shareButton+'</div><button type="button" class="ev-close" aria-label="Cerrar"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5l12 12M17 5L5 17"/></svg></button>';
 box.querySelector('.ev-close').onclick=()=>box.close();
 box.querySelector('.rs-main').onclick=()=>{box.close();go('album')};
 box.querySelector('.ev-share').onclick=()=>{box.close();share()};
 box.showModal();mountGrid(box);mark();ga('evento_completado',{evento:EVENT.key,origen:'menu'});
}
const home0=renderHome;renderHome=function(){const out=home0.apply(this,arguments);try{announce()}catch(e){console.warn('Evento completado no disponible:',e)}return out};
if(cur==='home')try{announce()}catch{}
})();
