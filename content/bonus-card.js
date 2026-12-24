/* Carta BONUS: sale como carta extra después de la quinta. La volteas tú; si hay más descuento, vuelve a girar. */
(()=>{
const SEEN='icmx-bonus-seen',seen=(k='')=>{try{return localStorage.getItem(SEEN+k)}catch{return null}},mark=(id,k='')=>{try{localStorage.setItem(SEEN+k,id)}catch{}};
const base='content/bonus/',calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,quiet=()=>typeof soundMuted!=='undefined'&&soundMuted;
const css=document.createElement('style');css.textContent=`
@property --mx{syntax:'<percentage>';inherits:true;initial-value:50%}
@property --my{syntax:'<percentage>';inherits:true;initial-value:50%}
@keyframes bxLight{0%{--mx:15%;--my:20%}50%{--mx:80%;--my:45%}100%{--mx:35%;--my:85%}}
/* La paleta sale de la carta: carbón cálido, bronce, marfil y su oro. El oro se reserva para el precio y el botón. */
#bx{--luz:#5c421d;--piso:#171109;--oro:#efd08a;border:0;padding:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#060509;color:#fff;overflow:hidden;font-family:AV,Avenir,system-ui,sans-serif;text-align:center;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#bx.free{--luz:#a8702a;--piso:#2b1709;--oro:#f6dc9c}
#bx::backdrop{background:#060509}
/* Se enciende la luz detrás de la carta cuando se sabe el premio. */
.bx-flood{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse 95vmin 78vmin at var(--lx,50%) var(--ly,36%),var(--luz) 0,var(--piso) 72%,#0b0805 125%)}
.bx-glow{position:absolute;inset:0;opacity:0;pointer-events:none;background:radial-gradient(circle at 50% 50%,#fff3d2 0,#f0c873 26%,#a8702a99 52%,#0000 78%)}
.bx-coins{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.bx-body{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(14px,env(safe-area-inset-top)) 24px max(10px,env(safe-area-inset-bottom));box-sizing:border-box}
.bx-say{position:absolute;left:24px;right:24px;bottom:calc(50% + min(150px,37vw,(100dvh - 200px)*.3582)*1.396 + 22px);margin:0;font-size:26px;line-height:1.15;font-weight:700;text-wrap:balance;transition:opacity .2s;outline:0}
.bx-say.off,#bx.won .bx-say{opacity:0}
.bx-card{position:relative;width:min(300px,74vw,calc((100dvh - 200px)*.7164));aspect-ratio:960/1340;flex:none;padding:0;border:0;background:none;cursor:pointer;perspective:1300px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;container-type:inline-size}
.bx-card:focus-visible{outline:2px solid #efd08a;outline-offset:14px;border-radius:5%}
#bx.won .bx-card{cursor:default;outline-color:transparent}
.bx-halo{position:absolute;inset:-45%;pointer-events:none;background:radial-gradient(closest-side,#e8b13f 0,#a86f1c70 42%,#0000 100%);opacity:.16;transform:scale(.8)}
#bx.won .bx-halo{display:none}
.bx-pos,.bx-tilt{position:absolute;inset:0;transform-style:preserve-3d}
.bx-tilt{transition:transform .2s ease-out}
.bx-sheet{position:absolute;inset:0;border-radius:5.2cqw;overflow:hidden;isolation:isolate;box-shadow:0 4cqw 10cqw #0008}
.bx-sheet img{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Puntitos de las cartas Especial (.fx.r-full .foil), encima del arte y sin tocarlo. Misma proporción que en el álbum. */
.bx-foil{position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:.5;background:radial-gradient(circle,#ffe9ad 0 .22cqw,transparent .385cqw) 0 0/3.571cqw 4.67cqw;-webkit-mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#0009 30%,#0000 70%);mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#0009 30%,#0000 70%);animation:bxLight 5s ease-in-out infinite alternate}
.bx-sweep{position:absolute;top:-20%;bottom:-20%;left:0;width:46%;pointer-events:none;mix-blend-mode:screen;opacity:0;background:linear-gradient(90deg,#0000,#ffcf5a55 30%,#fff3c8 50%,#ffcf5a55 70%,#0000);transform:translateX(-140%) rotate(16deg)}
/* Lo que ganaste: qué, cuánto pagas, hasta cuándo y qué hacer. */
.bx-end{position:absolute;visibility:hidden;width:min(400px,100%);color:#f8f1e2}
#bx.won .bx-end{position:static;visibility:visible;margin-top:26px}
#bx.won .bx-card{width:min(290px,70vw,calc((100dvh - 352px)*.7164))}
.bx-end h2{margin:0;font-size:22px;line-height:1.15;font-weight:700;outline:0;text-wrap:balance}
.bx-end s{text-decoration-thickness:.1em;opacity:.62}
.bx-big{margin:4px 0 0;color:var(--oro);font-size:92px;line-height:.98;font-weight:900;letter-spacing:-.05em;font-variant-numeric:tabular-nums}
.bx-big small{font-size:.44em;letter-spacing:-.02em;vertical-align:.88em;line-height:0;margin-left:.06em}
.bx-end p{margin:8px auto 18px;color:inherit;max-width:none;font-size:15px;line-height:1.35;text-wrap:balance}
.bx-end button{display:block;width:100%;min-height:54px;border:0;border-radius:12px;font:700 17px AV,Avenir,system-ui,sans-serif;cursor:pointer}
.bx-end button:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
#bxGo{background:var(--oro);color:#1c1208}#bxKeep{min-height:46px;margin-top:2px;background:none;color:inherit;font-size:15px}
.bx-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-height:700px){#bx.won .bx-card{width:min(66vw,calc((100dvh - 282px)*.7164))}#bx.won .bx-end{margin-top:16px}.bx-end h2{font-size:18px}.bx-big{font-size:64px}.bx-end p{margin:4px auto 10px;font-size:14px}.bx-end button{min-height:46px;font-size:16px}#bxKeep{min-height:44px;margin:0}.bx-say{font-size:22px}}
@media(min-width:900px){#bx.won .bx-body{flex-direction:row;gap:clamp(48px,7vw,110px);text-align:left}#bx.won .bx-card{width:min(400px,34vw,calc((100dvh - 110px)*.7164))}#bx.won .bx-end{margin:0;width:min(430px,38vw)}.bx-end h2{font-size:30px}.bx-big{font-size:clamp(110px,12vw,168px)}.bx-end p{font-size:18px;margin:14px 0 28px;text-wrap:wrap}.bx-end button{max-width:360px}}
@media(prefers-reduced-motion:reduce){#bx *{animation:none!important}}`;
document.head.append(css);

/* ===== Sonido: cinco piezas en el mismo tono, cada nivel sube. La gratis tiene la suya, con el golpe a los 2.2 s =====
   VOL queda por debajo de Holo, Dorada y Arte Especial (Jos, 23 dic: aturdían). Medido, unos 7 dB menos. */
const VOL={drop:.13,hit20:.08,hit30:.07,hit40:.065,gratis:.12},GOLPE=2200;
let ctx;const bufs={},live=new Set();
function wake(names){try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();ctx.resume();for(const n of names)bufs[n]=bufs[n]||fetch(base+n+'.mp3').then(r=>r.arrayBuffer()).then(a=>new Promise((ok,no)=>ctx.decodeAudioData(a,ok,no))).catch(()=>null)}catch{}}
function play(n,vol=VOL[n]){
 let stop=false,node=null;const h={stop(ms=140){stop=true;if(node){try{const t=ctx.currentTime;node.g.gain.cancelScheduledValues(t);node.g.gain.setValueAtTime(vol,t);node.g.gain.linearRampToValueAtTime(0,t+ms/1000);node.s.stop(t+ms/1000+.02)}catch{}}live.delete(h)}};
 if(quiet()||!ctx||!bufs[n])return h;const at=performance.now();live.add(h);
 bufs[n].then(b=>{if(!b||stop)return;const late=(performance.now()-at)/1000;if(late>b.duration)return;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=vol;s.connect(g).connect(ctx.destination);s.onended=()=>live.delete(h);s.start(0,late>.05?late:0);node={s,g}});return h;
}
const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};

