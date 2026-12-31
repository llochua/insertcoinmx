/* Carta BONUS: sale como carta extra después de la quinta. La volteas tú; si hay más descuento, vuelve a girar. */
(()=>{
const SEEN='icmx-bonus-seen',seen=(k='')=>{try{return localStorage.getItem(SEEN+k)}catch{return null}},mark=(id,k='')=>{try{localStorage.setItem(SEEN+k,id)}catch{}};
const base='content/bonus/',calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,quiet=()=>typeof soundMuted!=='undefined'&&soundMuted;
const css=document.createElement('style');css.textContent=`
@property --mx{syntax:'<percentage>';inherits:true;initial-value:50%}
@property --my{syntax:'<percentage>';inherits:true;initial-value:50%}
@keyframes bxLight{0%{--mx:15%;--my:20%}50%{--mx:80%;--my:45%}100%{--mx:35%;--my:85%}}
#bx{border:0;padding:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#07061a;color:#fff;overflow:hidden;font-family:AV,Avenir,system-ui,sans-serif;text-align:center;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#bx::backdrop{background:#07061a}
.bx-body{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(14px,env(safe-area-inset-top)) 20px max(14px,env(safe-area-inset-bottom));box-sizing:border-box}
.bx-say{min-height:64px;display:flex;align-items:flex-end;justify-content:center;margin:0 0 22px;font-size:26px;line-height:1.15;font-weight:700;text-wrap:balance;transition:opacity .22s;outline:0;position:relative;z-index:2}
.bx-say.off{opacity:0}
.bx-card{position:relative;width:min(300px,74vw,calc((100dvh - 290px)*.7164));aspect-ratio:960/1340;flex:none;padding:0;border:0;background:none;cursor:pointer;perspective:1100px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;container-type:inline-size}
.bx-card:focus-visible{outline:2px solid #ffd400;outline-offset:14px;border-radius:5%}
.bx-pos,.bx-tilt{position:absolute;inset:0;transform-style:preserve-3d}
.bx-tilt{transition:transform .2s ease-out;transform-style:flat}
.bx-sheet{position:absolute;inset:0;border-radius:5.2cqw;overflow:hidden;isolation:isolate;box-shadow:0 5cqw 12cqw #000b;backface-visibility:visible}
.bx-sheet img{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Puntitos de las cartas Especial (.fx.r-full .foil), encima del arte y sin tocarlo. Misma proporción que en el álbum. */
.bx-foil{position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:.5;background:radial-gradient(circle,#ffe9ad 0 .22cqw,transparent .385cqw) 0 0/3.571cqw 4.67cqw;-webkit-mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#0009 30%,#0000 70%);mask:radial-gradient(circle at var(--mx) var(--my),#000 0,#0009 30%,#0000 70%);animation:bxLight 5s ease-in-out infinite alternate}
.bx-sweep{position:absolute;top:-20%;bottom:-20%;left:0;width:46%;pointer-events:none;mix-blend-mode:screen;opacity:0;background:linear-gradient(90deg,#0000,#ffcf5a55 30%,#fff3c8 50%,#ffcf5a55 70%,#0000);transform:translateX(-140%) rotate(16deg)}
.bx-star{position:absolute;left:50%;top:50%;pointer-events:none;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M10 0C10.8 6.5 13.5 9.2 20 10C13.5 10.8 10.8 13.5 10 20C9.2 13.5 6.5 10.8 0 10C6.5 9.2 9.2 6.5 10 0Z' fill='%23ffe08a'/%3E%3C/svg%3E") center/contain no-repeat;opacity:0}
.bx-end{min-height:150px;width:min(340px,100%);margin-top:20px;visibility:hidden;position:relative;z-index:2}
#bx.won .bx-end{visibility:visible}#bx.won .bx-end>*{animation:bxUp .5s both}
.bx-end p{margin:0 0 18px;font-size:14px;line-height:1.4;color:#b9b1a0;text-wrap:balance}.bx-end .bx-when{margin:0 0 5px;font-size:20px;line-height:1.2;font-weight:700;color:#fff}
#bx.won .bx-say{font-size:clamp(30px,8.8vw,38px);line-height:1.04;letter-spacing:-.02em}
.bx-end button{display:block;width:100%;min-height:50px;border:0;border-radius:12px;font:700 16px AV,Avenir,system-ui,sans-serif;cursor:pointer}
#bxGo{background:#ffd400;color:#171224}#bxKeep{background:none;color:#fff;margin-top:4px}
/* Halo: luz con la forma de la carta, en tres capas que se apagan solas. Filo claro, oro corto y el violeta del sitio al fondo; así nunca pasa por café. */
.bx-aura{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .5s ease-out;--f:1}
.bx-aura i{position:absolute;inset:0;border-radius:5.2cqw}
.bx-aura i:nth-child(1){inset:-4cqw;background:#5a3dff;filter:blur(24cqw);opacity:calc(.8*var(--f))}
.bx-aura i:nth-child(2){inset:-.6cqw;background:#ffb320;filter:blur(7cqw);opacity:calc(.85*var(--f))}
.bx-aura i:nth-child(3){inset:-.4cqw;background:#ffe9a8;filter:blur(1.7cqw);opacity:calc(.95*var(--f))}
#bx.won .bx-aura i{animation:bxAura 2.8s ease-in-out infinite alternate}
.bx-light{position:fixed;border-radius:50%;pointer-events:none;opacity:0;mix-blend-mode:screen;background:radial-gradient(circle closest-side,#fff 0,#fffaf0 20%,#ffeec2 40%,#ffd98499 62%,#ffcf6a33 80%,#ffcf6a00 100%)}
@keyframes bxAura{to{transform:scale(1.018)}}
.bx-ring{position:absolute;inset:0;border-radius:5.2cqw;border:.9cqw solid #ffe3a0;box-shadow:0 0 5cqw #ffb320aa;pointer-events:none}
/* Pie con el orden de las cartas del álbum (.dx-info y .dx-arrow): tipo, nombre, dato en amarillo, línea y flecha. Todo al filo izquierdo de la carta. */
#bx{--w:min(350px,86vw,calc((100dvh - 232px)*.7164))}
#bx .bx-card{width:var(--w)}
#bx .bx-say,#bx.won .bx-say,#bx.free.won .bx-say{position:absolute;left:20px;right:20px;top:max(18px,calc((100dvh - var(--w)*1.396 - 200px)/2 - 48px));margin:0;min-height:32px;font-size:24px;line-height:1.1;font-weight:700;letter-spacing:0;text-align:center}
#bx.won .bx-say{display:none}
#bx .bx-end{width:max(272px,var(--w));min-height:0;margin-top:18px;text-align:left}
#bx .bx-end p{margin:0;max-width:none}
#bx .bx-kind{font-size:14px;line-height:1.2;color:#d5d1e4}.bx-kind b{margin-right:9px;color:#fff;font-weight:700;letter-spacing:.02em}
#bx .bx-name{margin:5px 0 4px;font-size:clamp(31px,9.2vw,40px);line-height:1.02;font-weight:800;letter-spacing:-.03em;color:#fff;outline:0;white-space:nowrap;transform-origin:0 60%}
#bx .bx-when{font-size:18px;line-height:1.2;font-weight:700;color:#ffd400}
#bx .bx-nav{display:flex;align-items:center;justify-content:space-between;margin-top:14px;padding-top:10px;border-top:1px solid #ffffff24}
#bx .bx-nav button{display:flex;align-items:center;gap:12px;width:auto;min-height:48px;margin:0;padding:0;background:none;color:#fff;font-size:17px;font-weight:700}
#bx #bxKeep{color:#c4bfd8;font-weight:600;font-size:16px}
#bxGo i{display:grid;place-items:center;width:48px;height:48px;border-radius:50%;background:#ffd400;color:#120f1a}#bxGo svg{width:25px;height:25px}
/* La vuelta: se apaga todo, tiembla, silencio y revienta. */
.bx-dim,.bx-gold,.bx-flash,.bx-fx{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.bx-dim{background:#000;opacity:0}.bx-gold{opacity:0;background:radial-gradient(circle at 50% 44%,#fffdf5 0,#ffe9ad 30%,#ffd050 66%,#ffc02e 100%)}
.bx-flash{opacity:0;z-index:4;background:radial-gradient(circle at 50% 44%,#fff 0,#fff2c9 34%,#ffc64d 72%,#e59a22 100%)}
#bx.won .bx-say{font-size:clamp(32px,9.6vw,46px);line-height:1;font-weight:900;letter-spacing:-.03em}
#bx.free.won .bx-say{font-size:clamp(38px,11.4vw,54px);line-height:.96;font-weight:900;letter-spacing:-.035em}
@keyframes bxUp{from{opacity:0;transform:translateY(14px)}}
@media(max-height:620px){.bx-say{min-height:0;margin-bottom:12px;font-size:21px}.bx-card{width:min(74vw,calc((100dvh - 260px)*.7164))}.bx-end{margin-top:12px;min-height:128px}.bx-end p{margin-bottom:8px}#bx.free.won .bx-say{font-size:32px}#bx.won .bx-say{font-size:25px}}
@media(max-height:620px){#bx{--w:min(82vw,calc((100dvh - 190px)*.7164))}#bx .bx-end{margin-top:12px}#bx .bx-name{margin:2px 0;font-size:28px}#bx .bx-when{font-size:16px}#bx .bx-nav{margin-top:8px;padding-top:6px}}
@media(prefers-reduced-motion:reduce){#bx *{animation:none!important}}`;
document.head.append(css);

/* ===== Sonido ===== */
let ctx;const bufs={},live=new Set();
// Archivo y volumen. Nivel medido parejo con Holo, Dorada y Arte Especial (pico momentáneo cerca de -21 LUFS).
const SFX={s20:['sube20.mp3',.36],s30:['sube30.mp3',.24],s40:['sube40.mp3',.27],s100:['sube100.mp3',.3],20:['gana20.mp3',.38],30:['gana30.mp3',.3],40:['gana40.mp3',.42],100:['gana100.mp3',.5],paso:['gana20.mp3',.2]};
// Pulsos de cada subida, en ms: los mismos que lleva el audio.
const BEATS={20:[0,380],30:[0,500,860,1100],40:[0,600,1050,1380,1620,1790,1900],100:[0,720,1300,1760,2120,2400,2620,2790,2920,3020,3100]};
function wake(){try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();ctx.resume();for(const n in SFX){const f=SFX[n][0];bufs[n]=bufs[f]=bufs[f]||fetch(base+f).then(r=>r.arrayBuffer()).then(a=>ctx.decodeAudioData(a)).catch(()=>null)}}catch{}}
// ends: milisegundos en que debe terminar (la tensión acaba justo en el silencio).
function play(n,ends){
 const src=SFX[n];if(!src||quiet()||!ctx||!bufs[n])return;let stop=false,node=null;const at=performance.now(),vol=src[1],h={stop(ms=140){stop=true;if(node)try{const t=ctx.currentTime;node.g.gain.cancelScheduledValues(t);node.g.gain.setValueAtTime(vol,t);node.g.gain.linearRampToValueAtTime(0,t+ms/1000);node.s.stop(t+ms/1000+.02)}catch{}live.delete(h)}};live.add(h);
 bufs[n].then(b=>{if(!b||stop)return;const late=(performance.now()-at)/1000,gap=ends?ends/1000-late-b.duration:-late;if(-gap>=b.duration)return;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=vol;s.connect(g).connect(ctx.destination);s.onended=()=>live.delete(h);s.start(ctx.currentTime+Math.max(0,gap),gap<-.04?-gap:0);node={s,g}});
}
const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};

