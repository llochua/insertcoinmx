/* Menú: qué te espera en Sobres, Evento y Álbum. Usa el renglón de texto de cada carta y la misma etiqueta de la pestaña Tienda.
   Con sobres: cuántos. Sin sobres: cuánto falta. Álbum: cartas nuevas desde tu última visita en este navegador. */
(()=>{
const css=document.createElement('style');css.textContent=`
#home .mc .lab .me-line{margin-top:8px;color:#fff;font-size:20px;line-height:1.1;font-weight:700;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
#home .mc .lab .me-line b{display:inline;font-size:1.3em;line-height:1;color:#ffd400}
#home .mc .lab .me-line em{display:block;margin-top:7px;color:#ffffffc7;font-size:13px;line-height:1.25;font-style:normal;font-weight:600;letter-spacing:0}
#home .mc.has-state .lab{padding-top:38px}
@container (max-height:350px){#home .mc.has-state .lab{padding-top:16px}#home .mc .lab .me-line{font-size:12px;margin-top:3px}#home .mc .lab .me-line em{display:none}}
`;document.head.append(css);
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