const image=src=>new Promise(ok=>{const im=new Image();im.onload=()=>(im.decode?im.decode().catch(()=>{}):Promise.resolve()).then(()=>ok(im));im.onerror=()=>ok(null);im.src=src});
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
let busy=false;
async function reveal(b,done,more=false){
 if(busy)return;busy=true;
 const pct=Number(b.pct),isFree=pct===100,steps=isFree?[100]:[20,30,40].filter(x=>x<=pct),until=new Date(b.expiresAt).toLocaleDateString('es-MX',{day:'numeric',month:'long'});
 // La carta ya dice el premio; aquí se dice cuánto pagas. Sin precio confirmado no se inventa.
 const price=Number.isInteger(b.price)&&b.price>0?b.price:0,pay=Math.round(price*(100-pct)/100);
 const tag=c=>'$'+Math.floor(c/100).toLocaleString('es-MX')+(c%100?'<small>.'+String(c%100).padStart(2,'0')+'</small>':''),flat=c=>'$'+(c/100).toLocaleString('es-MX',{minimumFractionDigits:c%100?2:0});
 const lead=isFree?'¡Te ganaste una playera!':price?'Tu playera, de <s>'+flat(price)+'</s> a':'En tu próximo pedido',big=price?tag(pay):isFree?'Gratis':'−'+pct+'%';
 const note=isFree?'Solo pagas el envío, dentro de México.<br><b>Vence el '+until+'.</b>':'Para un solo pedido, con envío dentro de México.<br><b>Vence el '+until+'.</b>';
 wake(isFree?['drop','hit20','gratis']:['drop','hit20','hit30','hit40']);
 const d=document.createElement('dialog');d.id='bx';d.classList.toggle('free',isFree);d.setAttribute('aria-labelledby','bxSay');
 d.innerHTML='<i class="bx-flood"></i><i class="bx-glow"></i><canvas class="bx-coins"></canvas><div class="bx-body"><h2 class="bx-say off" id="bxSay" tabindex="-1" aria-live="polite">Hay una carta más</h2><button type="button" class="bx-card" aria-label="Voltear la carta"><i class="bx-halo"></i><span class="bx-pos" style="opacity:0"><span class="bx-tilt"><span class="bx-sheet"><img alt=""><i class="bx-foil"></i><i class="bx-sweep"></i></span></span></span></button><section class="bx-end" aria-labelledby="bxWin"><h2 id="bxWin" tabindex="-1">'+lead+'</h2><div class="bx-big"><span class="bx-n" aria-hidden="true">'+big+'</span><span class="bx-sr">'+(price?flat(pay):big)+'</span></div><p>'+note+'</p><div><button type="button" id="bxGo">'+(isFree?'Elegir mi playera':'Elegir mis playeras')+'</button><button type="button" id="bxKeep">'+(more?'Seguir':'Guardarla y seguir')+'</button></div></section></div>';
 document.body.append(d);d.showModal();
 const $q=s=>d.querySelector(s),say=$q('.bx-say'),card=$q('.bx-card'),halo=$q('.bx-halo'),pos=$q('.bx-pos'),tilt=$q('.bx-tilt'),sheet=$q('.bx-sheet'),face=sheet.querySelector('img'),sweep=$q('.bx-sweep'),flood=$q('.bx-flood'),num=$q('.bx-n'),go=$q('#bxGo'),still=calm();
 let closed=false,won=false,ready=false,sayT=0,tipT=0;
 try{stopRevealSfx();musicStop()}catch{}
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const talk=t=>{clearTimeout(sayT);say.classList.add('off');if(t)sayT=setTimeout(()=>{say.textContent=t;say.classList.remove('off')},200)};
 function end(store){if(closed)return;closed=true;clearTimeout(sayT);clearTimeout(tipT);for(const h of [...live])h.stop(260);try{musicForScreen()}catch{}d.close();d.remove();busy=false;done?.(store)}
 if(more)go.style.display='none'; // si falta la dorada, primero se ve completa
 go.onclick=()=>end(true);$q('#bxKeep').onclick=()=>end(false);
 d.addEventListener('cancel',e=>{e.preventDefault();if(won)end(false)});
 const lit=(o,z,ms)=>halo.animate([{opacity:o,transform:'scale('+z+')'}],{duration:ms,fill:'forwards',easing:'ease-out'});
 const shine=ms=>sweep.animate([{opacity:1,transform:'translateX(-140%) rotate(16deg)'},{opacity:1,transform:'translateX(290%) rotate(16deg)'}],{duration:ms,easing:'cubic-bezier(.4,0,.3,1)'});
 /* Media vuelta: el arte cambia cuando la carta queda de canto. */
 async function flip(im){
  await pos.animate([{transform:'none'},{transform:'scale(1.06) rotateY(90deg)'}],{duration:150,easing:'cubic-bezier(.5,0,.9,.6)'}).finished.catch(()=>{});if(closed)return;
  face.src=im.src;pos.animate([{transform:'scale(1.06) rotateY(-90deg)'},{transform:'none'}],{duration:420,easing:'cubic-bezier(.1,.8,.2,1)'});
 }
 const ims=await Promise.all([image(base+'back.webp'),...steps.map(x=>image(base+(x===100?'gratis':x)+'.webp?v=2'))]);if(closed)return;
 function fill(ms,peak){flood.animate([{opacity:0},{opacity:1}],{duration:ms,fill:'forwards',easing:'ease-out'});if(peak)$q('.bx-glow').animate([{opacity:peak,transform:'scale(.7)'},{opacity:0,transform:'scale(1.5)'}],{duration:760,easing:'cubic-bezier(.1,.7,.3,1)'})}
 /* Primero sube la carta, luego entra el texto y al final cae el precio. */
 function win(){
  won=true;mark(b.id,isFree?'-free':'');clearTimeout(sayT);
  const a=card.getBoundingClientRect();d.classList.add('won');d.setAttribute('aria-labelledby','bxWin');const z=card.getBoundingClientRect();
  if(innerWidth>=900){d.style.setProperty('--lx',(z.left+z.width/2)+'px');d.style.setProperty('--ly','50%')}
  if(still)flood.style.opacity=1;else{
   card.animate([{transform:'translate('+(a.left+a.width/2-z.left-z.width/2)+'px,'+(a.top+a.height/2-z.top-z.height/2)+'px) scale('+a.width/z.width+')'},{transform:'none'}],{duration:560,easing:'cubic-bezier(.6,0,.1,1)'});
   [...$q('.bx-end').children].forEach((e,i)=>e.animate([{opacity:0,transform:'translateY(26px)'},{opacity:1,transform:'none'}],{duration:440,delay:[300,380,1150,1250][i],easing:'cubic-bezier(.1,.8,.2,1)',fill:'backwards'}));
   if(price){num.textContent=flat(price);setTimeout(()=>{const t0=performance.now(),run=now=>{if(closed)return;const x=clamp((now-t0)/620),e=1-Math.pow(1-x,3);if(x<1){num.textContent='$'+Math.round((price+(pay-price)*e)/100);return requestAnimationFrame(run)}num.innerHTML=big;num.parentNode.animate([{transform:'scale(1.12)'},{transform:'none'}],{duration:340,easing:'cubic-bezier(.1,.8,.2,1)'});buzz(isFree?[60,40,120]:30)};requestAnimationFrame(run)},720)}
   setTimeout(()=>{if(!closed)shine(1100)},1500);
  }
  card.setAttribute('aria-label',isFree?'Tu carta Playera gratis':'Tu carta BONUS: '+pct+'% de descuento');try{ga('carta_descuento',{porcentaje:pct})}catch{}
  setTimeout(()=>{if(!closed)$q('#bxWin').focus({preventScroll:true})},700);
 }
 if(ims.some(i=>!i)){face.alt=isFree?'Playera gratis':pct+'% de descuento';pos.style.opacity=1;win();return}
 face.src=ims[0].src;
 /* 1. Cae una carta que no esperabas. */
 await wait(still?0:350);pos.style.opacity=1;
 if(!still)await pos.animate([{transform:'translateY(-95vh) rotate(-9deg)'},{transform:'translateY(0) rotate(0)',offset:.8,easing:'ease-out'},{transform:'translateY(-7px)',offset:.9},{transform:'none'}],{duration:640,easing:'cubic-bezier(.45,0,.75,.75)'}).finished.catch(()=>{});
 if(closed)return;play('drop');buzz(20);lit(.3,.95,500);say.classList.remove('off');shine(1300);
 ready=true;card.focus({preventScroll:true});tipT=setTimeout(()=>talk('Tócala'),2600);
 card.addEventListener('click',async()=>{
  if(!ready||won)return;ready=false;clearTimeout(tipT);talk('');
  if(still){face.src=ims.at(-1).src;play('hit20');win();return}
  if(isFree)return jackpot(ims[1]);
  /* 2. Se voltea; si hay más descuento, se carga y vuelve a girar. El color solo entra con el premio final. */
  for(let i=0;i<steps.length;i++){
   const hit=[420,850,1150][i],last=i===steps.length-1;
   if(i){await wait(520);if(closed)return;talk(i===1?'Espera…':'¡Todavía sube!')}
   play('hit'+steps[i]);
   if(i){buzz([12,70,12,50,12]);lit(.7,1.1,hit);charge(hit-150,2+i*2)}
   await wait(hit-150);if(closed)return;
   flip(ims[i+1]);await wait(150);if(closed)return;buzz(last?[45,30,90]:35);
   if(last){talk('');fill(700,[.18,.3,.45][i]);await wait(620);if(!closed)win()}else lit(.34,1.1,300);
  }
 });
 /* Tiembla cada vez más y se encoge un poco antes de soltar. */
 function charge(ms,amp){const n=Math.round(ms/32),k=[];for(let i=0;i<=n;i++){const x=i/n,q=x*x*amp*(i%2?1:-1);k.push({transform:'translate('+q.toFixed(1)+'px,'+((Math.random()-.5)*x*amp).toFixed(1)+'px) rotate('+(q*.16).toFixed(2)+'deg) scale('+(1-x*.05).toFixed(3)+')'})}k.at(-1).transform='scale(.95)';pos.animate(k,{duration:ms})}
 /* Playera gratis: carga larga, silencio y golpe a los 2.2 s, igual que su sonido. */
 async function jackpot(im){
  const t0=performance.now(),at=ms=>wait(Math.max(0,t0+ms-performance.now()));
  play('gratis');talk('Espera…');buzz([15,260,18,220,22,180,26,140,30,100,34,70,38,50,42,40,46,30,50]);
  charge(GOLPE-130,9);lit(1,1.25,GOLPE-130);
  await at(GOLPE-330);talk('');await at(GOLPE-130);if(closed)return;
  halo.animate([{opacity:0}],{duration:90,fill:'forwards'});pos.animate([{transform:'scale(.95)'},{transform:'scale(.82)'}],{duration:140,easing:'ease-in',fill:'forwards'});
  await at(GOLPE);if(closed)return;
  for(const x of pos.getAnimations())x.cancel();
  face.src=im.src;fill(700,1);coins();buzz([120,40,60,40,220]);
  pos.animate([{transform:'scale(1.5) rotate(-7deg)'},{transform:'scale(1) rotate(0)'}],{duration:620,easing:'cubic-bezier(.08,.9,.15,1)'});
  await wait(950);if(!closed)win();
 }
 /* Monedas de Insert Coin: una sola explosión, siempre por detrás de la carta. */
 async function coins(){
  const cv=$q('.bx-coins'),sp=await image(base+'moneda.webp');if(!sp||closed)return;
  const g=cv.getContext('2d'),q=Math.min(2,devicePixelRatio||1),W=innerWidth,H=innerHeight,u=Math.min(W,H)/390;cv.width=W*q;cv.height=H*q;g.scale(q,q);
  const r=card.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,n=W<700?34:52,L=[];
  for(let i=0;i<n;i++){const z=i/n,a=-Math.PI/2+((i*.618)%1-.5)*Math.PI*1.5,v=(620+((i*.37)%1)*620)*Math.max(1,u*.9);L.push({x:cx+Math.cos(a)*r.width*.3,y:cy+Math.sin(a)*r.height*.3,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:(11+z*z*24)*Math.max(1,u*.8),p:i,w:5+((i*.71)%1)*7})}
  let t=performance.now();const step=now=>{if(closed)return;const dt=Math.min(.033,(now-t)/1000);t=now;g.clearRect(0,0,W,H);let on=0;
   for(const m of L){if(m.y>H+60)continue;on++;m.vy+=1750*dt;m.vx*=1-.6*dt;m.x+=m.vx*dt;m.y+=m.vy*dt;m.p+=m.w*dt;const c=Math.cos(m.p),k=Math.max(.08,Math.abs(c)),e=m.r*.2*Math.abs(Math.sin(m.p))*(c<0?-1:1);
    g.fillStyle='#7a4a16';g.beginPath();g.ellipse(m.x+e,m.y,m.r*k,m.r,0,0,7);g.fill();g.drawImage(sp,m.x-m.r*k,m.y-m.r,m.r*2*k,m.r*2)}
   if(on)requestAnimationFrame(step);else g.clearRect(0,0,W,H)};requestAnimationFrame(step);
 }
 const lean=e=>{if(still||!won)return;const r=card.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width),y=clamp((e.clientY-r.top)/r.height);tilt.style.transform='rotateY('+((x-.5)*20).toFixed(1)+'deg) rotateX('+((.5-y)*16).toFixed(1)+'deg)'};
 const rest=()=>{tilt.style.transform=''};
 card.addEventListener('pointermove',lean);card.addEventListener('pointerleave',rest);card.addEventListener('pointercancel',rest);
}
globalThis.icmxBonusReveal=reveal;

