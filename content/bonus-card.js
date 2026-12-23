/* Carta BONUS: sale como carta extra después de la quinta. La volteas tú; si hay más descuento, vuelve a girar. */
(()=>{
const SEEN='icmx-bonus-seen',seen=()=>{try{return localStorage.getItem(SEEN)}catch{return null}},mark=id=>{try{localStorage.setItem(SEEN,id)}catch{}};
const base='content/bonus/',calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,quiet=()=>typeof soundMuted!=='undefined'&&soundMuted;
const css=document.createElement('style');css.textContent=`
@property --mx{syntax:'<percentage>';inherits:true;initial-value:50%}
@property --my{syntax:'<percentage>';inherits:true;initial-value:30%}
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
.bx-sheet{position:absolute;inset:0;border-radius:5.2cqw;overflow:hidden;isolation:isolate;box-shadow:0 5cqw 12cqw #000b;animation:bxOrbit 9s ease-in-out infinite;backface-visibility:visible}
.bx-sheet.hand{animation:none}
.bx-sheet img{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Textura de las cartas Especial (Full) del álbum, con sus mismas medidas, en dorado. */
.bx-t1,.bx-t2,.bx-t3{position:absolute;inset:0;pointer-events:none}
.bx-t1,.bx-t2{mix-blend-mode:screen;-webkit-mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#000c 30%,#0008 65%,#0005 100%);mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#000c 30%,#0008 65%,#0005 100%)}
.bx-t3{position:absolute;inset:0;pointer-events:none}
.bx-t1,.bx-t2{mix-blend-mode:screen;-webkit-mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#000c 30%,#0008 65%,#0005 100%);mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#000c 30%,#0008 65%,#0005 100%)}
.bx-t1{animation:bxA 1.8s ease-in-out infinite;background-size:13.3333cqw 16.25cqw;background-image:radial-gradient(.5cqw .5cqw at 12% 18%,#ffd75e,#0000),radial-gradient(.3333cqw .3333cqw at 33% 41%,#ffe9a6,#0000),radial-gradient(.625cqw .625cqw at 71% 23%,#fff0b0,#0000),radial-gradient(.375cqw .375cqw at 86% 52%,#ffc933,#0000),radial-gradient(.5cqw .5cqw at 55% 63%,#ffd75e,#0000),radial-gradient(.3333cqw .3333cqw at 22% 80%,#ffe9a6,#0000),radial-gradient(.4167cqw .4167cqw at 92% 88%,#ffc933,#0000)}
.bx-t2{animation:bxB 2.3s ease-in-out infinite;background-size:11.25cqw 12.9167cqw;background-image:radial-gradient(.375cqw .375cqw at 6% 64%,#ffd75e,#0000),radial-gradient(.5417cqw .5417cqw at 44% 12%,#fff0b0,#0000),radial-gradient(.3333cqw .3333cqw at 63% 35%,#ffc933,#0000),radial-gradient(.4583cqw .4583cqw at 80% 76%,#ffd75e,#0000),radial-gradient(.3333cqw .3333cqw at 27% 48%,#ffe9a6,#0000),radial-gradient(.4375cqw .4375cqw at 97% 14%,#ffc933,#0000)}
.bx-t3{mix-blend-mode:screen;background:radial-gradient(circle at var(--mx) var(--my),#d9962e8c 0,#a8661c4d 30%,#0000 66%)}
.bx-t0{position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:.75;-webkit-mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#000a 34%,#0003 80%),linear-gradient(#000 0 58%,#0004 64%);-webkit-mask-composite:source-in;mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#000a 34%,#0003 80%),linear-gradient(#000 0 58%,#0004 64%);mask-composite:intersect;animation:bxB 3.1s ease-in-out infinite;background-size:7.1cqw 8.3cqw;background-image:radial-gradient(.36cqw .36cqw at 18% 22%,#ffd75e 0 38%,#0000),radial-gradient(.28cqw .28cqw at 64% 41%,#ffc933 0 38%,#0000),radial-gradient(.34cqw .34cqw at 38% 78%,#ffe9a6 0 38%,#0000),radial-gradient(.26cqw .26cqw at 88% 86%,#ffd75e 0 38%,#0000)}
.bx-sweep{position:absolute;top:-20%;bottom:-20%;left:0;width:46%;pointer-events:none;mix-blend-mode:screen;opacity:0;background:linear-gradient(90deg,#0000,#ffcf5a55 30%,#fff3c8 50%,#ffcf5a55 70%,#0000);transform:translateX(-140%) rotate(16deg)}
.bx-star{position:absolute;left:50%;top:50%;pointer-events:none;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M10 0C10.8 6.5 13.5 9.2 20 10C13.5 10.8 10.8 13.5 10 20C9.2 13.5 6.5 10.8 0 10C6.5 9.2 9.2 6.5 10 0Z' fill='%23ffe08a'/%3E%3C/svg%3E") center/contain no-repeat;opacity:0}
.bx-end{min-height:150px;width:min(340px,100%);margin-top:20px;visibility:hidden;position:relative;z-index:2}
#bx.won .bx-end{visibility:visible}#bx.won .bx-end>*{animation:bxUp .5s both}
.bx-end p{margin:0 0 14px;font-size:15px;line-height:1.4;color:#f1e9d6}
.bx-end button{display:block;width:100%;min-height:50px;border:0;border-radius:12px;font:700 16px AV,Avenir,system-ui,sans-serif;cursor:pointer}
#bxGo{background:#ffd400;color:#171224}#bxKeep{background:none;color:#fff;margin-top:4px}
@keyframes bxUp{from{opacity:0;transform:translateY(14px)}}
@keyframes bxA{0%,100%{opacity:1}50%{opacity:.25}}@keyframes bxB{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes bxOrbit{0%,100%{--mx:18%;--my:22%}25%{--mx:82%;--my:30%}50%{--mx:70%;--my:72%}75%{--mx:24%;--my:60%}}
@media(max-height:620px){.bx-say{min-height:0;margin-bottom:12px;font-size:21px}.bx-card{width:min(74vw,calc((100dvh - 232px)*.7164))}.bx-end{margin-top:12px;min-height:128px}.bx-end p{margin-bottom:8px}}
@media(prefers-reduced-motion:reduce){#bx *{animation:none!important}}`;
document.head.append(css);

/* ===== Sonido: cinco piezas en el mismo tono, cada nivel sube ===== */
let ctx;const bufs={},live=new Set();
function wake(){try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();ctx.resume();for(const n of ['drop','charge','hit20','hit30','hit40'])bufs[n]=bufs[n]||fetch(base+n+'.mp3').then(r=>r.arrayBuffer()).then(a=>new Promise((ok,no)=>ctx.decodeAudioData(a,ok,no))).catch(()=>null)}catch{}}
function play(n,vol=.8){
 let stop=false,node=null;const h={stop(ms=140){stop=true;if(node){try{const t=ctx.currentTime;node.g.gain.cancelScheduledValues(t);node.g.gain.setValueAtTime(vol,t);node.g.gain.linearRampToValueAtTime(0,t+ms/1000);node.s.stop(t+ms/1000+.02)}catch{}}live.delete(h)}};
 if(quiet()||!ctx||!bufs[n])return h;const at=performance.now();live.add(h);
 bufs[n].then(b=>{if(!b||stop)return;const late=(performance.now()-at)/1000;if(late>b.duration)return;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=vol;s.connect(g).connect(ctx.destination);s.onended=()=>live.delete(h);s.start(0,late>.05?late:0);node={s,g}});return h;
}
const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};

