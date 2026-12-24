/* Carta BONUS: sale como carta extra después de la quinta. La volteas tú; si hay más descuento, vuelve a girar. */
(()=>{
const SEEN='icmx-bonus-seen',seen=(k='')=>{try{return localStorage.getItem(SEEN+k)}catch{return null}},mark=(id,k='')=>{try{localStorage.setItem(SEEN+k,id)}catch{}};
const base='content/bonus/',calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,quiet=()=>typeof soundMuted!=='undefined'&&soundMuted;
const css=document.createElement('style');css.textContent=`
@property --mx{syntax:'<percentage>';inherits:true;initial-value:50%}
@property --my{syntax:'<percentage>';inherits:true;initial-value:50%}
@keyframes bxLight{0%{--mx:15%;--my:20%}50%{--mx:80%;--my:45%}100%{--mx:35%;--my:85%}}
#bx{border:0;padding:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#060509;color:#fff;overflow:hidden;font-family:AV,Avenir,system-ui,sans-serif;text-align:center;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#bx::backdrop{background:#060509}
.bx-body{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(14px,env(safe-area-inset-top)) 20px max(14px,env(safe-area-inset-bottom));box-sizing:border-box}
.bx-say{min-height:64px;display:flex;align-items:flex-end;justify-content:center;margin:0 0 22px;font-size:26px;line-height:1.15;font-weight:700;text-wrap:balance;transition:opacity .22s;outline:0;position:relative;z-index:2}
.bx-say.off{opacity:0}
.bx-card{position:relative;width:min(300px,74vw,calc((100dvh - 290px)*.7164));aspect-ratio:960/1340;flex:none;padding:0;border:0;background:none;cursor:pointer;perspective:1100px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;container-type:inline-size}
.bx-card:focus-visible{outline:2px solid #ffd400;outline-offset:14px;border-radius:5%}
.bx-halo{position:absolute;inset:-45%;pointer-events:none;background:radial-gradient(closest-side,#e8b13f 0,#a86f1c70 42%,#0000 100%);opacity:.16;transform:scale(.8)}
.bx-pos,.bx-tilt{position:absolute;inset:0;transform-style:preserve-3d}
.bx-tilt{transition:transform .2s ease-out}
.bx-sheet{position:absolute;inset:0;border-radius:5.2cqw;overflow:hidden;isolation:isolate;box-shadow:0 5cqw 12cqw #000b;backface-visibility:visible}
.bx-sheet img{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Puntitos de las cartas Especial (.fx.r-full .foil), encima del arte y sin tocarlo. Misma proporción que en el álbum. */
.bx-foil{position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:.5;background:radial-gradient(circle,#ffe9ad 0 .22cqw,transparent .385cqw) 0 0/3.571cqw 4.67cqw;-webkit-mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#0009 30%,#0000 70%);mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#0009 30%,#0000 70%);animation:bxLight 5s ease-in-out infinite alternate}
.bx-sweep{position:absolute;top:-20%;bottom:-20%;left:0;width:46%;pointer-events:none;mix-blend-mode:screen;opacity:0;background:linear-gradient(90deg,#0000,#ffcf5a55 30%,#fff3c8 50%,#ffcf5a55 70%,#0000);transform:translateX(-140%) rotate(16deg)}
.bx-star{position:absolute;left:50%;top:50%;pointer-events:none;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M10 0C10.8 6.5 13.5 9.2 20 10C13.5 10.8 10.8 13.5 10 20C9.2 13.5 6.5 10.8 0 10C6.5 9.2 9.2 6.5 10 0Z' fill='%23ffe08a'/%3E%3C/svg%3E") center/contain no-repeat;opacity:0}
/* Al ganar: la carta sube al escenario y un panel de color entra con lo que vale, cuándo vence y qué hacer. */
.bx-end{position:absolute;left:0;right:0;bottom:0;z-index:2;box-sizing:border-box;padding:22px 22px max(8px,env(safe-area-inset-bottom));background:#ffd400;color:#120f1a;text-align:left;visibility:hidden}
.bx-in{max-width:460px;margin:auto}
#bx.won .bx-end{visibility:visible}#bx.won .bx-in>*{animation:bxUp .42s both}#bx.won .bx-in>:nth-child(2){animation-delay:.1s}#bx.won .bx-in>:nth-child(3){animation-delay:.17s}#bx.won .bx-in>:nth-child(4){animation-delay:.23s}
.bx-end h2{margin:0;letter-spacing:0;font-size:17px;line-height:1.2;font-weight:700;outline:0}
.bx-big{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:14px;margin-top:8px;text-wrap:balance;font-size:clamp(52px,17.5vw,78px);line-height:.95;font-weight:900;letter-spacing:-.035em}
.bx-big s{font-size:.36em;letter-spacing:-.02em;font-weight:700;text-decoration-thickness:.09em}
.bx-end p{margin:12px 0 16px;color:inherit;max-width:none;font-size:15px;line-height:1.35}
.bx-end p b{font-weight:800}
.bx-end button{display:block;width:100%;min-height:54px;border:0;border-radius:12px;font:700 17px AV,Avenir,system-ui,sans-serif;cursor:pointer}
.bx-end button:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
#bxGo{background:#120f1a;color:#fff}#bxKeep{min-height:46px;background:none;color:inherit;font-size:15px}
#bx.won .bx-say{display:none}
#bx.won .bx-body{padding-bottom:calc(var(--ph,300px) + 14px)}
#bx.won .bx-card{width:min(330px,80vw,calc((100dvh - var(--ph,300px) - 44px)*.7164))}
/* Gratis: se invierte. Escenario rojo encendido y panel oscuro con letras doradas. */
.bx-red{position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 34%,#f0402b 0,#c3141d 45%,#6d0613 100%)}
#bx.free{--ray:#ffb31f8c}
#bx.free .bx-end{background:#120f1a;color:#fff}
#bx.free .bx-end .bx-big{letter-spacing:-.035em;color:#ffd400;font-size:clamp(42px,13.4vw,64px);line-height:.95;font-weight:900;margin-top:0}
#bx.free #bxGo{background:#ffd400;color:#120f1a}
@media(min-width:900px){.bx-end{left:auto;top:0;width:42vw;display:flex;align-items:center;padding:40px}.bx-in{margin:0;width:100%}.bx-end h2{font-size:22px}.bx-big{font-size:clamp(58px,6.6vw,108px)}#bx.free .bx-end .bx-big{font-size:clamp(56px,6vw,96px)}.bx-end p{font-size:18px;margin:20px 0 28px}
#bx.won .bx-body{padding-bottom:14px;padding-right:calc(42vw + 20px)}#bx.won .bx-card{width:min(430px,40vw,calc((100dvh - 90px)*.7164))}}
@keyframes bxUp{from{opacity:0;transform:translateY(14px)}}
/* Playera gratis: rayos, onda, destello y monedas */
.bx-rays{position:absolute;left:50%;top:50%;width:190vmax;height:190vmax;margin:-95vmax;pointer-events:none;opacity:0;background:repeating-conic-gradient(var(--ray,#ffd86640) 0 7.5deg,#0000 7.5deg 15deg);-webkit-mask:radial-gradient(closest-side,#000 12%,#0007 40%,#0000 82%);mask:radial-gradient(closest-side,#000 12%,#0007 40%,#0000 82%)}
.bx-ring{position:absolute;left:50%;top:50%;width:100%;aspect-ratio:1;margin:-50%;border-radius:50%;border:3cqw solid #ffe39a;pointer-events:none;opacity:0}
.bx-flash{position:absolute;inset:0;pointer-events:none;opacity:0;z-index:3;background:radial-gradient(circle at 50% 42%,#fff 0,#fff3cf 30%,#ffc94a 75%,#d98a12 100%)}
.bx-coins{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
@media(max-height:620px){.bx-say{min-height:0;margin-bottom:12px;font-size:21px}.bx-card{width:min(74vw,calc((100dvh - 260px)*.7164))}.bx-end{padding-top:14px}.bx-end h2{font-size:15px}.bx-big{font-size:46px}#bx.free .bx-end .bx-big{font-size:36px}.bx-end p{margin:7px 0 10px;font-size:14px}.bx-end button{min-height:46px}#bxKeep{min-height:44px}}
@media(prefers-reduced-motion:reduce){#bx *{animation:none!important}}`;
document.head.append(css);

/* ===== Sonido: cinco piezas en el mismo tono, cada nivel sube. La gratis tiene la suya, con el golpe a los 2.2 s =====
   VOL iguala el nivel percibido de Holo, Dorada y Arte Especial del álbum. */
const VOL={drop:.34,hit20:.19,hit30:.17,hit40:.16,gratis:.3},GOLPE=2200;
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

 // La carta ya dice el porcentaje; el panel dice cuánto pagas. Sin precio confirmado, no se inventa.
 const peso=c=>'$'+(c/100).toLocaleString('es-MX',{minimumFractionDigits:c%100?2:0,maximumFractionDigits:2}),price=Number.isInteger(b.price)&&b.price>0?b.price:0;
 const lead=isFree?'¡Te ganaste una playera!':price?'Con tu '+pct+'%, cada playera te queda en':'En las playeras de tu próximo pedido',big=price?peso(Math.round(price*(100-pct)/100))+' <s>'+peso(price)+'</s>':pct+'% menos';
 wake(isFree?['drop','hit20','gratis']:['drop','hit20','hit30','hit40']);
 const d=document.createElement('dialog');d.id='bx';d.classList.toggle('free',isFree);d.setAttribute('aria-labelledby','bxSay');
 d.innerHTML='<div class="bx-body"><h2 class="bx-say off" id="bxSay" tabindex="-1" aria-live="polite">Hay una carta más</h2><button type="button" class="bx-card" aria-label="Voltear la carta"><i class="bx-halo"></i><span class="bx-pos" style="opacity:0"><span class="bx-tilt"><span class="bx-sheet"><img alt=""><i class="bx-foil"></i><i class="bx-sweep"></i></span></span></span></button><section class="bx-end" aria-labelledby="bxWin"><div class="bx-in"><h2 id="bxWin" tabindex="-1"'+(isFree?' class="bx-big"':'')+'>'+lead+'</h2>'+(isFree?'':'<div class="bx-big">'+big+'</div>')+'<p><b>Vence el '+until+'.</b> '+(isFree?'Elige diseño y talla. Solo pagas el envío, dentro de México.':'Sirve para un pedido, con envío dentro de México.')+'</p><div><button type="button" id="bxGo">'+(isFree?'Elegir mi playera':'Elegir mis playeras')+'</button><button type="button" id="bxKeep">'+(more?'Seguir':'Guardarla y seguir')+'</button></div></div></section></div>';
 document.body.append(d);d.showModal();
 const $q=s=>d.querySelector(s),say=$q('.bx-say'),card=$q('.bx-card'),halo=$q('.bx-halo'),pos=$q('.bx-pos'),tilt=$q('.bx-tilt'),sheet=$q('.bx-sheet'),face=sheet.querySelector('img'),sweep=$q('.bx-sweep'),go=$q('#bxGo'),still=calm();
 let closed=false,won=false,ready=false,sayT=0,tipT=0;
 try{stopRevealSfx();musicStop()}catch{}
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const talk=t=>{clearTimeout(sayT);say.classList.add('off');if(t)sayT=setTimeout(()=>{say.textContent=t;say.classList.remove('off')},200)};
 function end(store){if(closed)return;closed=true;clearTimeout(sayT);clearTimeout(tipT);for(const h of [...live])h.stop(260);try{musicForScreen()}catch{}d.close();d.remove();busy=false;done?.(store)}
 if(more)go.style.display='none'; // si falta la dorada, primero se ve completa
 go.onclick=()=>end(true);$q('#bxKeep').onclick=()=>end(false);
 d.addEventListener('cancel',e=>{e.preventDefault();if(won)end(false)});
 const lit=(o,z,ms)=>halo.animate([{opacity:o,transform:'scale('+z+')'}],{duration:ms,fill:'forwards',easing:'ease-out'});
 function stars(n,far){if(still)return;const w=card.clientWidth;for(let i=0;i<n;i++){const e=document.createElement('i');e.className='bx-star';const a=(i+Math.random()*.7)/n*Math.PI*2,z=w*(.035+Math.random()*.075),x=Math.cos(a)*w*(.52+Math.random()*far),y=Math.sin(a)*w*(.72+Math.random()*far);e.style.width=e.style.height=z+'px';e.style.margin=-z/2+'px';card.append(e);
  e.animate([{opacity:0,transform:'translate('+x*.72+'px,'+y*.72+'px) scale(.2) rotate(0)'},{opacity:1,transform:'translate('+x*.95+'px,'+y*.95+'px) scale(1) rotate(45deg)',offset:.3},{opacity:0,transform:'translate('+x*1.06+'px,'+y*1.06+'px) scale(.3) rotate(90deg)'}],{duration:900+Math.random()*900,delay:Math.random()*260,easing:'ease-out',fill:'both'}).onfinish=()=>e.remove()}}
 const shine=ms=>sweep.animate([{opacity:1,transform:'translateX(-140%) rotate(16deg)'},{opacity:1,transform:'translateX(290%) rotate(16deg)'}],{duration:ms,easing:'cubic-bezier(.4,0,.3,1)'});
 /* Un giro completo; el arte cambia cuando la carta queda de canto y no se ve. */
 function spin(im,ms,big){
  const n=big?2:1,cut=.5*n-.25; // vuelta en la que queda de canto
  const k=[];for(let i=0;i<=40;i++){const x=i/40,e=1-Math.pow(1-x,3.2),turn=e*n;k.push({transform:'translateZ('+(Math.sin(Math.PI*e)*(big?170:110)).toFixed(1)+'px) rotateY('+(turn*360).toFixed(1)+'deg)'})}
  const xCut=1-Math.pow(1-cut/n,1/3.2);setTimeout(()=>{if(!closed)face.src=im.src},ms*xCut);
  /* de espaldas el arte se vería en espejo: la hoja se compensa en ese tramo */
  for(let v=0;v<n;v++){const a=1-Math.pow(1-(v+.25)/n,1/3.2),z=1-Math.pow(1-(v+.75)/n,1/3.2);setTimeout(()=>sheet.style.transform='scaleX(-1)',ms*a);setTimeout(()=>sheet.style.transform='',ms*z)}
  pos.animate(k,{duration:ms,easing:'linear'});return wait(ms);
 }
 const ims=await Promise.all([image(base+'back.webp'),...steps.map(x=>image(base+(x===100?'gratis':x)+'.webp?v=2'))]);if(closed)return;
 if(ims.some(i=>!i)){face.alt=isFree?'Playera gratis':pct+'% de descuento';pos.style.opacity=1;say.classList.remove('off');win();return}
 face.src=ims[0].src;
 function win(){
  won=true;mark(b.id,isFree?'-free':'');clearTimeout(sayT);
  const a=card.getBoundingClientRect(),end=$q('.bx-end'),side=innerWidth>=900;
  d.style.setProperty('--ph',end.offsetHeight+'px');d.classList.add('won');d.setAttribute('aria-labelledby','bxWin');
  const z=card.getBoundingClientRect();
  if(!still){card.animate([{transform:'translate('+(a.left+a.width/2-z.left-z.width/2)+'px,'+(a.top+a.height/2-z.top-z.height/2)+'px) scale('+a.width/z.width+')'},{transform:'none'}],{duration:620,easing:'cubic-bezier(.2,1.25,.35,1)'});
   end.animate([{transform:side?'translateX(100%)':'translateY(100%)'},{transform:'none'}],{duration:520,easing:'cubic-bezier(.15,1,.3,1)'});
   if(!isFree){const y=ray();y.animate([{opacity:0},{opacity:{20:.35,30:.6,40:1}[pct]}],{duration:500,fill:'forwards'})}}
  card.setAttribute('aria-label',isFree?'Tu carta Playera gratis':'Tu carta BONUS: '+pct+'% de descuento');try{ga('carta_descuento',{porcentaje:pct})}catch{}setTimeout(()=>{if(!closed)$q('#bxWin').focus({preventScroll:true})},700)}
 function ray(){const e=document.createElement('i');e.className='bx-rays';card.prepend(e);e.animate([{transform:'rotate(0)'},{transform:'rotate(360deg)'}],{duration:46000,iterations:Infinity});return e}
 addEventListener('resize',function f(){if(closed)return removeEventListener('resize',f);if(won)d.style.setProperty('--ph',$q('.bx-end').offsetHeight+'px')});
 /* 1. Cae una carta que no esperabas. */
 await wait(still?0:350);pos.style.opacity=1;
 if(!still)await pos.animate([{transform:'translateY(-95vh) rotate(-9deg)'},{transform:'translateY(0) rotate(0)',offset:.8,easing:'ease-out'},{transform:'translateY(-7px)',offset:.9},{transform:'none'}],{duration:640,easing:'cubic-bezier(.45,0,.75,.75)'}).finished.catch(()=>{});
 if(closed)return;play('drop');buzz(20);lit(.3,.95,500);say.classList.remove('off');shine(1300);
 ready=true;card.focus({preventScroll:true});tipT=setTimeout(()=>talk('Tócala'),2600);
 card.addEventListener('click',async()=>{
  if(!ready||won)return;ready=false;clearTimeout(tipT);talk('');
  if(still){face.src=ims.at(-1).src;play('hit20');win();return}
  if(isFree){await jackpot(ims[1]);return}
  for(let i=0;i<steps.length;i++){
   const pre=[420,850,1150][i],last=i===steps.length-1;
   if(i){await wait(620);if(closed)return;talk(i===1?'Espera…':'¡Todavía sube!')}
   play('hit'+steps[i]);
   if(i){ /* la luz la recorre cada vez más rápido y vuelve a girar */
    buzz([12,70,12,50,12]);lit(.75,1.15,pre);shine(pre*.55);setTimeout(()=>{if(!closed)shine(pre*.4)},pre*.5);
    pos.animate([{transform:'none'},{transform:'scale(.94)'}],{duration:pre-260,easing:'ease-in',fill:'none'});await wait(pre-260);if(closed)return;
    spin(ims[i+1],i===2?1150:900,i===2);await wait(260);
   }else{spin(ims[1],900,false);await wait(pre)}
   if(closed)return;buzz(i?[45,30,90]:35);lit(last?.34+.08*i:.28,last?1.15+.15*i:1,350);stars(10+8*i,.25+.12*i);
   await wait(i===2?760:560);if(closed)return;shine(900);
   if(last){win();if(i===2)setTimeout(()=>{if(!closed)stars(22,.6)},500)}
  }
 });
 /* Playera gratis: la carta se carga y tiembla, todo se calla un instante y revienta en monedas. */
 async function jackpot(im){
  const t0=performance.now(),until=ms=>wait(Math.max(0,t0+ms-performance.now())),body=$q('.bx-body');
  const mk=(c,first,to=card)=>{const e=document.createElement(c==='bx-coins'?'canvas':'i');e.className=c;first?to.prepend(e):to.append(e);return e};
  const rays=ray(),red=mk('bx-red',true,d),flash=mk('bx-flash',false,d);
  play('gratis');talk('Espera…');buzz([15,260,18,220,22,180,26,140,30,100,34,70,38,50,42,40,46,30,50]);
  // Carga: cada vez tiembla más, la luz se junta alrededor.
  const k=[];for(let i=0;i<=54;i++){const x=i/54,a=x*x*7,s=i%2?1:-1;k.push({transform:'translate('+(s*a*(.6+Math.random()*.4)).toFixed(1)+'px,'+((Math.random()-.5)*a-x*10).toFixed(1)+'px) rotate('+(s*a*.22).toFixed(2)+'deg) scale('+(1+x*.07).toFixed(3)+')'})}
  pos.animate(k,{duration:GOLPE-140,fill:'forwards'});
  sheet.animate([{boxShadow:'0 5cqw 12cqw #000b,0 0 0 0 #ffd46a00'},{boxShadow:'0 5cqw 12cqw #000b,0 0 16cqw 3cqw #ffd46aee'}],{duration:GOLPE-140,easing:'ease-in',fill:'forwards'});
  lit(.75,1.05,GOLPE-140);rays.animate([{opacity:0},{opacity:.5}],{duration:GOLPE-140,easing:'ease-in',fill:'forwards'});
  const pull=setInterval(()=>{const w=card.clientWidth,a=Math.random()*Math.PI*2,q=w*(1+Math.random()*.6),z=w*(.03+Math.random()*.05),e=mk('bx-star');e.style.width=e.style.height=z+'px';e.style.margin=-z/2+'px';e.animate([{opacity:0,transform:'translate('+Math.cos(a)*q+'px,'+Math.sin(a)*q+'px)'},{opacity:1,offset:.5},{opacity:0,transform:'translate(0,0) scale(.3)'}],{duration:520,easing:'ease-in'}).onfinish=()=>e.remove()},55);
  setTimeout(()=>{if(!closed)talk('No es un descuento…')},1000);
  await until(GOLPE-140);clearInterval(pull);if(closed)return;
  // Silencio.
  talk('');pos.animate([{transform:'scale(1.07)'},{transform:'scale(.8)'}],{duration:130,easing:'ease-in',fill:'forwards'});rays.animate([{opacity:.5},{opacity:0}],{duration:110,fill:'forwards'});halo.animate([{opacity:0}],{duration:90,fill:'forwards'});
  await until(GOLPE);if(closed)return;
  // Golpe: un solo destello, sacudida, ondas y monedas.
  for(const a of [...pos.getAnimations(),...sheet.getAnimations()])a.cancel();
  face.src=im.src;red.style.opacity=1;buzz([120,40,60,40,220]);
  flash.animate([{opacity:.96},{opacity:.9,offset:.12},{opacity:0}],{duration:620,easing:'ease-out'});
  body.animate([0,-15,13,-11,9,-6,4,-2,0].map((x,i)=>({transform:'translate('+x+'px,'+(i%2?-1:1)*Math.abs(x)*.7+'px)'})),{duration:520,easing:'linear'});
  card.animate([{scale:'1.42'},{scale:'.97',offset:.72},{scale:'1'}],{duration:1050,easing:'cubic-bezier(.2,.7,.2,1)'});
  rays.animate([{opacity:1},{opacity:.85}],{duration:900,fill:'forwards'});lit(.8,1.5,300);
  for(const [n,ms] of [[0,900],[130,1150]]){const e=mk('bx-ring',true);e.animate([{opacity:.95,transform:'scale(.4)'},{opacity:0,transform:'scale(3.4)',borderWidth:'.2cqw'}],{duration:ms,delay:n,easing:'cubic-bezier(.1,.6,.3,1)'}).onfinish=()=>e.remove()}
  coins(mk('bx-coins',false,d));spin(im,1050,true);stars(26,.9);
  await wait(760);if(closed)return;win();
  await wait(700);if(closed)return;shine(900);stars(18,.7);
  const again=setInterval(()=>{if(closed)return clearInterval(again);if(!document.hidden){shine(1300);stars(7,.4)}},3200);
 }
 /* Monedas de Insert Coin: salen de la carta, giran y caen. */
 function coins(cv){
  const g=cv.getContext('2d'),q=Math.min(2,devicePixelRatio||1),W=innerWidth,H=innerHeight;cv.width=W*q;cv.height=H*q;g.scale(q,q);
  const sp=document.createElement('canvas');sp.width=sp.height=64;const c=sp.getContext('2d');c.fillStyle='#8a5200';c.beginPath();c.arc(32,32,32,0,7);c.fill();c.fillStyle='#ffd400';c.beginPath();c.arc(32,32,28,0,7);c.fill();c.fillStyle='#fff3a6';c.beginPath();c.arc(32,32,28,3.5,5);c.arc(32,32,23,5,3.5,true);c.fill();c.fillStyle='#5b3600';c.fillRect(22,16,20,32);c.fillStyle='#ffd400';c.fillRect(27,21,10,22);
  const box=card.getBoundingClientRect(),cx=box.left+box.width/2,cy=box.top+box.height/2,L=[],n=W<700?54:84,rnd=(a,b)=>a+Math.random()*(b-a);
  for(let i=0;i<n;i++){const a=rnd(-Math.PI*.98,-Math.PI*.02),v=rnd(420,1250)*Math.min(1.15,H/800);L.push({x:cx+rnd(-40,40),y:cy+rnd(-60,60),vx:Math.cos(a)*v*.8,vy:Math.sin(a)*v,r:rnd(9,21),p:rnd(0,6),w:rnd(6,15),t:0})}
  for(let i=0;i<n*.45;i++)L.push({x:rnd(0,W),y:-30,vx:rnd(-30,30),vy:rnd(60,220),r:rnd(7,15),p:rnd(0,6),w:rnd(5,12),t:rnd(.7,2.8)});
  let last=performance.now();
  const step=now=>{if(closed)return;const dt=Math.min(.033,(now-last)/1000);last=now;g.clearRect(0,0,W,H);let on=0;
   for(const m of L){if(m.y>H+40)continue;on++;if(m.t>0){m.t-=dt;continue}m.vy+=1500*dt*(m.r/21+.35);m.vx*=1-.5*dt;m.x+=m.vx*dt;m.y+=m.vy*dt;m.p+=m.w*dt;const k=Math.max(.1,Math.abs(Math.cos(m.p)));g.drawImage(sp,m.x-m.r*k,m.y-m.r,m.r*2*k,m.r*2)}
   if(on)requestAnimationFrame(step);else cv.remove()};
  requestAnimationFrame(step);
 }
 const lean=e=>{if(still)return;const r=card.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width),y=clamp((e.clientY-r.top)/r.height);if(won)tilt.style.transform='rotateY('+((x-.5)*20).toFixed(1)+'deg) rotateX('+((.5-y)*16).toFixed(1)+'deg)'};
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
async function check(){const gen=++checkGeneration,uid=cloudSync?.navidadIdentity?.();if(!tiendaOpen||!uid||!cloudSync?.myBonus){tiendaBonus=null;return []}const [b,f]=await Promise.all([cloudSync.myBonus(),cloudSync.myFree?.()??null]);if(gen!==checkGeneration||uid!==cloudSync?.navidadIdentity?.())return [];const ok=x=>x&&!x.reserved&&Number(x.expiresAt)>Date.now()?x:null,bonus=ok(b),gift=ok(f);tiendaBonus=gift||bonus;if(cur==='home')renderHome();if(bonus&&seen()!==bonus.id)price().then(v=>bonus.price=v);return [bonus&&seen()!==bonus.id?bonus:null,gift&&seen('-free')!==gift.id?gift:null].filter(Boolean)}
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
