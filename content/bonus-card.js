/* Carta BONUS: sale como carta extra después de la quinta. La rompes tú; si hay más descuento, se vuelve a cuartear. */
(()=>{
const SEEN='icmx-bonus-seen',seen=()=>{try{return localStorage.getItem(SEEN)}catch{return null}},mark=id=>{try{localStorage.setItem(SEEN,id)}catch{}};
const base='content/bonus/',calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,quiet=()=>typeof soundMuted!=='undefined'&&soundMuted;
const css=document.createElement('style');css.textContent=`
#bx{border:0;padding:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#050409;color:#fff;overflow:hidden;font-family:AV,Avenir,system-ui,sans-serif;text-align:center;user-select:none;-webkit-user-select:none;touch-action:manipulation}
#bx::backdrop{background:#050409}
#bx[open]{animation:bxIn .5s ease-out}
.bx-glow,.bx-rays,.bx-flash,.bx-fx{position:absolute;inset:0;pointer-events:none}
.bx-glow{background:radial-gradient(circle at 50% 44%,#e0b04d 0,#8a5a1666 24%,#0000 56%);opacity:.22;transition:opacity .35s,transform .5s;transform:scale(.8)}
#bx[data-s="1"] .bx-glow{opacity:.5;transform:scale(.95)}#bx.won .bx-glow{opacity:.6;transform:scale(1.25)}#bx.won[data-p="40"] .bx-glow{opacity:.9;transform:scale(1.5)}
.bx-rays{inset:auto;left:50%;top:44%;width:190vmax;height:190vmax;margin:-95vmax;opacity:0;transition:opacity .7s;background:repeating-conic-gradient(#f3d58a00 0 6deg,#f3d58a2e 9deg,#f3d58a00 13deg 20deg);-webkit-mask:radial-gradient(#000,#0000 48%);mask:radial-gradient(#000,#0000 48%)}
#bx.won .bx-rays{opacity:1;animation:bxSpin 50s linear infinite}#bx.won[data-p="20"] .bx-rays{opacity:.55}
.bx-flash{background:radial-gradient(circle at 50% 44%,#fff8e0 0,#f7dc92cc 26%,#c7923a44 52%,#0000 78%);opacity:0}
.bx-body{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(14px,env(safe-area-inset-top)) 20px max(14px,env(safe-area-inset-bottom));box-sizing:border-box}
.bx-say{min-height:64px;display:flex;align-items:flex-end;justify-content:center;margin:0 0 20px;font-size:26px;line-height:1.15;font-weight:700;text-wrap:balance;transition:opacity .25s;outline:0}
.bx-say.off{opacity:0}
.bx-card{position:relative;width:min(300px,74vw,calc((100dvh - 290px)*.7164));aspect-ratio:960/1340;flex:none;padding:0;border:0;background:none;perspective:900px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.bx-card:focus-visible{outline:3px solid #ffd400;outline-offset:8px;border-radius:16px}
.bx-tilt{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .18s ease-out}
.bx-face{position:absolute;inset:0;width:100%;height:100%;display:block;-webkit-user-drag:none}
.bx-card.idle .bx-tilt{animation:bxHeart 1.7s ease-in-out infinite}
.bx-crack{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.bx-crack path{fill:none;stroke:#fff2c4;stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;filter:drop-shadow(0 0 2px #ffcb4d) drop-shadow(0 0 7px #ff9d1f);transition:stroke-dashoffset .16s ease-out}
.bx-crack path.on{stroke-dashoffset:0}.bx-crack.wide path{stroke-width:2}
.bx-shard{position:absolute;inset:0;background-size:100% 100%;will-change:transform,opacity}
.bx-shine{position:absolute;inset:0;border-radius:5%;pointer-events:none;opacity:0;mix-blend-mode:screen;background:linear-gradient(105deg,#0000 38%,#fff6d4b0 49%,#0000 60%) 0 0/260% 100%}
#bx.won .bx-shine{opacity:1;animation:bxShine 3.6s .5s ease-in-out infinite}
.bx-end{min-height:150px;width:min(340px,100%);margin-top:18px;visibility:hidden}
#bx.won .bx-end{visibility:visible}#bx.won .bx-end>*{animation:bxUp .45s .55s both}
.bx-end p{margin:0 0 14px;font-size:15px;line-height:1.4;color:#e9e2d2}
.bx-end button{display:block;width:100%;min-height:50px;border:0;border-radius:12px;font:700 16px AV,Avenir,system-ui,sans-serif;cursor:pointer}
#bxGo{background:#ffd400;color:#171224}#bxKeep{background:none;color:#fff;margin-top:4px}
@keyframes bxIn{from{opacity:0}}@keyframes bxUp{from{opacity:0;transform:translateY(14px)}}@keyframes bxSpin{to{transform:rotate(1turn)}}
@keyframes bxHeart{0%,46%,100%{transform:none}12%{transform:scale(1.035)}22%{transform:none}32%{transform:scale(1.022)}}
@keyframes bxShine{0%{background-position:130% 0}45%,100%{background-position:-60% 0}}
@media(max-height:620px){.bx-say{min-height:0;margin-bottom:12px;font-size:21px}.bx-card{width:min(74vw,calc((100dvh - 232px)*.7164))}.bx-end{margin-top:12px;min-height:128px}.bx-end p{margin-bottom:8px}}
@media(prefers-reduced-motion:reduce){#bx *{animation:none!important}.bx-rays{display:none}}`;
document.head.append(css);

/* Sonido de piedra: golpe grave + chasquido. Sube con cada golpe. */
let ctx;
function crackSound(n,big){
 if(quiet())return;
 try{
  ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();ctx.resume();const t=ctx.currentTime,len=big?.7:.22,buf=ctx.createBuffer(1,ctx.sampleRate*len,ctx.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<d.length;i++){const k=i/d.length;d[i]=(Math.random()*2-1)*Math.pow(1-k,big?3:6)*(Math.random()<.25+.75*(1-k)?1:.15)}
  const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=buf;f.type='highpass';f.frequency.value=700+n*260;g.gain.value=big?.32:.24;s.connect(f).connect(g).connect(ctx.destination);s.start(t);
  const o=ctx.createOscillator(),h=ctx.createGain();o.frequency.setValueAtTime(big?120:95+n*14,t);o.frequency.exponentialRampToValueAtTime(34,t+(big?.5:.2));h.gain.setValueAtTime(big?.55:.4,t);h.gain.exponentialRampToValueAtTime(.001,t+(big?.6:.24));o.connect(h).connect(ctx.destination);o.start(t);o.stop(t+.65);
 }catch{}
}
const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};

/* Las grietas y los pedazos comparten la misma geometría: se rompe justo por donde se cuarteó. */
function fracture(cx,cy){
 const W=100,H=139.6,corner=[[0,0],[W,0],[W,H],[0,H]].map(p=>Math.atan2(p[1]-cy,p[0]-cx)),ang=[...corner];
 for(let i=0;i<10;i++){const a=-Math.PI+(i+.2+Math.random()*.6)*Math.PI*2/10;if(ang.every(x=>Math.abs(x-a)>.16))ang.push(a)}
 ang.sort((a,b)=>a-b);
 const edge=a=>{const c=Math.cos(a),s=Math.sin(a),t=Math.min(c>0?(W-cx)/c:c<0?-cx/c:1e9,s>0?(H-cy)/s:s<0?-cy/s:1e9);return [cx+c*t,cy+s*t,t]};
 const pts=ang.map(a=>{const e=edge(a),r1=e[2]*(.2+Math.random()*.14),r2=e[2]*(.55+Math.random()*.16),j=()=>(Math.random()-.5)*.13;return {a,e,m:[cx+Math.cos(a+j())*r1,cy+Math.sin(a+j())*r1],n:[cx+Math.cos(a+j())*r2,cy+Math.sin(a+j())*r2]}});
 const shards=[],lines=[],P=p=>p[0].toFixed(1)+' '+p[1].toFixed(1);
 pts.forEach((p,i)=>{const q=pts[(i+1)%pts.length];
  shards.push([[cx,cy],p.m,q.m],[p.m,p.n,q.n,q.m],[p.n,p.e,q.e,q.n]);
  lines.push({d:'M'+cx+' '+cy+'L'+P(p.m)+'L'+P(p.n)+'L'+P(p.e),k:i%3===0?0:1},{d:'M'+P(p.m)+'L'+P(q.m),k:1},{d:'M'+P(p.n)+'L'+P(q.n),k:1})});
 return {shards,lines,cx,cy,W,H};
}

/* Polvo de oro en cuadritos, del mismo mundo 8-bit del álbum. */
function dust(cv){
 const c=cv.getContext('2d'),ps=[];let run=0,last=0;
 const size=()=>{const r=Math.min(2,devicePixelRatio||1);cv.width=innerWidth*r;cv.height=innerHeight*r;c.setTransform(r,0,0,r,0,0)};size();
 const tick=t=>{const dt=Math.min(.04,(t-last)/1000||.016);last=t;c.clearRect(0,0,innerWidth,innerHeight);
  for(let i=ps.length-1;i>=0;i--){const p=ps[i];p.l-=dt;if(p.l<=0||p.y>innerHeight+20){ps.splice(i,1);continue}
   p.vx*=1-1.5*dt;p.vy=p.vy*(1-1.1*dt)+p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.s*dt;
   c.globalAlpha=Math.min(1,p.l*1.6);c.fillStyle=p.c;const w=p.z*Math.abs(Math.cos(p.r));c.fillRect(p.x-w/2,p.y-p.z/2,Math.max(1,w),p.z)}
  c.globalAlpha=1;if(ps.length&&cv.isConnected)run=requestAnimationFrame(tick);else run=0};
 const col=['#ffd400','#f7e6ab','#e0b04d','#fff6d4','#a67c35'];
 return {burst(x,y,n,v){if(calm())return;for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,q=v*(.25+Math.random());ps.push({x,y,vx:Math.cos(a)*q,vy:Math.sin(a)*q-v*.35,g:v>300?620:240,z:3+Math.random()*6,r:Math.random()*6,s:4+Math.random()*9,l:.7+Math.random()*(v>300?1.9:.6),c:col[i%5]})}
  if(!run){last=performance.now();run=requestAnimationFrame(tick)}},size};
}