const image=src=>new Promise(ok=>{const im=new Image();im.onload=()=>(im.decode?im.decode().catch(()=>{}):Promise.resolve()).then(()=>ok(im));im.onerror=()=>ok(null);im.src=src});
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
let busy=false;
async function reveal(b,done,more=false){
 if(busy)return;busy=true;wake();
 const pct=Number(b.pct),isFree=pct===100,steps=isFree?[100]:[20,30,40].filter(x=>x<=pct),until=new Date(b.expiresAt).toLocaleDateString('es-MX',{day:'numeric',month:'long'});
 const d=document.createElement('dialog');d.id='bx';d.classList.toggle('free',isFree);d.setAttribute('aria-labelledby','bxSay');
 d.innerHTML='<i class="bx-gold"></i><i class="bx-dim"></i><canvas class="bx-fx"></canvas><i class="bx-flash"></i><div class="bx-body"><h2 class="bx-say off" id="bxSay" tabindex="-1" aria-live="polite">Hay una carta más</h2><button type="button" class="bx-card" aria-label="Voltear la carta"><span class="bx-pos" style="opacity:0"><span class="bx-tilt"><span class="bx-aura"><i></i><i></i><i></i></span><span class="bx-sheet"><img alt=""><i class="bx-foil"></i><i class="bx-sweep"></i></span></span></span></button><div class="bx-end"><p class="bx-kind"><b>BONUS</b>'+(isFree?'La que tú escojas':'Para tu próximo pedido')+'</p><h2 class="bx-name" id="bxWin" tabindex="-1">'+(isFree?'Playera gratis':pct+'% de descuento')+'</h2><p class="bx-when">Vence el '+until+'</p><div class="bx-nav"><button type="button" id="bxKeep">'+(more?'Seguir':'Guardar')+'</button><button type="button" id="bxGo"><span>'+(isFree?'Escoger playera':'Ver playeras')+'</span><i><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg></i></button></div></div></div>';
 document.body.append(d);d.showModal();
 const $q=s=>d.querySelector(s),say=$q('.bx-say'),card=$q('.bx-card'),pos=$q('.bx-pos'),tilt=$q('.bx-tilt'),sheet=$q('.bx-sheet'),aura=$q('.bx-aura'),glow=(o,f=1,ms=500)=>{aura.style.transitionDuration=ms+'ms';aura.style.opacity=o;aura.style.setProperty('--f',f)},art=sheet.querySelector('img'),sweep=$q('.bx-sweep'),go=$q('#bxGo'),still=calm();let face=art;const show=im=>{if(face===im)return;im.className=art.className;im.alt='';im.decoding='sync';face.replaceWith(im);face=im};
 let closed=false,won=false,ready=false,sayT=0,tipT=0;
 try{stopRevealSfx();musicStop()}catch{}
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const talk=t=>{clearTimeout(sayT);say.classList.add('off');if(t)sayT=setTimeout(()=>{say.textContent=t;say.classList.remove('off')},200)};
 function end(store){if(closed)return;closed=true;clearTimeout(sayT);clearTimeout(tipT);for(const h of [...live])h.stop(260);try{musicForScreen()}catch{}d.close();d.remove();busy=false;done?.(store)}
 if(more)go.style.display='none'; // si falta la dorada, primero se ve completa
 go.onclick=()=>end(true);$q('#bxKeep').onclick=()=>end(false);
 d.addEventListener('cancel',e=>{e.preventDefault();if(won)end(false)});
 function stars(n,far){if(still)return;const w=card.clientWidth;for(let i=0;i<n;i++){const e=document.createElement('i');e.className='bx-star';const a=(i+Math.random()*.7)/n*Math.PI*2,z=w*(.035+Math.random()*.075),x=Math.cos(a)*w*(.52+Math.random()*far),y=Math.sin(a)*w*(.72+Math.random()*far);e.style.width=e.style.height=z+'px';e.style.margin=-z/2+'px';card.append(e);
  e.animate([{opacity:0,transform:'translate('+x*.72+'px,'+y*.72+'px) scale(.2) rotate(0)'},{opacity:1,transform:'translate('+x*.95+'px,'+y*.95+'px) scale(1) rotate(45deg)',offset:.3},{opacity:0,transform:'translate('+x*1.06+'px,'+y*1.06+'px) scale(.3) rotate(90deg)'}],{duration:900+Math.random()*900,delay:Math.random()*260,easing:'ease-out',fill:'both'}).onfinish=()=>e.remove()}}
 const shine=ms=>sweep.animate([{opacity:1,transform:'translateX(-140%) rotate(16deg)'},{opacity:1,transform:'translateX(290%) rotate(16deg)'}],{duration:ms,easing:'cubic-bezier(.4,0,.3,1)'});
 /* Un giro completo; el arte cambia cuando la carta queda de canto y no se ve. */
 function spin(im,ms,big){const n=big?2:1;
  const inv=t=>1-Math.pow(1-t/n,1/3.2),k=[];for(let i=0;i<=60;i++){const x=i/60,e=1-Math.pow(1-x,3.2);k.push({transform:'translateZ('+(Math.sin(Math.PI*e)*(big?170:110)).toFixed(1)+'px) rotateY('+(e*n*360).toFixed(1)+'deg)'})}
  setTimeout(()=>{if(!closed)show(im)},ms*inv(.5*n-.25));
  /* De espaldas el arte se vería en espejo: se compensa en la misma línea de tiempo que el giro. */
  const m=[{transform:'none',offset:0}];for(let v=0;v<n;v++){const a=inv(v+.25),z=inv(v+.75);m.push({transform:'none',offset:a},{transform:'scaleX(-1)',offset:a},{transform:'scaleX(-1)',offset:z},{transform:'none',offset:z})}m.push({transform:'none',offset:1});
  const A=pos.animate(k,{duration:ms}),B=sheet.animate(m,{duration:ms});B.startTime=A.startTime=document.timeline.currentTime;return wait(ms);
 }
 const ims=await Promise.all([image(base+'back.webp'),...steps.map(x=>image(base+(x===100?'gratis':x)+'.webp?v=2'))]);if(closed)return;
 if(ims.some(i=>!i)){face.alt=isFree?'Playera gratis':pct+'% de descuento';pos.style.opacity=1;say.classList.remove('off');win();return}
 show(ims[0]);await ims[0].decode?.().catch(()=>{});Promise.all(ims.map(i=>i.decode?.().catch(()=>{})));
 function win(){won=true;mark(b.id,isFree?'-free':'');d.classList.add('won');clearTimeout(sayT);d.setAttribute('aria-labelledby','bxWin');card.setAttribute('aria-label',isFree?'Tu carta Playera gratis':'Tu carta BONUS: '+pct+'% de descuento');try{ga('carta_descuento',{porcentaje:pct})}catch{}setTimeout(()=>{if(!closed)$q('#bxWin').focus({preventScroll:true})},700)}
 /* 1. Aparece una carta que no esperabas. */
 await wait(still?0:350);pos.style.opacity=1;
 if(!still)await pos.animate([{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'none'}],{duration:520,easing:'cubic-bezier(.2,.7,.2,1)'}).finished.catch(()=>{});
 if(closed)return;buzz(20);say.classList.remove('off');glow(.4);shine(1300);
 ready=true;card.focus({preventScroll:true});tipT=setTimeout(()=>talk('Tócala'),2600);
 card.addEventListener('click',async()=>{
  if(!ready||won)return;ready=false;clearTimeout(tipT);talk('');
  if(still){show(ims.at(-1));play(pct);win();return}
  if(isFree||pct===20)return blast(ims[1]);
  for(let i=0;i<steps.length;i++){
   const pre=[420,850,1150][i],last=i===steps.length-1;
   if(last)return blast(ims[i+1]);
   if(i){await wait(620);if(closed)return;talk(i===1?'Espera…':'¡Todavía sube!')}
   play('paso');
   if(i){ /* la luz la recorre cada vez más rápido y vuelve a girar */
    buzz([12,70,12,50,12]);shine(pre*.55);setTimeout(()=>{if(!closed)shine(pre*.4)},pre*.5);
    pos.animate([{transform:'none'},{transform:'scale(.94)'}],{duration:pre-260,easing:'ease-in',fill:'none'});await wait(pre-260);if(closed)return;
    spin(ims[i+1],i===2?1150:900,i===2);await wait(260);
   }else{spin(ims[1],900,false);await wait(pre)}
   if(closed)return;buzz(i?[45,30,90]:35);const k=isFree?3:i;stars(10+8*k,.25+.12*k);
   await wait(i===2?760:560);if(closed)return;shine(900);
   if(last){win();if(i===2||isFree)setTimeout(()=>{if(!closed)stars(isFree?34:22,.6)},500)}
  }
 });
 /* La vuelta: se apaga el cuarto, la carta carga y tiembla, silencio, y revienta. Misma secuencia para todas; F es la fuerza del premio. */
 async function blast(im){
  const F={20:.24,30:.48,40:.78,100:1}[pct];
  const body=$q('.bx-body'),dim=$q('.bx-dim'),gold=$q('.bx-gold'),R=(a,b)=>a+Math.random()*(b-a),P=[],cv=$q('.bx-fx'),g=cv.getContext('2d'),q=Math.min(2,devicePixelRatio||1);let W,H,last=0,suck=0,dust=0;
  const size=()=>{W=innerWidth;H=innerHeight;cv.width=W*q;cv.height=H*q;g.setTransform(q,0,0,q,0,0)};size();
  const mid=()=>{const b=card.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2,b.width,b.height]};
  const burst=(n,v)=>{const [x,y,w,h]=mid();for(let i=0;i<n;i++){const a=R(0,6.283),f=R(.2,1)*v*Math.max(1,W/760);P.push({s:i%3===0,x:x+Math.cos(a)*w*.4,y:y+Math.sin(a)*h*.4,vx:Math.cos(a)*f,vy:Math.sin(a)*f,z:i%3?R(1.2,3.2):R(5,15),t:0,l:R(.7,2.1),c:['#fff8df','#ffe08a','#ffc23d'][i%3]})}};
  
  const frame=now=>{if(closed)return;const dt=Math.min(.033,(now-last)/1000||.016);last=now;g.clearRect(0,0,W,H);const [x,y,w,h]=mid();
   for(let i=0;i<3;i++)if(Math.random()<suck){const a=R(0,6.283),r=w*R(.95,1.7);P.push({i:1,x:x+Math.cos(a)*r,y:y+Math.sin(a)*r,z:R(1,2.8),t:0,l:R(.3,.55),c:'#ffd470'})}
   if(Math.random()<dust)P.push({s:1,f:1,x:R(0,W),y:H+10,vx:R(-12,12),vy:R(-150,-60),z:R(3,9),t:0,l:R(3,6),c:'#ffe3a0'});
   for(let k=P.length;k--;){const p=P[k];p.t+=dt;if(p.t>p.l){P.splice(k,1);continue}const u=p.t/p.l;g.fillStyle=g.strokeStyle=p.c;g.lineCap='round';
    if(p.i){const e=u*u,o=Math.max(0,u-.16)**2;g.globalAlpha=Math.min(1,u*3);g.lineWidth=p.z;g.beginPath();g.moveTo(p.x+(x-p.x)*o,p.y+(y-p.y)*o);g.lineTo(p.x+(x-p.x)*e,p.y+(y-p.y)*e);g.stroke();continue}
    
    if(!p.f){const f=Math.exp(-2.1*dt);p.vx*=f;p.vy=p.vy*f+130*dt}p.x+=p.vx*dt;p.y+=p.vy*dt;
    if(p.s){const z=p.z*(1+.3*Math.sin(p.t*13+p.z));g.globalAlpha=Math.sin(Math.PI*Math.min(1,u*1.1+.12))**.7;g.beginPath();for(let i=0;i<8;i++){const t=i*Math.PI/4,m=i%2?z*.15:z;g.lineTo(p.x+Math.cos(t)*m,p.y+Math.sin(t)*m)}g.closePath();g.fill()}
    else{g.globalAlpha=(1-u)**1.3;g.lineWidth=p.z*(1-u*.6);g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x-p.vx*.055,p.y-p.vy*.055);g.stroke()}}
   g.globalAlpha=1;requestAnimationFrame(frame)};requestAnimationFrame(frame);addEventListener('resize',size);
  const ring=o=>{const e=document.createElement('i');e.className='bx-ring';card.prepend(e);e.animate([{opacity:o,transform:'scale(1)'},{opacity:0,transform:'scale('+(1.18+.3*o)+')'}],{duration:420,easing:'cubic-bezier(.1,.6,.3,1)'}).onfinish=()=>e.remove()};
  // Se apaga el cuarto y la carta empieza a cargar.
  const T={20:700,30:1300,40:2000,100:3200}[pct],beats=BEATS[pct];if(pct>20&&!isFree)await wait(420);if(closed)return;play('s'+pct);dim.animate([{opacity:0},{opacity:.55+.27*F}],{duration:Math.min(700,T*.5),fill:'forwards'});glow(.95,1,T);suck=.25;setTimeout(()=>suck=.6,T*.36);setTimeout(()=>suck=F,T*.68);
  talk({20:'',30:'Espera…',40:'¡Todavía sube!',100:'Espera…'}[pct]);
  // La carta late con cada golpe; el cuarto se acerca y el temblor crece entre uno y otro.
  const k=[],S=Math.round(T/20);for(let i=0;i<=S;i++){const t=i/S*T,x=t/T;let e=1;for(const b of beats)if(t>=b)e=Math.exp(-(t-b)/115);const z=1+x*.05+e*(.035+.085*x)*(.5+F*.6),a=x**2.2*9*F*(i%2?1:-1);k.push({transform:'translate('+a.toFixed(1)+'px,'+(R(-.5,.5)*x*x*9*F).toFixed(1)+'px) rotate('+(a*.18).toFixed(2)+'deg) scale('+z.toFixed(3)+')'})}
  pos.animate(k,{duration:T,fill:'forwards'});body.animate([{transform:'scale(1)'},{transform:'scale('+(1+.09*F)+')'}],{duration:T,easing:'cubic-bezier(.6,0,.9,.6)',fill:'forwards'});
  beats.forEach((b,n)=>setTimeout(()=>{if(closed)return;const u=(n+1)/beats.length;$q('.bx-flash').animate([{opacity:.05+.2*u*F},{opacity:0}],{duration:150});ring(.35+.65*u*F);buzz(12+Math.round(26*u))},b));
  await wait(T);if(closed)return;
  // Un instante sin nada.
  talk('');glow(0,1,70);suck=0;P.length=0;dim.animate([{opacity:1}],{duration:60,fill:'forwards'});const hush=isFree?300:60+300*F,from=getComputedStyle(pos).transform;pos.animate([{transform:from},{transform:'scale(.8)'}],{duration:hush,easing:'cubic-bezier(.3,0,.3,1)',fill:'forwards'});body.animate([{transform:'scale('+(1+.09*F)+')'},{transform:'scale(1)'}],{duration:hush,easing:'cubic-bezier(.3,0,.3,1)',fill:'forwards'});
  await wait(hush);if(closed)return;
  /* Gratis: la luz se enciende en la orilla de la carta, crece hasta llenar la pantalla y se abre ya con la dorada. Sin corte entre negro y oro. */
  let light=null;
  if(isFree){
   const [x,y]=mid(),D=3.1*Math.max(W,H),ms=720,ease='cubic-bezier(.4,0,.8,.6)';light=document.createElement('i');light.className='bx-light';light.style.cssText='width:'+D+'px;height:'+D+'px;left:'+(x-D/2)+'px;top:'+(y-D/2)+'px';d.append(light);
   glow(1,1.25,260);
   pos.animate([{transform:'scale(.8)'},{transform:'scale(.84)',offset:.4},{transform:'scale(1)'}],{duration:ms,easing:'ease-in',fill:'forwards'});
   light.animate([{opacity:0,transform:'scale(.1)'},{opacity:.4,transform:'scale(.2)',offset:.3},{opacity:.85,transform:'scale(.48)',offset:.65},{opacity:1,transform:'scale(1)'}],{duration:ms,easing:ease,fill:'forwards'});
   setTimeout(()=>{if(!closed)play(100)},ms-150);
   await wait(ms);if(closed)return;
  }
  // Revienta.
  pos.getAnimations().forEach(a=>a.cancel());body.getAnimations().forEach(a=>a.cancel());show(im);if(!isFree)play(pct);glow(1,1.25,60);setTimeout(()=>{if(!closed)glow({20:.62,30:.76,40:.92,100:1}[pct],1,1100)},520);buzz([200,40,80,30,60,30,260]);
  dim.animate([{opacity:1},{opacity:0}],{duration:90,fill:'forwards'});if(light){light.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.25)'}],{duration:1000,easing:'cubic-bezier(.35,0,.5,1)',fill:'forwards'}).onfinish=()=>light.remove()}else{gold.animate([{opacity:F},{opacity:0}],{duration:380+420*F,easing:'cubic-bezier(.2,.7,.3,1)',fill:'forwards'});$q('.bx-flash').animate([{opacity:F**.5},{opacity:F**.5*.95,offset:.1},{opacity:0}],{duration:450+450*F,easing:'cubic-bezier(.3,.5,.3,1)'})}
  burst(Math.round(150*F),700+800*F);if(F>.5)setTimeout(()=>{if(!closed)burst(Math.round(90*F),1050)},260);if(F>.7)setTimeout(()=>{if(!closed)burst(Math.round(110*F),1200)},900);
  body.animate([0,-1,.9,-.75,.6,-.42,.28,-.15,.06,0].map((v,i)=>({transform:'translate('+v*22*F+'px,'+(i%2?-1:1)*v*15*F+'px)'})),{duration:640});
  card.animate([{scale:isFree?'1':'.8',easing:'cubic-bezier(.1,.8,.3,1)'},{scale:String(1+.42*F),offset:.2,easing:'cubic-bezier(.45,0,.2,1)'},{scale:'1'}],{duration:1250});if(isFree)pos.animate([{transform:'translateZ(120px) rotateY(-68deg)',easing:'cubic-bezier(.2,.7,.2,1)'},{transform:'translateZ(0) rotateY(0)'}],{duration:1300});else spin(im,1100,true);
  await wait(isFree?1050:900);if(closed)return;win();const name=$q('.bx-name');name.animate([{opacity:0,transform:'scale(3)'},{opacity:0,transform:'scale(3)',offset:.36},{opacity:1,transform:'scale(.9)',offset:.74},{opacity:1,transform:'scale(1)'}],{duration:560,easing:'cubic-bezier(.4,0,.2,1)'});
  await wait(420);if(closed)return;body.animate([{transform:'none'},{transform:'translateY(9px)'},{transform:'translateY(-5px)'},{transform:'none'}],{duration:260});buzz(60);shine(900);dust=(W<700?.22:.45)*(F>.7?F*F:0);
  pos.animate([{transform:'none'},{transform:'translateY(-6px) rotate(.6deg)'},{transform:'none'},{transform:'translateY(4px) rotate(-.6deg)'},{transform:'none'}],{duration:4800,iterations:Infinity,easing:'linear'});const loop=setInterval(()=>{if(closed)return clearInterval(loop);if(!document.hidden)shine(1200)},3000);
 }
 const lean=e=>{if(still)return;const r=card.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width),y=clamp((e.clientY-r.top)/r.height);if(won)tilt.style.transform='rotateY('+((x-.5)*20).toFixed(1)+'deg) rotateX('+((.5-y)*16).toFixed(1)+'deg)'};
 const rest=()=>{tilt.style.transform=''};
 card.addEventListener('pointermove',lean);card.addEventListener('pointerleave',rest);card.addEventListener('pointercancel',rest);
}
globalThis.icmxBonusReveal=reveal;

