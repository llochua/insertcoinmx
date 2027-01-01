/* Menú: qué te espera en Sobres, Evento y Álbum. Se dice con palabras en la carta y con una notificación arriba a la derecha de su icono y su palabra.
   La notificación sale cuando hay algo nuevo y se quita en cuanto se entra a la sección (se recuerda en este navegador).
   Excepción: el descuento de la Tienda se queda hasta que se use o venza.
   Con sobres: cuántos. Sin sobres: cuánto falta. Álbum: cartas nuevas desde tu última visita en este navegador. */
(()=>{
const css=document.createElement('style');css.textContent=`
#home .mc .lab .me-line{margin-top:8px;color:#fff;font-size:20px;line-height:1.1;font-weight:700;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
#home .mc .lab .me-line b{display:inline;font-size:1.3em;line-height:1;color:#ffd400}
#home .mc .lab .me-line em{display:block;margin-top:7px;color:#ffffffc7;font-size:13px;line-height:1.25;font-style:normal;font-weight:600;letter-spacing:0}
#home .mc.has-state .lab{padding-top:38px}
#home .mtabs{gap:0;padding:8px 10px 14px}
#home #mTabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:58px;padding:8px 0 6px;border-radius:14px;color:#ffffffb8;font-size:11px;line-height:1;background:none;box-shadow:none}
#home #mTabs button svg{display:block;width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#home #mTabs button.lock{color:#ffffff59}
#home #mTabs button[data-off]:not(.on){color:#ffffffb8}
#home #mTabs button.on{color:#ffd400;background:none;box-shadow:none}
#home #mTabs .me-w[data-n]::after{content:attr(data-n);position:absolute;left:calc(50% + 5px);top:3px;box-sizing:border-box;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#e8212e;color:#fff;box-shadow:0 0 0 2px #0b0930;font-size:11px;line-height:17px;font-weight:700;letter-spacing:0;text-align:center;white-space:nowrap}
#home #mTabs [data-mode=tienda] .me-w[data-n$='%']::after{left:50%;padding:0 3px;font-size:10px}
@media(max-height:560px){#home #mTabs [data-mode=tienda] .me-w[data-n$='%']::after{left:calc(100% - 3px)}}
@media(max-width:379px){#home .mtabs{padding-inline:4px!important}#home #mTabs button{font-size:10px!important}}
@media(max-height:560px){#home .mtabs{padding:0 10px 4px}#home #mTabs button{flex-direction:row;gap:5px;min-height:32px;padding:0}#home #mTabs button svg{width:18px;height:18px}#home #mTabs .me-w{position:relative}#home #mTabs .me-w[data-n]::after{left:calc(100% + 3px);top:-7px}}
@media(prefers-reduced-motion:no-preference){#home #mTabs .me-w[data-n]::after{animation:mePop .35s cubic-bezier(.2,.9,.3,1.4)}}
@keyframes mePop{from{scale:0}}
@container (max-height:350px){#home .mc.has-state .lab{padding-top:16px}#home .mc .lab .me-line{font-size:12px;margin-top:3px}#home .mc .lab .me-line em{display:none}}
`;document.head.append(css);
const seenKey=()=>'icmx-album-visto-'+(cloudSync?.navidadIdentity?.()||'local');
const waiting=()=>!!cloudSync?.navidadIdentity?.()&&(!ngRemote||!ngPastReady());
const owned=()=>[...Object.entries(S.have),...Object.entries(ngHave()).filter(([k])=>NG_CARDS[k]&&!(k.startsWith('ngnavidadgamer_')&&S.have[k.slice(2)]))].filter(([,n])=>n>0).map(([k])=>k);
const markSeen=()=>{if(!waiting())try{localStorage.setItem(seenKey(),JSON.stringify(owned()))}catch{}};
let newsKey='',newsCount=0;
function news(){
 if(waiting())return 0;const now=owned(),key=seenKey()+now.length;if(key===newsKey)return newsCount;newsKey=key;
 try{const raw=localStorage.getItem(seenKey());if(!raw){markSeen();return newsCount=0}const old=new Set(JSON.parse(raw));return newsCount=now.filter(k=>!old.has(k)).length}catch{return newsCount=0}
}
// Iconos de línea con la regla del sitio (docs/design-system/ICONOGRAFIA.md): 24 px, trazo 2, sin relleno. De Lucide (licencia ISC), sin modificar.
const RAYO='<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>'; // evento de Hoodie Ranger
const icon=id=>id==='event'&&ngKey()!=='navidad'?RAYO:ICON[id];
const ICON={'pack': '<path d="M7 2h10"/><path d="M5 6h14"/><rect width="18" height="12" x="3" y="10" rx="2"/>', 'tienda': '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>', 'event': '<path d="m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z"/><path d="M12 22v-3"/>', 'album': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>', 'torneo': '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>', 'tier': '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>', 'scores': '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>'};
// Qué había la última vez que entraste a cada sección: c identifica la entrega (ciclo de sobres o carta de descuento) y x los sobres extra.
const visitKey=()=>'icmx-menu-visto-'+(cloudSync?.navidadIdentity?.()||'local');
const visits=()=>{try{return JSON.parse(localStorage.getItem(visitKey()))||{}}catch{return {}}};
const saveVisit=(id,v)=>{try{localStorage.setItem(visitKey(),JSON.stringify({...visits(),[id]:v}))}catch{}};
const current=id=>id==='pack'?{c:S.welcomeLeft>0?'bienvenida':packCycle(),x:S.extra||0}:id==='event'?{c:ngRead().next,x:ngRead().extra||0}:{c:tiendaBonus?.id,x:0};
function fresh(id){const now=current(id),old=visits()[id];if(!old)return true;if(now.x<old.x)saveVisit(id,{...old,x:now.x});return now.c!==old.c||now.x>old.x}
function notice(id,st){
 if(id==='tienda'){const b=tiendaBonus;return b?[b.pct===100?'1':b.pct+'%',b.pct===100?'tienes una playera gratis':b.pct+'% de descuento']:null}
 if(!st?.n||id!=='album'&&!fresh(id))return null;return [st.n>99?'99+':String(st.n),st.say];
}
const some=(n,one,more)=>'<b>'+n+'</b> '+(n===1?one:more);
function packs(event){
 const full=event&&window.icmxEventComplete;
 if(full&&full.done())return {n:0,html:'Evento completado<em>'+full.name+' · '+full.total()+' de '+full.total()+'</em>',say:''};
 const s=packSelectorState(event);if(s.loading||s.unlimited)return null;
 const n=s.ready?Math.max(s.pending?1:0,s.count):0,note=event?(full?.count()?full.count()+' de '+full.total():ngSeason().name)+' · '+ngSeason().until.replace('Hasta','hasta'):'Colección original';
 return {n,html:(n?some(n,'sobre listo','sobres listos'):(event&&ngCloses()?'Nuevo evento en ':'Sobre en ')+s.timer)+'<em>'+note+'</em>',say:n+(n===1?' sobre listo':' sobres listos')};
}
function state(id){
 if(id==='pack')return packs(false);
 if(id==='event')return ngSeasonActive()?packs(true):null;
 if(id!=='album')return null;
 const n=news();return n?{n,html:some(n,'carta nueva','cartas nuevas')+'<em>'+albumUniqueTotal()+' en tu colección</em>',say:n+(n===1?' carta nueva':' cartas nuevas')}:null;
}
function draw(){
 for(const tab of $('mTabs').children)if(!tab.querySelector('.me-w')&&ICON[tab.dataset.mode])tab.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icon(tab.dataset.mode)+'</svg><span class="me-w">'+tab.textContent+'</span>';
 // Cambio de evento con el menú abierto: el icono también cambia.
 const ev=$('mTabs').querySelector('[data-mode=event]');if(ev&&ev.dataset.season!==ngKey()){ev.dataset.season=ngKey();ev.querySelector('svg').innerHTML=icon('event')}
 for(const m of MODES()){
  if(!['pack','event','album','tienda'].includes(m.id))continue;
  const st=state(m.id),tile=document.querySelector('#mFan>[data-mode='+m.id+']'),tab=document.querySelector('#mTabs>[data-mode='+m.id+']'),line=tile?.querySelector('.lab span');
  if(line&&m.id!=='tienda'){tile.classList.toggle('has-state',!!st);line.classList.toggle('me-line',!!st);if(st){if(line.dataset.h!==st.html||line.textContent===m.s){line.dataset.h=st.html;line.innerHTML=st.html}}else if(line.textContent!==m.s)line.textContent=m.s}
  const word=tab?.querySelector('.me-w');if(word){const v=notice(m.id,st);if((word.dataset.n||'')!==(v?.[0]||'')){if(v){word.dataset.n=v[0];tab.setAttribute('aria-label',m.t+', '+v[1])}else{delete word.dataset.n;tab.removeAttribute('aria-label')}}}
 }
}
// Es solo informativo: si algo falla aquí, el menú y la navegación siguen igual.
const safeDraw=()=>{try{draw()}catch(e){console.warn('Avisos del menú no disponibles:',e)}};
const home0=renderHome;renderHome=function(){const r=home0.apply(this,arguments);safeDraw();return r};
const go0=go;go=function(id){let at,v,ready;try{at={pack:'pack',packs:packSelection===1&&ngSeasonActive()?'event':'pack',event:'event',eventpack:'event',tienda:'tienda'}[id];v=at&&current(at);ready=at&&(at==='tienda'?v.c:state(at)?.n)}catch{}const out=go0.apply(this,arguments);if(ready)saveVisit(at,v);return out};
const album0=renderAlbum;renderAlbum=function(){markSeen();newsKey='';return album0.apply(this,arguments)};
setInterval(()=>{if(cur==='home'&&!document.hidden)safeDraw()},1000);
if(cur==='home')safeDraw();
})();