let busy=false;
function reveal(b,done){
 if(busy)return;busy=true;
 const pct=Number(b.pct),steps=[20,30,40].filter(x=>x<=pct),until=new Date(b.expiresAt).toLocaleDateString('es-MX',{day:'numeric',month:'long'});
 for(const x of steps){const im=new Image();im.src=base+x+'.webp'}
 const d=document.createElement('dialog');d.id='bx';d.dataset.s='0';d.dataset.p=pct;d.setAttribute('aria-labelledby','bxSay');
 d.innerHTML='<i class="bx-glow"></i><i class="bx-rays"></i><div class="bx-body"><h2 class="bx-say off" id="bxSay" tabindex="-1" aria-live="polite">Hay una carta más</h2><button type="button" class="bx-card" aria-label="Romper la carta"><span class="bx-tilt"><img class="bx-face" src="'+base+'back.webp" alt=""></span></button><div class="bx-end"><p>Vale para una playera hasta el '+until+'.<br>Se descuenta sola al pagar.</p><button type="button" id="bxGo">Elegir mi playera</button><button type="button" id="bxKeep">Guardarla y seguir</button></div></div><canvas class="bx-fx"></canvas><i class="bx-flash"></i>';
 document.body.append(d);d.showModal();
 const $q=s=>d.querySelector(s),say=$q('.bx-say'),card=$q('.bx-card'),tilt=$q('.bx-tilt'),flash=$q('.bx-flash'),fx=dust($q('.bx-fx')),body=$q('.bx-body');
 const talk=t=>{say.classList.add('off');setTimeout(()=>{say.textContent=t;say.classList.remove('off')},t?180:0)};
 let src=base+'back.webp',at=-1,hits=0,fr=null,lock=true,closed=false;
 try{stopRevealSfx();musicStop()}catch{}
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 /* 1. Silencio, y cae una carta que no esperabas. */
 if(!calm())tilt.animate([{transform:'translateY(-90vh) rotate(-14deg)'},{transform:'translateY(0) rotate(0)',offset:.72,easing:'ease-out'},{transform:'translateY(-9px) rotate(.8deg)',offset:.86},{transform:'none'}],{duration:620,delay:380,fill:'backwards',easing:'cubic-bezier(.5,0,.9,.6)'});
 setTimeout(()=>{if(closed)return;crackSound(0);buzz(25);shake(5,180);say.classList.remove('off')},calm()?0:830);
 setTimeout(()=>{lock=false;card.classList.add('idle');card.focus({preventScroll:true})},calm()?0:1150);
 const tip=setTimeout(()=>{if(!hits&&!closed)talk('Tócala')},3600);
 function shake(px,ms){if(calm())return;const k=[];for(let i=0;i<8;i++)k.push({transform:'translate('+((Math.random()-.5)*2*px*(1-i/8)).toFixed(1)+'px,'+((Math.random()-.5)*2*px*(1-i/8)).toFixed(1)+'px)'});k.push({transform:'none'});body.animate(k,{duration:ms})}
 function cracks(level){
  let s=tilt.querySelector('.bx-crack');
  if(!s){tilt.insertAdjacentHTML('beforeend','<svg class="bx-crack" viewBox="0 0 100 139.6" preserveAspectRatio="none">'+fr.lines.map(l=>'<path pathLength="1" data-k="'+l.k+'" d="'+l.d+'"/>').join('')+'</svg>');s=tilt.querySelector('.bx-crack');s.getBoundingClientRect()}
  s.querySelectorAll('path').forEach(p=>{if(Number(p.dataset.k)<=level)p.classList.add('on')});if(level)s.classList.add('wide');
 }
 const mid=()=>{const r=card.getBoundingClientRect();return [r.left+r.width*fr.cx/100,r.top+r.height*fr.cy/139.6,r]};
 function shatter(next,last){
  const [x,y,r]=mid(),power=last?1+(pct-20)/25:.6;
  tilt.querySelector('.bx-crack')?.remove();const old=tilt.querySelector('.bx-face');
  const n=new Image();n.className='bx-face';n.src=base+next+'.webp';n.alt='Carta BONUS: '+next+'% de descuento en una playera';old.replaceWith(n);
  crackSound(at+3,true);buzz(last?[40,30,90]:50);
  if(!calm()){
   flash.animate([{opacity:last?.85:.4},{opacity:0}],{duration:last?520:280,easing:'ease-out'});shake(last?9*power:6,last?460:260);
   for(const p of fr.shards){const e=document.createElement('span');e.className='bx-shard';e.style.backgroundImage='url("'+src+'")';e.style.clipPath='polygon('+p.map(q=>q[0].toFixed(1)+'% '+(q[1]/1.396).toFixed(1)+'%').join(',')+')';
    const mx=p.reduce((a,q)=>a+q[0],0)/p.length,my=p.reduce((a,q)=>a+q[1],0)/p.length;e.style.transformOrigin=mx+'% '+my/1.396+'%';card.append(e);
    const a=Math.atan2(my-fr.cy,mx-fr.cx)+(Math.random()-.5)*.5,v=r.width*(.55+Math.random()*.8)*(.8+power*.35),dx=Math.cos(a)*v,dy=Math.sin(a)*v,rot=()=>((Math.random()-.5)*760).toFixed(0)+'deg';
    e.animate([{transform:'none',opacity:1},{transform:'translate3d('+dx*.75+'px,'+dy*.7+'px,'+(Math.random()*160).toFixed(0)+'px) rotate3d(1,'+Math.random().toFixed(2)+',.4,'+rot()+')',opacity:1,offset:.45},{transform:'translate3d('+dx*1.15+'px,'+(dy*.9+innerHeight*.7)+'px,0) rotate3d(1,.6,.5,'+rot()+')',opacity:0}],{duration:850+Math.random()*500,easing:'cubic-bezier(.12,.7,.5,1)',fill:'forwards'}).onfinish=()=>e.remove()}
   n.animate([{transform:'scale('+(last?.72:.9)+')',filter:'brightness(3.2)'},{transform:'scale('+(last?1.09:1.03)+')',filter:'brightness(1.3)',offset:.45},{transform:'none',filter:'none'}],{duration:last?680:360,easing:'cubic-bezier(.2,.8,.3,1)'});
  }
  fx.burst(x,y,last?Math.round(70*power*power):34,last?430*power:260);src=base+next+'.webp';
 }
 async function hit(e){
  if(lock||closed)return;lock=true;card.classList.remove('idle');
  const r=card.getBoundingClientRect(),in01=(v,a,b)=>Math.min(b,Math.max(a,v));
  if(!fr){const real=e.detail!==0;fr=fracture(real?in01((e.clientX-r.left)/r.width*100,28,72):50,real?in01((e.clientY-r.top)/r.height*139.6,40,98):62)}
  hits++;clearTimeout(tip);
  if(at<0&&hits===1){ /* primer golpe: se cuartea y se escapa la luz */
   d.dataset.s='1';cracks(0);crackSound(1);buzz(30);shake(4,200);const [x,y]=mid();fx.burst(x,y,16,190);talk('');
   if(!calm())tilt.animate([{transform:'scale(.95)'},{transform:'none'}],{duration:220,easing:'ease-out'});
   await wait(260);lock=false;card.classList.add('idle');return;
  }
  cracks(1);crackSound(at+2);shake(5,160);await wait(calm()?0:190);
  at++;const last=at===steps.length-1;shatter(steps[at],last);
  if(last){win();return}
  /* Hay más: la carta que ya tenías se cuartea sola. */
  fr=null;await wait(820);if(closed)return;
  fr=fracture(42+Math.random()*16,48+Math.random()*24);cracks(0);crackSound(at+2);buzz([20,40,20]);shake(6,260);const [x,y]=mid();fx.burst(x,y,22,220);talk(at?'¡Otra vez!':'Espera…');
  card.setAttribute('aria-label','Romper la carta otra vez');await wait(300);lock=false;card.classList.add('idle');
 }
 function win(){
  mark(b.id);d.classList.add('won');talk({20:'¡20% de descuento!',30:'¡Te salió el 30%!',40:'¡40%! El más alto'}[pct]);
  tilt.insertAdjacentHTML('beforeend','<i class="bx-shine"></i>');card.setAttribute('aria-label','Tu carta BONUS de '+pct+'%');
  try{playSpecialSfx(pct===20?'r':pct===30?'f':'level')}catch{}
  if(pct===40&&!calm())[420,900,1400].forEach((t,i)=>setTimeout(()=>{if(!closed)fx.burst(innerWidth*[.2,.8,.5][i],innerHeight*[.3,.35,.2][i],70,380)},t));
  try{ga('carta_descuento',{porcentaje:pct})}catch{}
  setTimeout(()=>{if(!closed)$q('#bxGo').focus({preventScroll:true})},1100);
 }
 card.addEventListener('click',e=>{if(!d.classList.contains('won'))hit(e)});
 const lean=e=>{if(!d.classList.contains('won')||calm())return;const r=card.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;tilt.style.transform='rotateY('+(x*22).toFixed(1)+'deg) rotateX('+(-y*18).toFixed(1)+'deg)'};
 card.addEventListener('pointermove',lean);card.addEventListener('pointerleave',()=>tilt.style.transform='');
 function end(store){if(closed)return;closed=true;clearTimeout(tip);removeEventListener('resize',fx.size);try{stopRevealSfx();musicForScreen()}catch{}d.close();d.remove();busy=false;done?.(store)}
 addEventListener('resize',fx.size);
 $q('#bxGo').onclick=()=>end(true);$q('#bxKeep').onclick=()=>end(false);
 d.addEventListener('cancel',e=>{e.preventDefault();if(d.classList.contains('won'))end(false)});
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