/* ===== Conexión con el álbum ===== */
if(typeof finishDiscovery!=='function')return;
let pending=[];
let checkGeneration=0,bonusOwner=null,known=[null,null];
// El descuento se ve siempre: solo se quita si se usó, venció o cambió la cuenta. La última carta confirmada se recuerda en este navegador y vale mientras la sesión y el servidor responden.
const LAST='icmx-carta-vigente';
const owner=()=>{const uid=cloudSync?.navidadIdentity?.();if(uid)return uid;try{const id=JSON.parse(localStorage.getItem('icmx-auth-qa-nov2026'))?.user?.id;return id&&id===localStorage.getItem('icmx-cloud-active-account-v1')?id:null}catch{return null}};
const usable=x=>x&&!x.reserved&&Number(x.expiresAt)>Date.now()?x:null;
const remember=()=>{try{const v=JSON.stringify({uid:bonusOwner,known});if(localStorage.getItem(LAST)!==v)localStorage.setItem(LAST,v)}catch{}};
// Mi perfil: todas las que puede usar hoy, la gratis primero.
window.icmxMyPrizes=()=>tiendaOpen&&bonusOwner&&bonusOwner===owner()?[usable(known[1]),usable(known[0])].filter(Boolean):[];
const keepBonus=()=>{if(tiendaBonus&&(bonusOwner!==owner()||!usable(tiendaBonus)))tiendaBonus=null};
try{const last=JSON.parse(localStorage.getItem(LAST));if(tiendaOpen&&last?.uid&&last.uid===owner()&&Array.isArray(last.known)){bonusOwner=last.uid;known=last.known;tiendaBonus=usable(known[1])||usable(known[0])}}catch{}
// Devuelve las cartas que aún no se han mostrado, en orden: BONUS y después la dorada.
async function check(){const gen=++checkGeneration,uid=cloudSync?.navidadIdentity?.();if(!tiendaOpen||!uid||!cloudSync?.myBonus){if(tiendaOpen)keepBonus();else tiendaBonus=null;return []}const [b,f]=await Promise.all([cloudSync.myBonus(),cloudSync.myFree?cloudSync.myFree():null]);if(gen!==checkGeneration||uid!==cloudSync?.navidadIdentity?.())return [];known=[b,f].map((x,i)=>x===undefined?(bonusOwner===uid?known[i]:null):x); // sin respuesta, vale lo último confirmado
 const bonus=usable(known[0]),gift=usable(known[1]);tiendaBonus=gift||bonus;bonusOwner=uid;remember();if(cur==='home')renderHome();else if(cur==='profile')renderProfilePrizes();return [bonus&&seen()!==bonus.id?bonus:null,gift&&seen('-free')!==gift.id?gift:null].filter(Boolean)}
