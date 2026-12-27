/* Tienda dentro del juego: la carta que te acaba de salir, convertida en playera.
   · Aviso: una sola vez por persona, en el resumen del primer sobre con una carta cuya playera esté disponible.
   · Álbum: botón «Ver playera» en la ficha de cada diseño disponible.
   · Récords: «Comprar» en cada diseño del ranking de popularidad cuya playera esté disponible.
   · Menú: franja con tu descuento sobre la Tienda y el precio como en la tienda.
   Vista de prueba, sin guardar nada: ?preview=tienda abre un sobre simulado; &carta=polystation_r elige la carta. */
(()=>{
const KEY='icmx-tienda-popup-v1',MASK='tienda/mockups/mascara-playera.webp';
const RARITY={f:4,r:3,e:2,b:1};
const params=new URLSearchParams(location.search),preview=params.get('preview')==='tienda';
const seen=()=>{try{return !!localStorage.getItem(KEY)}catch{return true}};
const mark=id=>{try{localStorage.setItem(KEY,JSON.stringify({d:today(),id}));return true}catch{return false}};
const money=cents=>'$'+(cents/100).toLocaleString('es-MX',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});

const css=document.createElement('style');css.textContent=`
#shopPopup{position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(400px,calc(100vw - 32px));height:min(640px,calc(100dvh - 32px));max-width:none;max-height:none;padding:0;border:0;border-radius:16px;background:#ffd400;color:#120f1a;overflow:hidden;font-family:AV,Avenir,system-ui,sans-serif;box-shadow:0 18px 80px #000b}
#shopPopup::backdrop{background:#080719c7}
#shopPopup .sp-body{height:100%;box-sizing:border-box;display:flex;flex-direction:column;padding:26px 22px 8px}
#shopPopup h2{margin:0;padding-right:34px;font-size:clamp(22px,7.6vw,32px);line-height:1.06;font-weight:700;letter-spacing:-.02em;text-align:left;outline:0}
#shopPopup h2 span{display:block}
#shopPopup .sp-stage{flex:1;min-height:0;position:relative;container-type:size;margin:10px -22px 8px}
#shopPopup .sp-scene{position:absolute;left:50%;top:50%;width:min(100cqw,92cqh);aspect-ratio:.92;transform:translate(-50%,-50%)}
#shopPopup .sp-card{position:absolute;left:6%;top:3%;height:67%;aspect-ratio:480/670;transform:rotate(-9deg);filter:drop-shadow(0 8px 10px #0005)}
#shopPopup .sp-card .fx{--rad:10px;width:100%;height:100%}
#shopPopup .sp-shirt{position:absolute;right:-10%;bottom:-7%;width:97%;aspect-ratio:850/839;transform:rotate(4deg);transform-origin:35% 45%;filter:drop-shadow(0 10px 12px #0006)}
#shopPopup .sp-shirt img{display:block;width:100%;height:100%;-webkit-mask:url(${MASK}) center/100% 100% no-repeat;mask:url(${MASK}) center/100% 100% no-repeat}
#shopPopup .sp-info{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 12px;font-size:17px;line-height:1.2;font-weight:700}
#shopPopup .sp-info span{white-space:nowrap}
#shopPopup .sp-info small{font-size:13px;font-weight:600}
#shopPopup button{font-family:inherit;cursor:pointer}
#shopPopup .sp-go{flex:none;min-height:52px;border:0;border-radius:12px;background:#120f1a;color:#fff;font-size:17px;font-weight:700}
#shopPopup .sp-all{flex:none;min-height:44px;border:0;background:none;color:#120f1a;font-size:14px;font-weight:600;text-decoration:underline;text-underline-offset:3px}
#shopPopup .sp-close{position:absolute;top:10px;right:10px;z-index:3;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#120f1a;display:grid;place-items:center}
#shopPopup button:focus-visible{outline:3px solid #120f1a;outline-offset:2px}
#shopPopup .sp-go:focus-visible{outline-color:#fff;outline-offset:-6px}
#fShop{display:flex;justify-content:space-between;align-items:center;width:100%;min-height:48px;margin:16px 0 0;padding:0 16px;box-sizing:border-box;border:1px solid #ffffff40;border-radius:12px;background:none;color:#fff;font:700 15px AV,Avenir,system-ui,sans-serif;cursor:pointer}
#fShop[hidden]{display:none}
#fShop span:last-child{color:#ffd400}
#fShop:focus-visible{outline:2px solid #ffd400;outline-offset:2px}
#scores #communityRankRows .pop-rank-row.has-shirt{padding-block:12px!important}
#scores #communityRankRows .has-shirt:hover{background:#ffffff0a!important}
#scores #communityRankRows .pop-text{display:flex;flex-direction:column;align-items:flex-start;gap:9px;min-width:0;text-align:left}
#scores #communityRankRows .pop-text>span{align-self:flex-start;text-align:left}
#scores #communityRankRows .pop-buy{display:flex;align-items:center;gap:5px;margin:0;padding:0;border:0;background:none;color:#c9c5e3;font:400 12px/1.2 AV,Avenir,system-ui,sans-serif;text-decoration:underline #c9c5e399 1px;text-underline-offset:3px;cursor:pointer}
#scores #communityRankRows .pop-buy::after{content:'';position:absolute;inset:0}
#scores #communityRankRows .pop-buy:focus-visible{outline:0}
#scores #communityRankRows .pop-buy:focus-visible::after{outline:2px solid #ffd400;outline-offset:-2px;border-radius:8px}
#scores #communityRankRows .pop-buy svg{width:13px;height:13px;flex:none}
@media(max-width:359px){#scores #communityRankRows .pop-buy svg{display:none}}
#home .mc .mb-band{position:absolute;z-index:5;inset:0 0 auto;padding:10px 6px 9px;border-radius:14px 14px 0 0;background:#ffd400;color:#120f1a;font:700 calc(var(--fan-card-w,280px)*.074)/1 AV,Avenir,system-ui,sans-serif;letter-spacing:0;text-align:center;white-space:nowrap}
@media(max-width:699px){#home .mc:not(.is-selected) .mb-band{display:none}}
#home .mc.has-bonus .lab{padding-top:38px}
#home .mc.has-bonus .lab .mb-price{display:block;margin-top:8px;color:#ffd400;font-size:26px;line-height:1;font-weight:700;letter-spacing:-.01em}
#home .mc.has-bonus .lab .mb-price s{margin-right:8px;color:#ffffffb3;font-size:.65em;font-weight:600;text-decoration-thickness:2px}
#home .mc.has-bonus .lab .mb-price i{color:#fff;font-size:.6em;font-style:normal}
#home .mc.has-bonus .lab .mb-price em{display:block;margin-top:8px;color:#ffffffc7;font-size:13px;line-height:1.25;font-style:normal;font-weight:600;letter-spacing:0}
#home #mTabs button[data-off]{color:#fff}
@container (max-height:350px){#home .mc.has-bonus .lab{padding-top:16px}#home .mc.has-bonus .lab .mb-price{font-size:13px;margin-top:3px;white-space:nowrap}#home .mc.has-bonus .lab .mb-price s{margin-right:4px}#home .mc.has-bonus .lab .mb-price i~s{display:none}#home .mc .mb-band{padding:6px 2px 5px}#home .mc.has-bonus .lab .mb-price em{display:none}}
@media(prefers-reduced-motion:no-preference){
}
@keyframes spCard{from{opacity:0;transform:translateY(24px) rotate(-2deg)}}
@keyframes spShirt{from{opacity:0;transform:translate(-30%,-8%) rotate(-9deg) scale(.42)}35%{opacity:1}}
`;document.head.append(css);

const box=document.createElement('dialog');box.id='shopPopup';box.setAttribute('aria-labelledby','shopPopupTitle');
box.innerHTML='<div class="sp-body"><h2 id="shopPopupTitle" tabindex="-1" autofocus><span>Ya tienes la carta.</span><span>Te falta la playera.</span></h2><div class="sp-stage"><div class="sp-scene"><div class="sp-card"><div class="fx"><img alt=""><i class="foil"></i><i class="glare"></i></div></div><div class="sp-shirt"><img alt=""></div></div></div><p class="sp-info"><strong></strong><span></span></p><button type="button" class="sp-go">Ver playera</button><button type="button" class="sp-all">La tienda está abierta. Ver todas</button></div><button type="button" class="sp-close" aria-label="Cerrar"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="m5 5 12 12M17 5 5 17"/></svg></button>';
document.body.append(box);
const el=q=>box.querySelector(q);
let product=null,shownAt=0;
const settling=()=>performance.now()-shownAt<1300; // mientras entra la playera, ningún toque lo cierra ni lo abre

/* Catálogo de la tienda, con cinco minutos de vigencia. */
const pieces=p=>Object.values(p.stock||{}).reduce((n,x)=>n+x,0);
let catalog=null,catalogAt=0;
function available(){
 if(catalog&&Date.now()-catalogAt<300000)return catalog;
 catalogAt=Date.now();
 const request=fetch('https://ncsloozpsjhflujpwqoi.supabase.co/rest/v1/rpc/icmx_live_shop_catalog',{method:'POST',headers:{apikey:'sb_publishable_PPGKmfFIRCeGddg91hX1QA__4TOC3HP','Content-Type':'application/json'},body:'{}',credentials:'omit',signal:AbortSignal.timeout?.(8000)})
  .then(r=>{if(!r.ok)throw Error('Catálogo HTTP '+r.status);return r.json()})
  .then(list=>list.filter(p=>p.active&&pieces(p)>0&&designId(p.id)));
 catalog=request;request.catch(()=>{if(catalog===request)catalog=null});
 return request;
}
/* De las cartas de este sobre, la más rara con playera disponible y foto; si empatan, la de más piezas. */
function choose(list,cards){
 return cards.flatMap(card=>{const p=list.find(x=>x.mockup&&designId(x.id)===card.d);return p&&card.img?[{p,card}]:[]})
  .sort((a,b)=>RARITY[b.card.v]-RARITY[a.card.v]||pieces(b.p)-pieces(a.p))[0];
}
const loaded=img=>img.decode?img.decode():Promise.resolve();
async function fill(x){
 product=x.p;
 el('.sp-info strong').textContent=x.p.name;
 el('.sp-info span').innerHTML=money(x.p.effectivePrice)+' <small>+ envío</small>';
 const shirt=el('.sp-shirt img'),mask=new Image();shirt.alt='Playera '+x.p.name;shirt.src='tienda/'+x.p.mockup;mask.src=MASK;
 const fx=el('.fx');fx.className='fx idle r-'+x.card.r;el('.fx>img').alt='Carta '+x.p.name;
 await Promise.all([loaded(shirt),loaded(mask),mountFaceValue(fx,x.card)]);
}
/* El aviso espera a que el resumen del sobre se vea; si otra ventana lo ocupa, queda para el siguiente sobre. */
const bonusSeen=()=>{try{return localStorage.getItem('icmx-bonus-seen')+'|'+localStorage.getItem('icmx-bonus-seen-free')}catch{return null}};
let lastBonus=bonusSeen();
async function afterPack(){
 const cards=hand,bonus=bonusSeen()!==lastBonus;lastBonus=bonusSeen();
 if(bonus||ngPack||!tiendaOpen||(seen()&&!preview))return;
 const still=()=>hand===cards&&cur==='pack'&&$('sum').classList.contains('on')&&!document.querySelector('dialog[open]')&&!$('uxOverlay').classList.contains('on')&&!document.hidden;
 try{
  const [list]=await Promise.all([available(),new Promise(ok=>setTimeout(ok,2500))]);
  const x=choose(list,cards);if(!x||!still())return;
  await fill(x);
  if(!still()||!tiendaOpen||(!preview&&!mark(x.p.id)))return;
  shownAt=performance.now();box.showModal();
  try{ga('aviso_tienda',{diseno:x.card.d})}catch{}
 }catch(e){console.warn('Aviso de tienda no disponible:',e)}
}
document.addEventListener('icmx:avatar-reward-summary',afterPack);

/* Ficha del álbum: entrada discreta y permanente a la playera de ese diseño. */
const link=document.createElement('button');link.type='button';link.id='fShop';link.hidden=true;$('fVers').after(link);
const drawFicha=renderFicha;
renderFicha=function(){
 const result=drawFicha.apply(this,arguments),id=fd,design=id&&ngDesign(id);
 if(link.dataset.design!==id){link.hidden=true;link.dataset.design=id||''}
 if(!design||design.ng||!tiendaOpen){link.hidden=true;return result}
 available().then(list=>{
  if(fd!==id)return;
  const p=list.find(x=>designId(x.id)===design.id);link.hidden=!p;if(!p)return;
  link.innerHTML='<span>Ver playera</span><span>'+money(p.effectivePrice)+'</span>';link.onclick=()=>{closeFicha();visit(p.id)};
 }).catch(()=>{link.hidden=true});
 return result;
};
/* Récords: del ranking de popularidad a la playera. Sin existencias, la fila queda igual. */
const SHIRT='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>';
const drawBoard=renderCommunityBoard;
renderCommunityBoard=function(){
 const result=drawBoard.apply(this,arguments),rows=[...$('communityRankRows').children];
 if(!tiendaOpen||!rows.length)return result;
 available().then(list=>rows.forEach(row=>{
  const p=row.isConnected&&!row.classList.contains('has-shirt')&&list.find(x=>designId(x.id)===row.dataset.design);if(!p)return;
  const name=row.querySelector('.pop-design-name'),text=document.createElement('span'),title=document.createElement('span'),buy=document.createElement('button');
  text.className='pop-text';title.textContent=name.lastChild.textContent;
  buy.type='button';buy.className='pop-buy';buy.innerHTML=SHIRT+'Comprar';buy.setAttribute('aria-label','Comprar playera '+title.textContent);
  buy.onclick=()=>{try{ga('ranking_comprar',{diseno:row.dataset.design})}catch{}visit(p.id)};
  name.lastChild.remove();text.append(title,buy);name.append(text);row.classList.add('has-shirt');
 })).catch(()=>{});
 return result;
};
function visit(id){
 box.close();mi=Math.max(0,MODES().findIndex(m=>m.id==='tienda'));go('tienda');if(!id)return;
 const frame=$('tiendaFrame'),open=()=>frame.contentWindow.abrirPlayera?.(id);
 try{if(frame.contentWindow.abrirPlayera)return open()}catch{}
 frame.addEventListener('load',open,{once:true});
}
el('.sp-go').onclick=()=>visit(product.id);
el('.sp-all').onclick=()=>visit();
el('.sp-close').onclick=()=>box.close();
// Solo se cierra con la X o con «atrás»; tocar fuera no lo quita.
box.addEventListener('click',e=>{if(settling()){e.stopPropagation();e.preventDefault()}},true);
box.addEventListener('cancel',e=>{if(settling())e.preventDefault()});
window.ICMX_SHOP_POPUP={close:()=>{if(box.open)box.close()}};
if(preview){
 // Sobre simulado: no consume sobres ni guarda cartas.
 const first=CB[params.get('carta')]||CB.hyrule_f;
 openPack=()=>{if(opening)return;hand=[CB.x_b,CB.kame_b,CB.mapa_e,CB.sonic_b,first].filter((c,i,all)=>c&&all.indexOf(c)===i);hand.forEach(c=>{c._new=true;c._prev=[];c._dnew=true;c._doneB=false});lastOpenedPack={kind:'test',number:0};opening=true;animateOpenedPack()};
 go('pack');
}

/* Menú: quien tiene una carta ve la oferta en la Tienda. */
let prices=null,pricesAt=0;
const until=ms=>new Date(ms).toLocaleDateString('es-MX',{day:'numeric',month:'long'});
function menuBonus(){
 const tab=document.querySelector('#mTabs>[data-mode=tienda]'),off=tiendaBonus?(tiendaBonus.pct===100?'Gratis':tiendaBonus.pct+'%'):'';
 if(tab){if(off)tab.dataset.off=off;else delete tab.dataset.off}
 const tile=document.querySelector('#mFan>[data-mode=tienda]');if(!tile)return;
 const b=tiendaBonus,free=b?.pct===100;let card=tile.querySelector('.mb-band');
 tile.classList.toggle('has-bonus',!!b);
 if(!b){card?.remove();return}
 if(!card){card=document.createElement('div');card.className='mb-band';tile.append(card)}
 const band=free?'PLAYERA GRATIS':b.pct+'% DE DESCUENTO';if(card.textContent!==band)card.textContent=band;
 if(!free&&Date.now()-pricesAt>300000){pricesAt=Date.now();available().then(list=>{prices=list.map(p=>[p.price,p.effectivePrice]);if(cur==='home')menuBonus()}).catch(()=>{})}
 const line=tile.querySelector('.lab span');line.className='mb-price';
 const ends='vence '+until(b.expiresAt).replace(/ de (\w{3})\w*$/,' $1');
 if(free){line.innerHTML='$0<em>Envío a convenir · '+ends+'</em>';return}
 if(!prices?.length){line.innerHTML='<i>En todas las playeras</i><em>Tienes hasta el '+until(b.expiresAt)+'</em>';return}
 const low=prices.reduce((a,x)=>x[1]<a[1]?x:a),same=prices.every(x=>x[1]===low[1]);
 line.innerHTML=(same?'':'<i>Desde</i> ')+'<s>'+money(low[0])+'</s>'+money(low[1]-Math.round(low[1]*b.pct/100))+'<em>Tienes hasta el '+until(b.expiresAt)+'</em>';
}
const home0=renderHome;renderHome=function(){const r=home0.apply(this,arguments);document.querySelector('#mFan>[data-mode=tienda] .lab span')?.classList.remove('mb-price');menuBonus();return r};
if(cur==='home'&&tiendaBonus)renderHome(); // carta recordada: la oferta sale desde el primer momento
})();