const image=src=>new Promise(ok=>{const im=new Image();im.onload=()=>(im.decode?im.decode().catch(()=>{}):Promise.resolve()).then(()=>ok(im));im.onerror=()=>ok(null);im.src=src});
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
let busy=false;
async function reveal(b,done){
 if(busy)return;busy=true;wake();
 const pct=Number(b.pct),steps=[20,30,40].filter(x=>x<=pct),until=new Date(b.expiresAt).toLocaleDateString('es-MX',{day:'numeric',month:'long'});
 const d=document.createElement('dialog');d.id='bx';d.setAttribute('aria-labelledby','bxSay');
 d.innerHTML='<div class="bx-body"><h2 class="bx-say off" id="bxSay" tabindex="-1" aria-live="polite">Hay una carta más</h2><button type="button" class="bx-card" aria-label="Voltear la carta"><i class="bx-halo"></i><span class="bx-pos" style="opacity:0"><span class="bx-tilt"><span class="bx-sheet"><img alt=""><i class="bx-t3"></i><i class="bx-t0"></i><i class="bx-t1"></i><i class="bx-t2"></i><i class="bx-sweep"></i></span></span></span></button><div class="bx-end"><p>Vale para una playera hasta el '+until+'.<br>Se descuenta sola al pagar.</p><button type="button" id="bxGo">Elegir mi playera</button><button type="button" id="bxKeep">Guardarla y seguir</button></div></div>';
 document.body.append(d);d.showModal();
 const $q=s=>d.querySelector(s),say=$q('.bx-say'),card=$q('.bx-card'),halo=$q('.bx-halo'),pos=$q('.bx-pos'),tilt=$q('.bx-tilt'),sheet=$q('.bx-sheet'),face=sheet.querySelector('img'),sweep=$q('.bx-sweep'),go=$q('#bxGo'),still=calm();
 let closed=false,won=false,ready=false,sayT=0,tipT=0;
 try{stopRevealSfx();musicStop()}catch{}
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const talk=t=>{clearTimeout(sayT);say.classList.add('off');if(t)sayT=setTimeout(()=>{say.textContent=t;say.classList.remove('off')},200)};
 function end(store){if(closed)return;closed=true;clearTimeout(sayT);clearTimeout(tipT);for(const h of [...live])h.stop(260);try{musicForScreen()}catch{}d.close();d.remove();busy=false;done?.(store)}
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
 const ims=await Promise.all([image(base+'back.webp'),...steps.map(x=>image(base+x+'.webp'))]);if(closed)return;
 if(ims.some(i=>!i)){face.alt=pct+'% de descuento en una playera';pos.style.opacity=1;say.classList.remove('off');win();return}
 face.src=ims[0].src;
 function win(){won=true;mark(b.id);d.classList.add('won');talk({20:'¡20% de descuento!',30:'¡Te salió el 30%!',40:'¡40%! El más alto'}[pct]);card.setAttribute('aria-label','Tu carta BONUS: '+pct+'% de descuento en una playera');try{ga('carta_descuento',{porcentaje:pct})}catch{}setTimeout(()=>{if(!closed)go.focus({preventScroll:true})},700)}
 /* 1. Cae una carta que no esperabas. */
 await wait(still?0:350);pos.style.opacity=1;
 if(!still)await pos.animate([{transform:'translateY(-95vh) rotate(-9deg)'},{transform:'translateY(0) rotate(0)',offset:.8,easing:'ease-out'},{transform:'translateY(-7px)',offset:.9},{transform:'none'}],{duration:640,easing:'cubic-bezier(.45,0,.75,.75)'}).finished.catch(()=>{});
 if(closed)return;play('drop',.6);buzz(20);lit(.3,.95,500);say.classList.remove('off');shine(1300);
 ready=true;card.focus({preventScroll:true});tipT=setTimeout(()=>talk('Tócala'),2600);
 card.addEventListener('click',async()=>{
  if(!ready||won)return;ready=false;clearTimeout(tipT);talk('');
  if(still){face.src=ims.at(-1).src;play('hit20',.5);win();return}
  for(let i=0;i<steps.length;i++){
   const pre=[420,850,1150][i],last=i===steps.length-1;
   if(i){await wait(620);if(closed)return;talk(i===1?'Espera…':'¡Todavía sube!')}
   play('hit'+steps[i],i?.55:.5);
   if(i){ /* la luz la recorre cada vez más rápido y vuelve a girar */
    buzz([12,70,12,50,12]);lit(.75,1.15,pre);shine(pre*.55);setTimeout(()=>{if(!closed)shine(pre*.4)},pre*.5);
    pos.animate([{transform:'none'},{transform:'scale(.94)'}],{duration:pre-260,easing:'ease-in',fill:'none'});await wait(pre-260);if(closed)return;
    spin(ims[i+1],i===2?1150:900,i===2);await wait(260);
   }else{spin(ims[1],900,false);await wait(pre)}
   if(closed)return;buzz(i?[45,30,90]:35);lit(last?.62+.16*i:.4,last?1.15+.15*i:1,350);stars(10+8*i,.25+.12*i);
   await wait(i===2?760:560);if(closed)return;shine(900);
   if(last){win();if(i===2)setTimeout(()=>{if(!closed)stars(22,.6)},500)}
  }
 });
 const lean=e=>{if(still)return;const r=card.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width),y=clamp((e.clientY-r.top)/r.height);sheet.classList.add('hand');sheet.style.setProperty('--mx',x*100+'%');sheet.style.setProperty('--my',y*100+'%');if(won)tilt.style.transform='rotateY('+((x-.5)*20).toFixed(1)+'deg) rotateX('+((.5-y)*16).toFixed(1)+'deg)'};
 const rest=()=>{sheet.classList.remove('hand');sheet.style.removeProperty('--mx');sheet.style.removeProperty('--my');tilt.style.transform=''};
 card.addEventListener('pointermove',lean);card.addEventListener('pointerleave',rest);card.addEventListener('pointercancel',rest);
}
globalThis.icmxBonusReveal=reveal;

/* ===== Conexión con el álbum ===== */
if(typeof finishDiscovery!=='function')return;
let pending=null;
async function check(){if(!tiendaOpen||!cloudSync?.myBonus)return null;const b=await cloudSync.myBonus();tiendaBonus=b;if(cur==='home')renderHome();return b&&seen()!==b.id?b:null}
const stack0=buildStack;buildStack=function(){pending=null;const h=hand;if(!ngPack)check().then(b=>{if(hand===h)pending=b}).catch(()=>{});return stack0.apply(this,arguments)};
const finish0=finishDiscovery;finishDiscovery=function(){
 const b=pending;pending=null;if(!b||cur!=='pack')return finish0.apply(this,arguments);
 reveal(b,store=>{if(cur==='pack')finish0();if(store)go('tienda')});
};
document.addEventListener('icmx:tienda-abierta',()=>{let n=0;const t=setInterval(()=>{if(cloudSync?.myBonus||++n>20){clearInterval(t);check()}},1000)});
})();
