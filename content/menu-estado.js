/* Menú: qué te espera en Sobres, Evento y Álbum. Se dice con palabras en la carta y con un aviso redondo en la esquina del icono de su pestaña.
   Con sobres: cuántos. Sin sobres: cuánto falta. Álbum: cartas nuevas desde tu última visita en este navegador. */
(()=>{
const css=document.createElement('style');css.textContent=`
#home .mc .lab .me-line{margin-top:8px;color:#fff;font-size:20px;line-height:1.1;font-weight:700;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
#home .mc .lab .me-line b{display:inline;font-size:1.3em;line-height:1;color:#ffd400}
#home .mc .lab .me-line em{display:block;margin-top:7px;color:#ffffffc7;font-size:13px;line-height:1.25;font-style:normal;font-weight:600;letter-spacing:0}
#home .mc.has-state .lab{padding-top:38px}
#home .mtabs{gap:0;padding:8px 10px 14px}
#home #mTabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:58px;padding:8px 0 6px;border-radius:14px;color:#ffffffb8;font-size:11px;line-height:1;background:none;box-shadow:none}
#home #mTabs button svg{display:block;width:26px;height:26px;fill:#ffffff1f;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s}
#home #mTabs button.lock{color:#ffffff59}
#home #mTabs button.on{color:#fff;background:#ffd4001c}
#home #mTabs button.on svg{color:#ffd400;fill:#ffd40040;transform:translateY(-1px) scale(1.12)}
#home #mTabs button[data-off]::before{content:attr(data-off);position:absolute;z-index:1;left:calc(50% + 5px);top:-2px;box-sizing:border-box;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#e8212e;color:#fff;box-shadow:0 0 0 2px #0b0930;font-size:11px;line-height:18px;font-weight:700;letter-spacing:0;text-align:center;white-space:nowrap}
#home #mTabs button[data-mode=tienda][data-off]::before{left:50%;top:-9px;transform:translateX(-50%);padding:0 5px;font-size:11px}
@media(max-width:379px){#home .mtabs{padding-inline:4px!important}#home #mTabs button{font-size:10px!important}}
@media(max-height:560px){#home .mtabs{padding-bottom:6px}#home #mTabs button{min-height:40px;padding:4px 0 3px;gap:2px}#home #mTabs button svg{width:19px;height:19px}#home #mTabs button[data-off]::before{top:-6px}#home #mTabs button[data-mode=tienda][data-off]::before{top:-12px}}
@media(prefers-reduced-motion:no-preference){#home #mTabs button[data-off]::before{animation:mePop .35s cubic-bezier(.2,.9,.3,1.4)}}
@keyframes mePop{from{scale:0}}
@container (max-height:350px){#home .mc.has-state .lab{padding-top:16px}#home .mc .lab .me-line{font-size:12px;margin-top:3px}#home .mc .lab .me-line em{display:none}}
`;document.head.append(css);
// Iconos de Lucide (licencia ISC); el sobre es propio, con el mismo trazo.
const ICON={'pack': '<path d="M6 5.5 7 3l1.7 1.3L10.3 3 12 4.3 13.7 3l1.6 1.3L17 3l1 2.5V19l-1 2-1.7-1.3-1.6 1.3-1.7-1.3-1.7 1.3-1.6-1.3L7 21l-1-2z"/><path d="M6 7.5h12M6 17h12"/><circle cx="12" cy="12.2" r="2.2"/>', 'tienda': '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>', 'event': '<path d="m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z"/><path d="M12 22v-3"/>', 'album': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>', 'torneo': '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>', 'tier': '<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/>', 'scores': '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>'};
const seenKey=()=>'icmx-album-visto-'+(cloudSync?.navidadIdentity?.()||'local');
const waiting=()=>!!cloudSync?.navidadIdentity?.()&&!ngRemote;
const owned=()=>[...Object.entries(S.have),...Object.entries(ngRead().have).filter(([k])=>NG_CARDS[k]&&!(k.startsWith('ngnavidadgamer_')&&S.have[k.slice(2)]))].filter(([,n])=>n>0).map(([k])=>k);
const markSeen=()=>{if(!waiting())try{localStorage.setItem(seenKey(),JSON.stringify(owned()))}catch{}};
let newsKey='',newsCount=0;
function news(){
 if(waiting())return 0;const now=owned(),key=seenKey()+now.length;if(key===newsKey)return newsCount;newsKey=key;
 try{const raw=localStorage.getItem(seenKey());if(!raw){markSeen();return newsCount=0}const old=new Set(JSON.parse(raw));return newsCount=now.filter(k=>!old.has(k)).length}catch{return newsCount=0}
}
const some=(n,one,more)=>'<b>'+n+'</b> '+(n===1?one:more);
function packs(event){
 const s=packSelectorState(event);if(s.loading||s.unlimited)return null;
 const n=s.ready?Math.max(s.pending?1:0,s.count):0,note=event?'Navidad Gamer · hasta el 31 dic':'Colección original';
 return {n,html:(n?some(n,'sobre listo','sobres listos'):'Sobre en '+s.timer)+'<em>'+note+'</em>',say:n+(n===1?' sobre listo':' sobres listos')};
}
function state(id){
 if(id==='pack')return packs(false);
 if(id==='event')return ngSeasonActive()?packs(true):null;
 if(id!=='album')return null;
 const n=news();return n?{n,html:some(n,'carta nueva','cartas nuevas')+'<em>'+albumUniqueTotal()+' en tu colección</em>',say:n+(n===1?' carta nueva':' cartas nuevas')}:null;
}
function draw(){
 for(const tab of $('mTabs').children)if(!tab.querySelector('svg')&&ICON[tab.dataset.mode])tab.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true">'+ICON[tab.dataset.mode]+'</svg>');
 for(const m of MODES()){
  if(!['pack','event','album'].includes(m.id))continue;
  const st=state(m.id),tile=document.querySelector('#mFan>[data-mode='+m.id+']'),tab=document.querySelector('#mTabs>[data-mode='+m.id+']'),line=tile?.querySelector('.lab span');
  if(line){tile.classList.toggle('has-state',!!st);line.classList.toggle('me-line',!!st);if(st){if(line.dataset.h!==st.html||line.textContent===m.s){line.dataset.h=st.html;line.innerHTML=st.html}}else if(line.textContent!==m.s)line.textContent=m.s}
  if(tab){const v=st?.n?(st.n>99?'99+':String(st.n)):'';if((tab.dataset.off||'')!==v){if(v){tab.dataset.off=v;tab.setAttribute('aria-label',m.t+', '+st.say)}else{delete tab.dataset.off;tab.removeAttribute('aria-label')}}}
 }
}
const home0=renderHome;renderHome=function(){const r=home0.apply(this,arguments);draw();return r};
const album0=renderAlbum;renderAlbum=function(){markSeen();newsKey='';return album0.apply(this,arguments)};
setInterval(()=>{if(cur==='home'&&!document.hidden)draw()},1000);
if(cur==='home')draw();
})();
