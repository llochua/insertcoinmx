/* Aviso de la tienda: la carta que ya te salió, convertida en playera. Sustituye ese día al aviso de Navidad.
   Vista de prueba, sin contar visitas: ?preview=tienda  ·  ?preview=tienda&carta=polystation_r simula que tienes esa carta. */
(()=>{
const KEY='icmx-tienda-popup-v1',SECOND='2027-01-01',MASK='tienda/mockups/mascara-playera.webp';
const RARITY={f:4,r:3,e:2,b:1},NEWCOMER=['hyrule','neo','polystation','gameover'];
const params=new URLSearchParams(location.search),preview=params.get('preview')==='tienda',simulated=preview&&params.get('carta');
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}};
const write=v=>{try{localStorage.setItem(KEY,JSON.stringify(v));return true}catch{return false}};
/* Primera vez en la próxima entrada; segunda y última desde el 1 de enero. */
const due=()=>{if(preview)return true;const seen=read();return !seen.n||(seen.n===1&&today()>=SECOND&&seen.d<SECOND)};
const money=cents=>'$'+(cents/100).toLocaleString('es-MX',{maximumFractionDigits:2});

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
@media(prefers-reduced-motion:no-preference){
#shopPopup[open] .sp-card{animation:spCard .45s cubic-bezier(.2,.8,.2,1) both}
#shopPopup[open] .sp-shirt{animation:spShirt .7s .45s cubic-bezier(.2,.9,.25,1) both}
}
@keyframes spCard{from{opacity:0;transform:translateY(24px) rotate(-2deg)}}
@keyframes spShirt{from{opacity:0;transform:translate(-30%,-8%) rotate(-9deg) scale(.42)}35%{opacity:1}}
`;document.head.append(css);

const box=document.createElement('dialog');box.id='shopPopup';box.setAttribute('aria-labelledby','shopPopupTitle');
box.innerHTML='<div class="sp-body"><h2 id="shopPopupTitle" tabindex="-1" autofocus></h2><div class="sp-stage"><div class="sp-scene"><div class="sp-card"><div class="fx"><img alt=""><i class="foil"></i><i class="glare"></i></div></div><div class="sp-shirt"><img alt=""></div></div></div><p class="sp-info"><strong></strong><span></span></p><button type="button" class="sp-go">Ver playera</button><button type="button" class="sp-all">La tienda está abierta. Ver todas</button></div><button type="button" class="sp-close" aria-label="Cerrar"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="m5 5 12 12M17 5 5 17"/></svg></button>';
document.body.append(box);
const el=q=>box.querySelector(q);
let product=null,shownAt=0;
const settling=()=>performance.now()-shownAt<1300; // mientras entra la playera, ningún toque lo cierra ni lo abre

/* La carta más rara que ya tienes y cuya playera sigue disponible; si empatan, la de más piezas. */
function choose(list){
 const pieces=p=>Object.values(p.stock||{}).reduce((n,x)=>n+x,0),last=read().id;
 const items=list.filter(p=>p.active&&p.mockup&&pieces(p)>0).map(p=>({p,design:designId(p.id)})).filter(x=>x.design);
 const has=k=>simulated?simulated===k:S.have[k]>0;
 const owned=items.flatMap(x=>Object.keys(RARITY).map(v=>({...x,v,card:CB[x.design+'_'+v]}))).filter(x=>x.card?.img&&has(x.card.k))
  .sort((a,b)=>(a.p.id===last)-(b.p.id===last)||RARITY[b.v]-RARITY[a.v]||pieces(b.p)-pieces(a.p))[0];
 if(owned)return {...owned,owned:true};
 const pick=NEWCOMER.map(id=>items.find(x=>x.p.id===id)).find(Boolean)||items[0];
 return pick&&{...pick,card:CB[pick.design+'_b'],owned:false};
}
const loaded=img=>img.decode?img.decode():Promise.resolve();
async function fill(x){
 product=x.p;
 el('h2').innerHTML=x.owned?'<span>Ya tienes la carta.</span><span>Te falta la playera.</span>':'<span>Esta carta</span><span>también se usa.</span>';
 el('.sp-info strong').textContent=x.p.name;
 el('.sp-info span').innerHTML=money(x.p.effectivePrice)+' <small>+ envío</small>';
 const shirt=el('.sp-shirt img'),mask=new Image();shirt.alt='Playera '+x.p.name;shirt.src='tienda/'+x.p.mockup;mask.src=MASK;
 const fx=el('.fx');fx.className='fx idle r-'+x.card.r;el('.fx>img').alt='Carta '+x.p.name;
 await Promise.all([loaded(shirt),loaded(mask),mountFaceValue(fx,x.card)]);
}
const clear=()=>cur==='home'&&(preview||onStarted&&!ON_PREVIEW&&!needsEntryAccess())&&!$('title').classList.contains('on')&&!$('onb').classList.contains('on')&&$('entryAccount').hidden&&!($('icmxGuestGate')&&!$('icmxGuestGate').hidden)&&!document.querySelector('dialog[open]');

let state='idle',since=0,timer=0; // idle → loading → ready → done
const giveUp=()=>{state='done';if(cur==='home')ngDailyPopup()};
async function prepare(){
 state='loading';
 try{
  const r=await fetch('https://ncsloozpsjhflujpwqoi.supabase.co/rest/v1/rpc/icmx_live_shop_catalog',{method:'POST',headers:{apikey:'sb_publishable_PPGKmfFIRCeGddg91hX1QA__4TOC3HP','Content-Type':'application/json'},body:'{}',credentials:'omit',signal:AbortSignal.timeout?.(8000)});
  if(!r.ok)throw Error('Catálogo HTTP '+r.status);
  const x=choose(await r.json());if(!x)throw Error('Sin playeras disponibles');
  await Promise.all([fill(x),new Promise(ok=>setTimeout(ok,900))]); // deja ver el menú antes de aparecer
  state='ready';show();
 }catch(e){console.warn('Aviso de tienda no disponible:',e);giveUp()}
}
function show(){
 if(state!=='ready'||!clear())return;
 if(!tiendaOpen)return giveUp();
 if(!preview&&!write({n:(read().n||0)+1,d:today(),id:product.id}))return giveUp();
 state='done';shownAt=performance.now();box.showModal();
}
/* El menú pregunta aquí antes de mostrar Navidad: true = hoy le toca a la tienda. */
function claim(){
 if(preview){tick();return true}
 if(read().d===today())return true;
 if(state==='done'||!due())return false;
 tick();return true;
}
function tick(){
 if(state==='ready')return show();
 if(state!=='idle'||timer||!clear())return;
 since=since||Date.now();
 const waited=Date.now()-since,restoring=globalThis.icmxAvatarAuthUser?.id&&!Object.keys(S.have).length;
 // Espera la confirmación de la tienda y, con cuenta, a que lleguen sus cartas.
 if(tiendaOpen&&(!restoring||waited>5000))return prepare();
 if(waited>6000)return giveUp();
 timer=setTimeout(()=>{timer=0;tick()},400);
}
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
window.ICMX_SHOP_POPUP={claim,close:()=>{if(box.open)box.close()}};
if(cur==='home')ngDailyPopup();
if(preview){document.addEventListener('icmx:tienda-abierta',tick);tick()}
})();