window.addEventListener('focus',()=>check().catch(()=>{}));
setInterval(()=>{if(!document.hidden&&cur==='home'&&tiendaOpen)check().catch(()=>{})},30000);
// La tienda avisa cuando cambia un pedido: así la carta usada ya no está en el menú al regresar.
if(typeof BroadcastChannel==='function')new BroadcastChannel('icmx-shop-live-remote-https://ncsloozpsjhflujpwqoi.supabase.co').onmessage=()=>check().catch(()=>{});
window.addEventListener('storage',()=>{keepBonus();check().catch(()=>{})});
const menuGo=go;go=function(id){if(id==='home')keepBonus();const result=menuGo.apply(this,arguments);if(id==='home')check().catch(()=>{});return result};

const stack0=buildStack;buildStack=function(){pending=[];const h=hand;if(!ngPack)check().then(b=>{if(hand===h&&cur==='pack')pending=b}).catch(()=>{});return stack0.apply(this,arguments)};
const finish0=finishDiscovery;finishDiscovery=function(){
 const cards=pending;pending=[];if(!cards.length||cur!=='pack')return finish0.apply(this,arguments);
 const next=()=>{const b=cards.shift();reveal(b,store=>{if(cards.length&&cur==='pack')return next();if(cur==='pack')finish0();if(store)go('tienda')},cards.length>0)};
 next();
};
document.addEventListener('icmx:tienda-abierta',()=>{let n=0;const t=setInterval(()=>{if(cloudSync?.myBonus||++n>20){clearInterval(t);check()}},1000)});
})();