/* ===== Conexión con el álbum ===== */
if(typeof finishDiscovery!=='function')return;
let pending=[];
let checkGeneration=0;
// Precio vigente si todas las playeras disponibles cuestan lo mismo; si no, el panel no muestra importes. No detiene la carta.
let priceNow=null;const price=()=>priceNow??=fetch('https://ncsloozpsjhflujpwqoi.supabase.co/rest/v1/rpc/icmx_live_shop_catalog',{method:'POST',headers:{apikey:'sb_publishable_PPGKmfFIRCeGddg91hX1QA__4TOC3HP','Content-Type':'application/json'},body:'{}',credentials:'omit'}).then(r=>r.ok?r.json():Promise.reject()).then(l=>{const v=new Set(l.filter(p=>p.active).map(p=>p.offer_price??p.offerPrice??p.price));return v.size===1?[...v][0]:0}).catch(()=>{priceNow=null;return 0});
// Devuelve las cartas que aún no se han mostrado, en orden: BONUS y después la dorada.
async function check(){const gen=++checkGeneration,uid=cloudSync?.navidadIdentity?.();if(!tiendaOpen||!uid||!cloudSync?.myBonus){tiendaBonus=null;return []}const [b,f]=await Promise.all([cloudSync.myBonus(),cloudSync.myFree?.()??null]);if(gen!==checkGeneration||uid!==cloudSync?.navidadIdentity?.())return [];const ok=x=>x&&!x.reserved&&Number(x.expiresAt)>Date.now()?x:null,bonus=ok(b),gift=ok(f);tiendaBonus=gift||bonus;if(cur==='home')renderHome();price().then(v=>{for(const c of [bonus,gift])if(c)c.price=v});return [bonus&&seen()!==bonus.id?bonus:null,gift&&seen('-free')!==gift.id?gift:null].filter(Boolean)}
window.addEventListener('focus',()=>check().catch(()=>{}));
setInterval(()=>{if(!document.hidden&&cur==='home'&&tiendaOpen)check().catch(()=>{})},30000);
window.addEventListener('storage',()=>{tiendaBonus=null;check().catch(()=>{})});
const menuGo=go;go=function(id){if(id==='home')tiendaBonus=null;const result=menuGo.apply(this,arguments);if(id==='home')check().catch(()=>{});return result};

const stack0=buildStack;buildStack=function(){pending=[];const h=hand;if(!ngPack)check().then(b=>{if(hand===h&&cur==='pack')pending=b}).catch(()=>{});return stack0.apply(this,arguments)};
const finish0=finishDiscovery;finishDiscovery=function(){
 const cards=pending;pending=[];if(!cards.length||cur!=='pack')return finish0.apply(this,arguments);
 const next=()=>{const b=cards.shift();reveal(b,store=>{if(cards.length&&cur==='pack')return next();if(cur==='pack')finish0();if(store)go('tienda')},cards.length>0)};
 next();
};
document.addEventListener('icmx:tienda-abierta',()=>{let n=0;const t=setInterval(()=>{if(cloudSync?.myBonus||++n>20){clearInterval(t);check()}},1000)});
})();
