/* Sobre normal: se rasga, las cartas que faltan caen de reverso y cada una abre su pantalla de siempre.
   Solo presenta: no emite cartas, no guarda progreso y no cambia probabilidades.
   Usa de index.html: hand, idx, REV, cur, opening, serverPackBusy, soundMuted, showCard, buildStack, musicForScreen, uxConfirmPackExit.
   index.html la llama en: tearSet (rasga), animateOpenedPack (abre), buildStack (retiene), dxNav (viste, sigue) y resetPack (cierra). */
window.ICMX_MESA=(()=>{
'use strict';
const AR=670/480,V='berf',calma=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* luz de cada rareza: la Común es blanca y la Holo pasa por varios colores */
const LUZ={b:['#ffffff'],e:['#7fe9ff','#ff8ad8','#fff08a','#9dff9a'],r:['#ffc42e','#fff0a8'],f:['#ff5fc8','#ffb1e6']};
const FIJO={b:'#cfcbdc',e:'#7fe9ff',r:'#ffc42e',f:'#ff5fc8'};

/* ---------- capa ---------- */
const st=document.createElement('style');st.textContent=`
#mesa{position:fixed;inset:0;z-index:31;display:none;opacity:0;transition:opacity .26s;touch-action:none;user-select:none;-webkit-user-select:none}
#mesa.on{display:block}#mesa.ver{opacity:1}#mesa.libre{pointer-events:none}
#mesa canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#mesa .dx-top{transition:opacity .25s;opacity:0;visibility:hidden}#mesa.lista .dx-top{opacity:1;visibility:visible}
#mesaPista{position:absolute;left:16px;right:16px;bottom:calc(20px + env(safe-area-inset-bottom));text-align:center;font:700 19px/1.3 AV,system-ui,sans-serif;color:#fff;text-shadow:0 2px 12px #07060d;opacity:0;transition:opacity .3s;pointer-events:none}
#mesa.lista #mesaPista.si{opacity:1}
#mesaFin{position:absolute;left:20px;right:20px;bottom:calc(16px + env(safe-area-inset-bottom));min-height:50px;border-radius:12px;background:#ffd400;color:#120f1a;font:700 16px AV,system-ui,sans-serif;display:none}
#mesa.fin #mesaFin{display:block}#mesa.fin #mesaPista{bottom:calc(78px + env(safe-area-inset-bottom));font-size:17px}#mesaFin:focus-visible{outline:3px solid #fff;outline-offset:3px}
#mesaMano{position:absolute;left:0;top:0;font-size:38px;line-height:1;opacity:0;transition:opacity .25s;pointer-events:none;filter:drop-shadow(0 4px 6px #000a)}#mesaMano.si{opacity:1}#mesaMano i{display:block;font-style:normal;transform-origin:30% 0;animation:mesaToca 1.3s ease-in-out infinite}
@keyframes mesaToca{0%,45%,100%{transform:translateY(12px)}60%,72%{transform:translateY(0) scale(.88)}}
.disc.dx .dx-controls #dcNext.mesa-sig{width:auto!important;min-width:0;min-height:48px;padding:0 22px;border:0;border-radius:99px;background:#ffd400;color:#120f1a;font:700 16px AV,system-ui,sans-serif;white-space:nowrap}
.mesa-vers{display:inline-flex;align-items:center;gap:6px;margin-left:12px;padding-left:12px;border-left:1px solid #ffffff40;font:600 14px/1 AV,system-ui,sans-serif;color:#e6e2f0;vertical-align:middle;white-space:nowrap}
.mesa-vers i{width:11px;height:11px;border-radius:50%;box-shadow:inset 0 0 0 1.5px #a5a0b8}.mesa-vers i.si{box-shadow:none;background:var(--c)}.mesa-vers i.nv{animation:mesaPunto .5s 1.1s cubic-bezier(.3,1.7,.5,1) both}.mesa-vers b{font-weight:600;margin-left:3px}
@keyframes mesaPunto{from{transform:scale(0)}}
@media(prefers-reduced-motion:reduce){#mesaMano i,.mesa-vers i.nv{animation:none}}
#mesaVoltea{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#pack .pk.mesa-on .pkimg,#pack .pk.mesa-on .pkshine,#pack .pk.mesa-on .pk-top{visibility:hidden}`;document.head.append(st);
const caja=document.createElement('div');caja.id='mesa';caja.innerHTML='<canvas aria-hidden="true"></canvas><div class="mesa-top"></div><p id="mesaPista"></p><div id="mesaMano" aria-hidden="true"><i>👆</i></div><button type="button" id="mesaFin">Ver resumen</button><button type="button" id="mesaVoltea">Voltear una carta</button>';
$('pStage').append(caja);
const cv=caja.querySelector('canvas'),x=cv.getContext('2d'),arriba=caja.querySelector('.mesa-top'),txt=caja.querySelector('#mesaPista'),mano1=caja.querySelector('#mesaMano');
let W,H,Z,D,OX=0,OY=0,TOPE=62,CAL=2,lento=0,cta=0;
const mide=()=>{D=Math.min(devicePixelRatio||1,CAL);const m=caja.getBoundingClientRect();OX=m.left;OY=m.top;W=m.width||innerWidth;H=m.height||innerHeight;const b=arriba.firstElementChild?.getBoundingClientRect().bottom;TOPE=b?b-OY:TOPE;Z=Math.min(W/390,(H-64-TOPE)/610,1.5);cv.width=W*D;cv.height=H*D};
const CEN=()=>(TOPE+H-64)/2; // centro del espacio libre entre la barra y la instrucción
addEventListener('resize',()=>{if(caja.classList.contains('on'))mide()});
const cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),tr=(t,a,b)=>cl((t-a)/(b-a)),sal=t=>1-(1-t)**3,ent=t=>t*t*t,suave=t=>t*t*(3-2*t),mez=(a,b,t)=>a+(b-a)*t,reb=t=>1+2.6*(t-1)**3+1.6*(t-1)**2,az=(a,b)=>a+Math.random()*(b-a);
const lienzo=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c};
const BR={},brillo=c=>BR[c]||(BR[c]=lienzo(128,128,g=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,c);r.addColorStop(.35,c+'66');r.addColorStop(1,c+'00');g.fillStyle=r;g.fillRect(0,0,128,128)}));
const luz=(c,px,py,rx,a,ry=rx)=>{if(a<=.004)return;x.globalAlpha=cl(a);x.drawImage(brillo(c),px-rx,py-ry,rx*2,ry*2)};
const SOMBRA=lienzo(130,170,(g,w,h)=>{g.filter='blur(9px)';g.fillStyle='#000c';g.fillRect(17,17,w-34,h-34)});
const FONDO=lienzo(300,420,(g,w,h)=>{const r=g.createRadialGradient(w/2,h*.45,10,w/2,h*.45,h*.62);r.addColorStop(0,'#2b2740');r.addColorStop(.55,'#141220');r.addColorStop(1,'#07060d');g.fillStyle=r;g.fillRect(0,0,w,h)});
/* textura de las Arte Especial: una sola cuadrícula de 13 x 17 que se enciende donde pasa la luz */
const PUNTOS=lienzo(300,Math.round(300*AR),(g,w,h)=>{g.fillStyle='#fff';for(let a=6;a<w;a+=13)for(let b=8;b<h;b+=17){g.beginPath();g.arc(a,b,1.15,0,7);g.fill()}});
const TMP=lienzo(300,Math.round(300*AR),()=>{}),tg=TMP.getContext('2d');

/* ---------- golpes de la mesa. El sonido de Holo, Dorada y Especial es el del juego (playRevealSfx) ---------- */
let au,sm,ru;
const despierta=()=>{if(au){if(au.state!=='running')au.resume().catch(()=>{});return}try{au=new(window.AudioContext||webkitAudioContext)();sm=au.createDynamicsCompressor();const g=au.createGain();g.gain.value=.55;sm.connect(g).connect(au.destination)}catch(_){au=null}};
const curva=(n,v,d,t)=>{const g=au.createGain();g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);n.connect(g).connect(sm)};
const son=(f,d,v,tipo='sine',f2=f,re=0)=>{if(!au||soundMuted)return;const t=au.currentTime+re,o=au.createOscillator();o.type=tipo;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2,t+d);curva(o,v,d,t);o.start(t);o.stop(t+d)};
const ruido=(d,v,f,f2=f,q=1,tipo='bandpass')=>{if(!au||soundMuted)return;if(!ru){ru=au.createBuffer(1,au.sampleRate*2,au.sampleRate);const a=ru.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}
 const t=au.currentTime,s=au.createBufferSource(),b=au.createBiquadFilter();s.buffer=ru;s.loop=true;b.type=tipo;b.Q.value=q;b.frequency.setValueAtTime(f,t);b.frequency.exponentialRampToValueAtTime(f2,t+d);s.connect(b);curva(b,v,d,t);s.start(t,Math.random());s.stop(t+d)};
const vib=p=>{try{navigator.vibrate?.(p)}catch(_){}};
const latido=v=>{son(62,.26,v,'sine',36);son(54,.24,v*.75,'sine',32,.19);vib(20)};
const golpe=v=>{son(88,.32,v,'sine',34);ruido(.09,v*.4,1500,260)};

/* ---------- estado ---------- */
/* fases: '' cerrada · dedo (rasgando) · espera (falta la respuesta del servidor) · abre · sale · mesa · carta (se ve su pantalla) */
const IM={};let fase='',ft=0,ult=0,raf=0,visto=0;
let sug=null,mano=[],nuevas=[],tope='b',activa=null,apr=null,dedo=null,aguanta=0,mar={},P=[],sac=0,des=0,desC='#fff',osc=0,fondo=0,rateo=null;
let pose={x:195,y:372,s:1},PY=372,lanz={},listas=false;
const pon=(im,src)=>{const i=new Image();i.src=src;IM[im]=i;return i.decode()};
let cargada=null;const carga=()=>cargada||(cargada=Promise.all([pon('sobre','sobre.png'),pon('moneda','coin.png')]).then(()=>{prepara();haceReverso();listas=true}).catch(()=>{cargada=null}));
/* cara real de la carta, con el mismo motor del álbum */
function cara(c){if(c._cara)return c._cara.ok;const o=c._cara={im:null};
 const cv=lienzo(480,670,g=>{g.beginPath();g.roundRect(0,0,480,670,24);g.clip()});
 return o.ok=window.ICMX_CARD_RUNTIME.drawInto(cv.getContext('2d'),CB[c.k],updateCardValueUI(CB[c.k]),0,0,480,670).then(()=>{o.im=cv}).catch(()=>{const i=new Image();i.src=imgOf(c.c,'c');return i.decode().then(()=>{o.im=i}).catch(()=>{})})}

function reparte(){
 mano=[];const reps=[];nuevas=[];
 for(const c of hand){const m={c,k:c.k,d:c.d,v:c.v,nueva:!!c._new,n:ngCount(c),fase:Math.random()*6,t:0,vista:false};
  /* si la misma carta salió dos veces, la segunda espera tapada para no delatar a la primera */
  m.gemela=!m.nueva&&hand.some(o=>o!==c&&o.k===c.k&&o._new);m.est=m.nueva||m.gemela?'rev':'cara';(m.nueva?nuevas:reps).push(m)}
 nuevas.sort(()=>Math.random()-.5);
 tope=nuevas.reduce((a,c)=>V.indexOf(c.v)>V.indexOf(a)?c.v:a,'b');
 /* lugares: lo que falta va grande y arriba; lo repetido, chico y abajo */
 const N=nuevas.length,dado=[[95,170],[295,170],[195,360],[95,550],[295,550]];
 const LU={0:[],1:[[195,292,236]],2:[[101,287,172],[289,287,172]],3:[[112,176,142],[278,176,142],[195,402,142]],4:[[112,176,142],[278,176,142],[112,402,142],[278,402,142]],5:dado.map(p=>[...p,124])}[N];
 nuevas.forEach((c,i)=>[c.x,c.y,c.w]=LU[i]);
 if(!N)reps.forEach((c,i)=>{c.x=[95,295,195,95,295][i];c.y=[148,148,316,484,484][i];c.w=104});else{const w=N===1?84:N===2?100:80,g=10,y=N===1?576:N===2?542:602,a=195-(reps.length-1)*(w+g)/2;reps.forEach((c,i)=>{c.x=a+i*(w+g);c.y=y;c.w=w})}
 mano=[...reps,...nuevas];
 /* salen cada vez más rápido y la última se hace esperar */
 let s=.34;mano.forEach((c,i)=>{c.sale=s;s+=[.36,.29,.22,.52][i]||0;c.g=az(-.03,.03)});
}
/* ---------- el sobre: la tira de arriba se arranca por donde pasa el dedo ---------- */
const SW=292,K=471/SW,SH=670/K;let TIRA,CUERPO;
const DIENTE=Array.from({length:160},()=>az(-3.2,3.2)),corte=u=>{const i=Math.max(0,u*140);return 93-37*u+DIENTE[i|0]+(i%2<1?2.4:-2.4)}; // en pixeles de la imagen, u de 0 a 1
function prepara(){const im=IM.sobre,parte=arriba=>lienzo(471,670,g=>{g.beginPath();g.moveTo(-5,arriba?-5:675);for(let i=0;i<=140;i++)g.lineTo(i/140*471,corte(i/140));g.lineTo(476,arriba?-5:675);g.closePath();g.clip();g.drawImage(im,0,0)});TIRA=parte(true);CUERPO=parte(false)}
const linea=(a,b)=>{for(let i=0;i<=46;i++){const u=mez(a,b,i/46);x.lineTo(u*SW,corte(u)/K)}};
let ab=0,meta=0,dir=1,vL=0; // avance del rasgado, hacia dónde y cuánta luz de color
const colores=()=>LUZ[vL>.02?tope:'b'];
function boca(t){ // interior plateado y luz, por detrás de las cartas
 if(ab<=0)return;const a=dir>0?.02:1-Math.max(.02,ab*.98),b=dir>0?Math.max(.02,ab*.98):.98,h=15*cl(ab*3);
 x.beginPath();linea(a,b);for(let i=46;i>=0;i--){const u=mez(a,b,i/46);x.lineTo(u*SW,corte(u)/K-h*Math.sin(Math.PI*i/46)**.45)}x.closePath();
 const g=x.createLinearGradient(0,20,0,60);g.addColorStop(0,'#8d8a9c');g.addColorStop(.5,'#f4f3fa');g.addColorStop(1,'#5b586a');x.fillStyle=g;x.fill();
 x.save();x.globalCompositeOperation='lighter';const C=colores();for(let i=0;i<5;i++){const u=mez(a,b,(i+.5)/5);luz(C[i%C.length],u*SW,corte(u)/K-4,34+30*vL,(.3+.45*vL)*cl(ab*2)*(.8+.2*Math.sin(t*9+i*2)))}x.restore();x.globalAlpha=1}
function cuerpo(){x.drawImage(CUERPO,0,0,SW,SH);if(ab<=0)return;const a=dir>0?.01:1-ab*.985,b=dir>0?ab*.985:.99;x.strokeStyle='#e9e7f2';x.lineWidth=1.7;x.beginPath();linea(a,b);x.stroke()}
function tira(){const n=CAL<1.5?40:70,w=SW/n;for(let i=0;i<n;i++){const u=(i+.5)/n,p=dir>0?u:1-u,q=Math.max(0,ab-p),lev=92*q**1.55,enc=1-.45*q,co=q*q*46*dir;x.drawImage(TIRA,i*471/n,0,471/n+.8,115,i*w+co,-lev,w+.7,115/K*enc)
  if(q>.06){x.globalAlpha=cl(q*.55);x.fillStyle='#d9d6e6';x.fillRect(i*w+co,-lev+(corte(u)-13)/K*enc,w+.5,8*enc);x.globalAlpha=1}}}

/* ---------- cartas ---------- */
function haceReverso(){IM.rev=lienzo(300,Math.round(300*AR),(g,w,h)=>{g.fillStyle='#ffd400';g.beginPath();g.roundRect(0,0,w,h,16);g.fill();g.fillStyle='#16151a';g.beginPath();g.roundRect(9,9,w-18,h-18,10);g.fill();g.save();g.clip();g.strokeStyle='#ffd4001c';g.lineWidth=1;for(let i=14;i<h;i+=14){g.beginPath();g.moveTo(0,i);g.lineTo(w,i);g.moveTo(i,0);g.lineTo(i,h);g.stroke()}g.restore();g.strokeStyle='#ffd40088';g.lineWidth=2;g.beginPath();g.roundRect(20,20,w-40,h-40,6);g.stroke();
 g.drawImage(lienzo(183,182,(m,a,b)=>{m.drawImage(IM.moneda,0,0);m.globalCompositeOperation='source-in';m.fillStyle='#ffd400';m.fillRect(0,0,a,b)}),w/2-72,h/2-72,144,143)})}
function acabado(c,w,h,t,f=1){ // brillo de cada rareza sobre la carta
 if(c.v==='b')return;x.save();x.beginPath();x.roundRect(-w/2,-h/2,w,h,w*.05);x.clip();const p=((t*.22+c.fase)%1.9)-.45;
 if(c.v==='f'){tg.globalCompositeOperation='source-over';tg.clearRect(0,0,300,420);tg.drawImage(PUNTOS,0,0);tg.globalCompositeOperation='destination-in';const G=tg.createLinearGradient(300*p-110,0,300*p+110,130);G.addColorStop(0,'#fff0');G.addColorStop(.5,'#fff');G.addColorStop(1,'#fff0');tg.fillStyle=G;tg.fillRect(0,0,300,420);x.globalCompositeOperation='screen';x.globalAlpha=.85*f;x.drawImage(TMP,-w/2,-h/2,w,h)}
 else{x.globalCompositeOperation='screen';const q=-w/2+w*p,G=x.createLinearGradient(q-w*.45,-h/2,q+w*.45,-h/4);if(c.v==='e'){['#ff5ca000','#ffd75f','#87ffdf','#69baff','#d67cff','#ff78b900'].forEach((k,i)=>G.addColorStop(i/5,k));x.globalAlpha=.42*f}else{G.addColorStop(.2,'#fff5c400');G.addColorStop(.5,'#fff5c4');G.addColorStop(.8,'#fff5c400');x.globalAlpha=.6*f}x.fillStyle=G;x.fillRect(-w/2,-h/2,w,h)}
 x.restore()}
/* la misma insignia de la pantalla de la carta, fija sobre cada nueva ya volteada */
const SELLO={b:['#fff5c0','#ffdc4e','#dc9e14'],e:['#ffffff','#acf0fc','#8b9de9'],r:['#fff5c0','#ffe082','#dc9e14'],f:['#fff2fd','#ffb5e8','#eb64ae']},ROT={b:'BASE',e:'HOLO',r:'DORADA',f:'ESPECIAL'},sellos={};
const sello=(v,dis)=>sellos[v+dis]||(sellos[v+dis]=lienzo(200,200,g=>{g.translate(100,100);g.beginPath();for(let i=0;i<=240;i++){const a=i/240*Math.PI*2,q=88+4.5*Math.cos(a*20);g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}
 const G=g.createRadialGradient(-30,-58,4,-10,-20,135);SELLO[v].forEach((c,i)=>G.addColorStop([0,.45,1][i],c));g.shadowColor='#0009';g.shadowBlur=8;g.shadowOffsetY=6;g.fillStyle=G;g.fill();g.shadowColor='transparent';g.fillStyle='#231526';g.textAlign='center';
 const t=(s,y,n)=>{g.font=`700 ${n}px AV,sans-serif`;g.fillText(s,0,y)};t('✦',-38,28);if(dis)t('¡NUEVA!',14,35);else{t('¡NUEVA',-6,29);t('VARIANTE!',24,29)}t(ROT[v],52,19)}));
function insignia(c){const q=tr(c.pip,.3,.75);if(q<=0)return;const n=c.w*.5*(calma?1:reb(q));x.save();x.translate(c.x-c.w*.33,c.y-c.w*AR/2+c.w*.13);x.rotate(-.16-(calma?0:(1-sal(q))*.5));x.globalAlpha=1;x.drawImage(sello(c.v,c.c._dnew),-n/2,-n/2,n,n);x.restore()}
function pinta(c,px,py,w,giro,vuelta,t,sombra=1){ // vuelta: 0 = reverso, impar = de frente
 const h=w*AR,co=Math.cos(vuelta*Math.PI),frente=c.est==='cara'||co<0,an=Math.max(.025,Math.abs(co));
 x.save();x.translate(px,py);x.rotate(giro);if(sombra){x.globalAlpha=sombra*.9;x.drawImage(SOMBRA,-w*.62*an,-h*.55,w*1.24*an,h*1.2)}
 x.globalAlpha=1;x.scale(an,1);const im=frente&&c._cara?.im;x.drawImage(im||IM.rev,-w/2,-h/2,w,h);if(im)acabado(c,w,h,t);
 if(an<.97){x.globalAlpha=(1-an)*.45;x.fillStyle='#fff';x.beginPath();x.roundRect(-w/2,-h/2,w,h,w*.05);x.fill()}x.restore();x.globalAlpha=1}

/* cada rareza se voltea distinto: [momento del golpe, momento en que entra su pantalla] */
const VUELTA={b:[.4,.62],e:[.86,1.02],r:[1.32,1.5],f:[2.42,2.42]};
const chispa=(n,px,py,C,f0,f1,g=420)=>{if(calma)return;for(let i=0;i<n;i++){const a=az(0,7),f=az(f0,f1);P.push({x:px,y:py,vx:Math.cos(a)*f,vy:Math.sin(a)*f-60,v:az(.35,1.1),c:C[i%C.length],r:az(1.8,5),g})}};
const una=(c,k,f)=>{if(!c['_'+k]){c['_'+k]=1;f()}},vez=(k,f)=>{if(!mar[k]){mar[k]=1;f()}};
function elige(c){if((fase!=='mesa'&&fase!=='fin')||activa||c.gemela)return;
 if(!c.nueva||c.vista){openCard(c.k);return} // las que ya tienes solo se amplían
 try{localStorage.setItem('icmx-mesa-aprendida','1')}catch(_){}
 mano1.classList.remove('si');sug=null;txt.classList.remove('si');vib(8);despierta();activa=c;c.t=0;cara(c);if(c.v==='r')musicDuck(MUSIC_DUCK.r,900);if(c.v==='f')musicDuck(0,650);son(300,.05,.1,'square',210)}
/* La carta elegida pasa a ser la siguiente del recorrido: conteo, flechas, calificación y resumen siguen iguales. */
function entra(c){activa=null;c.vista=true;c.est='cara';c.pip=0;for(const g of mano)if(g.gemela&&g.k===c.k){g.gemela=false;g.est='cara'}
 hand.splice(hand.indexOf(c.c),1);hand.splice(idx,0,c.c);const ya={};
 for(const h of hand){if(h._new&&h._nuevoDis)h._dnew=!ya[h.d];if(h._new)ya[h.d]=1;if(h._cierraDis!==undefined)h._comp=h._cierraDis&&hand.filter(o=>o.d===h.d).pop()===h}
 if(rateo)packRatingIndex=hand.indexOf(rateo);
 REV.add(idx);fase='carta';caja.classList.remove('ver','lista');caja.classList.add('libre');showCard();visto=ft}
function giraCarta(c,dt,t){c.t+=dt;const u=c.t,[hit,fin]=VUELTA[c.v],cx=195;let px=c.x,py=c.y,w=c.w,g=c.g,vu=0,q;const C=LUZ[c.v];
 if(c.v==='b'){q=tr(u,0,hit);w*=1+.17*Math.sin(q*Math.PI);py-=26*Math.sin(q*Math.PI);vu=suave(q);
  if(u>=hit)una(c,'h',()=>{golpe(.35);sac=3;vib(14);chispa(8,c.x,c.y+w*AR/2,C,40,170)})}
 else if(c.v==='e'){q=tr(u,0,hit);const s=Math.sin(q*Math.PI);w*=1+.3*s;px=mez(c.x,cx,.25*s);py=c.y-44*s;vu=3*suave(q);x.save();x.globalCompositeOperation='lighter';C.forEach((k,i)=>luz(k,px+Math.cos(t*5+i*1.6)*w*.4,py+Math.sin(t*5+i*1.6)*w*.55,w*.85,.5*s));x.restore();
  [.12,.4,.68].forEach((m,i)=>{if(q>m)una(c,'n'+i,()=>{son([196,247,330][i],.12,.07,'square');ruido(.05,.09,1800+i*900)})});
  if(u>=hit)una(c,'h',()=>{golpe(.45);playRevealSfx('e',idx);sac=7;vib([22,20,30]);chispa(34,c.x,c.y,C,90,420)})}
 else if(c.v==='r'){const l=suave(tr(u,0,.3));q=tr(u,.22,hit);px=mez(c.x,cx,l);py=mez(c.y,340,l);w=mez(c.w,262,l)*(1+.16*Math.sin(tr(u,1.1,hit)*Math.PI));vu=7*(q<.5?2*q*q*.72:mez(.36,1,sal((q-.5)*2)));osc=Math.max(osc,.62*l);
  x.save();x.globalCompositeOperation='lighter';luz(C[0],px,py,mez(120,300,q),.75*l);x.restore();
  for(let i=0;i<7;i++)if(vu>i+.5)una(c,'v'+i,()=>{son(988,.05,.06,'square');ruido(.03,.1,5200);vib(5);chispa(4,px,py,C,120,320)});
  if(u>=hit)una(c,'h',()=>{golpe(.65);playRevealSfx('r',idx);sac=13;des=.45;desC='#ffe28a';vib([40,25,60]);chispa(70,px,py,C,120,620)})}
 else{const l=suave(tr(u,0,.7)),te=tr(u,.8,2.1);px=mez(c.x,cx,l);py=mez(c.y,340,l);osc=Math.max(osc,.93*l);w=mez(c.w,214,l);
  if(u>.05)una(c,'a',()=>ruido(.7,.16,400,120));if(u>.75)una(c,'l1',()=>latido(.4));if(u>1.3)una(c,'l2',()=>latido(.55));if(u>1.72)una(c,'l3',()=>latido(.7));if(u>1.95)una(c,'l4',()=>latido(.8));
  const k=u<2.16?te:0;if(!calma){px+=az(-1,1)*k*3.4;py+=az(-1,1)*k*3.4;g+=az(-1,1)*k*.012}x.save();x.globalCompositeOperation='lighter';luz(C[0],px,py,mez(150,330,te),k*(.75+.25*Math.sin(t*19)),mez(210,440,te));x.restore();
  if(u>=hit)una(c,'h',()=>{golpe(.8);playRevealSfx('f',idx);des=1;desC='#fff';sac=20;vib([70,30,110])})}
 pinta(c,px,py,w,g*(c.v==='b'?1:1-Math.min(1,u*2)),vu,t);
 if(c.v==='f'){const k=tr(u,.8,2.1);x.save();x.globalCompositeOperation='lighter';luz(C[0],px,py,mez(50,170,k),k*(.8+.2*Math.sin(t*23)),mez(50,230,k));luz('#ffffff',px,py,mez(20,90,k),k*k*.8);x.restore()}
 if(u>=fin)entra(c)}

/* ---------- escena ---------- */
function abreCapa(libre){caja.classList.add('on','ver');caja.classList.toggle('libre',!!libre);ult=performance.now();if(!raf)raf=requestAnimationFrame(cuadro)}
function cierra(){if(typeof cur!=='undefined'&&cur==='pack')carga();if(!fase)return;musicRelease();cancelAnimationFrame(raf);raf=0;fase='';ab=meta=vL=osc=sac=des=0;P=[];activa=apr=dedo=null;mano=nuevas=[];caja.classList.remove('on','ver','lista','libre','fin');mano1.classList.remove('si');sug=null;txt.classList.remove('si');$('pk').classList.remove('mesa-on')}
function pista(){const n=mano.filter(c=>c.nueva&&!c.vista).length;txt.textContent=mar.regreso?(n===1?'Te queda una, tócala':`Te quedan ${n}, toca otra`):n===1?'Toca la carta para voltearla':'Toca una carta para voltearla';txt.classList.add('si');
 barra()}
/* las cuatro versiones del diseño: cuáles ya tienes y cuál acaba de caer */
function versiones(D,c){const p=D.querySelector('.editorial-reveal-points');if(!p||p.querySelector('.mesa-vers'))return;const vs=dState(DB[c.d]).vs.filter(x=>x.st!=='soon'),n=vs.filter(x=>x.h).length;
 p.insertAdjacentHTML('beforeend',`<span class="mesa-vers" role="img" aria-label="Tienes ${n} de ${vs.length} versiones de este diseño">${vs.map(x=>`<i class="${x.h?'si':''}${x.v===c.v?' nv':''}" style="--c:${FIJO[x.v]}"></i>`).join('')}<b>${n} de ${vs.length}</b></span>`)}
/* el conteo es de las nuevas: son las únicas que se recorren */
function cuenta(D){if(!nuevas.length)return;const v=nuevas.filter(c=>c.vista).length,i=fase==='mesa'?v:idx,n=nuevas.length,s=D.querySelector('.dx-seg'),t=D.querySelector('.dx-n');
 if(s){s.setAttribute('aria-label',`Nueva ${i+1} de ${n}`);s.innerHTML=nuevas.map((_,k)=>`<i class="${k<i?'ok':k===i?'cur':''}"></i>`).join('')}if(t)t.textContent=`${i+1}/${n}`}
function finDe(){idx=hand.length;fase='carta';visto=ft;sug=null;mano1.classList.remove('si');caja.classList.remove('ver','lista','fin');caja.classList.add('libre');finishDiscovery()}
function barra(){arriba.innerHTML=dxTop().replace('id="dcLeave"','').replace('dx-leave"','dx-leave" data-mesa-salir');cuenta(arriba);showSoundState();arriba.querySelector('[data-mesa-salir]').onclick=uxConfirmPackExit}
function aMesa(){fase='mesa';ft=0;caja.classList.remove('libre');caja.classList.add('lista');pista();
 /* la mano señala una: enseguida la primera vez, y después solo si te quedas parado */
 let sabe=false;try{sabe=!!localStorage.getItem('icmx-mesa-aprendida')}catch(_){}sug=null;mar.mano=0;mar.espera=sabe?2.6:.25}
function repetidas(){fase='fin';ft=0;const f=TRADE_COST-dups();txt.textContent=f>0?`Todas repetidas. Con ${f} más canjeas un sobre extra`:'Todas repetidas. Ya puedes canjear un sobre extra';barra();caja.classList.add('lista','fin');txt.classList.add('si');for(const q of ['.dx-seg','.dx-n'])arriba.querySelector(q).style.visibility='hidden'}
function senala(){sug=nuevas.find(c=>!c.vista)||null;if(!sug)return;mano1.style.transform=`translate(${(sug.x-195)*Z+W/2+sug.w*Z*.12}px,${(sug.y-379)*Z+CEN()+sug.w*AR*Z*.2}px)`;mano1.classList.add('si')}
function cuadro(ms){raf=0;if(!fase)return;if(cur!=='pack'){if(['espera','abre','sale'].includes(fase))opening=false;cierra();return}
 const real=(ms-ult)||16,dt=cl(real/1000,0,.05);ult=ms;ft+=dt;
 if(fase==='carta'&&ft-visto>.3){caja.classList.remove('on');P=[];des=sac=osc=0;return} // debajo ya está la pantalla de la carta: aquí no se gasta batería
 raf=requestAnimationFrame(cuadro);
 if(real<400){lento+=real;if(++cta>=20){const m=lento/cta;lento=cta=0;if(m>26&&CAL>.75){CAL=D>1.5?1.5:D>1?1:.75;mide()}}}
 const t=ms/1000;x.setTransform(D,0,0,D,0,0);x.globalCompositeOperation='source-over';x.clearRect(0,0,W,H);
 fondo=fase==='dedo'||fase==='espera'?0:Math.min(1,fondo+dt*3.2);
 sac*=Math.pow(.002,dt);osc*=Math.pow(.004,dt);const k=calma?0:sac;x.translate(W/2+az(-1,1)*k,CEN()+az(-1,1)*k);x.scale(Z,Z);x.translate(-195,-379);
 if(fondo){x.globalAlpha=fondo;x.fillStyle='#07060d';x.fillRect(-900,-700,2200,2200);x.drawImage(FONDO,-195-(W/Z-390)/2,-60,390+W/Z,900);x.globalAlpha=1}
 const queda=nuevas.some(c=>c.v===tope&&!c.vista),C=LUZ[tope];
 /* mientras no aparece la mejor carta, su luz se queda en la mesa */
 if((fase==='sale'||fase==='mesa')&&queda&&tope!=='b'){x.save();x.globalCompositeOperation='lighter';C.forEach((c,i)=>luz(c,195+Math.sin(t*.8+i*2)*110,350+Math.cos(t*.7+i*2)*150,230,.2+.06*Math.sin(t*2.4+i)));x.restore()}
 if(['dedo','espera','abre','sale'].includes(fase)){
  const kp=fase==='abre'||fase==='sale'?suave(tr(fase==='sale'?1:ft,0,.4)):0;let px=mez(pose.x,195,kp),py=mez(pose.y,PY,kp),es=mez(pose.s,1,kp),gi=0,ex=1,ey=1;const alto=SH*es;
  if(fase!=='sale'){
   const PARA=tope==='f'?1.75:tope==='r'?.5:0,a0=ab,sirve=fase==='abre'&&mano.every(c=>c.est!=='cara'||c._cara?.im||ft>2.5);
   if(fase==='abre'&&(!PARA||aguanta>=PARA)&&sirve)meta=Math.min(1,meta+dt*2.6);
   ab+=(meta-ab)*Math.min(1,dt*20);
   if(Math.floor(ab*40)>Math.floor(a0*40)){ruido(.05,.2,az(2400,5200),1500,1.4);vib(5);const u=dir>0?ab:1-ab;chispa(2,px+(u*SW-SW/2)*es,py+(corte(u)/K-SH/2)*es,colores(),50,230)}
   if(fase==='abre'&&PARA&&aguanta<PARA){ /* se atora a la mitad: algo bueno viene */
    aguanta+=dt;vL=Math.min(1,vL+dt*(tope==='f'?.8:2.6));if(tope==='f'){vez('calla',()=>musicDuck(0,450));osc=Math.max(osc,.75*tr(aguanta,0,.5));if(aguanta>.35)vez('p1',()=>latido(.45));if(aguanta>.95)vez('p2',()=>latido(.65));if(aguanta>1.35)vez('p3',()=>latido(.85))}else vez('p1',()=>son(110,.6,.14,'sawtooth',220))}
   else if(tope==='e'&&fase==='abre')vL=tr(ab,.5,.9);
   const tm=calma?0:ab*2.2+(aguanta&&aguanta<PARA?4.5*vL:0)+(fase==='espera'?1:0);py+=az(-1,1)*tm;gi=az(-1,1)*tm*.003+dir*.03*ab;
   if(fase==='espera'&&!opening&&!serverPackBusy&&ft>.4){cierra();tearSet(0);return} // el servidor no entregó sobre
   if(ab>.985){if(tope==='f')musicRelease(1600);fase='sale';ft=0;lanz={x:0,y:-60,vx:dir*230,vy:-620,g:0,vg:dir*7};sac=tope==='f'?16:9;des=tope==='f'?.8:tope==='r'?.5:.22;desC=C[0];golpe(tope==='b'?.5:.8);ruido(.35,.3,4200,300,.7);vib(tope==='b'?25:[50,25,70]);chispa({b:16,e:40,r:60,f:90}[tope],195,PY-SH/2+45,C,120,620)}}
  if(osc>.01&&fase!=='sale'){x.globalAlpha=cl(osc);x.fillStyle='#07060d';x.fillRect(-900,-700,2200,2200);x.globalAlpha=1}
  let fuera=false;if(fase==='sale'){vL=tope==='b'?0:1;const ul=mano[mano.length-1].sale+.3;py+=suave(tr(ft,0,.32))*70;const c=mano.findLast(c=>ft>=c.sale);if(c){const r=Math.exp(-(ft-c.sale)*11);ey=1-.07*r;ex=1+.035*r;py+=12*r}if(ft>ul){const f=ft-ul;py+=f*f*2600;gi=f*.5}fuera=py>1100}
  x.save();x.globalCompositeOperation='lighter';colores().forEach((c,i,a)=>luz(c,px+(i-(a.length-1)/2)*70*es,py-alto/2+30*es,(190+60*vL)*es,(.12*ab+.34*vL)*(.85+.15*Math.sin(t*7+i)),(200+90*vL)*es));x.restore();x.globalAlpha=1;
  if(!fuera){x.save();x.translate(px,py);x.rotate(gi);x.scale(ex*es,ey*es);x.translate(-SW/2,-SH/2);boca(t);
   if(fase==='sale')for(const c of mano){const q=(ft-c.sale)/.24;if(q>=0&&q<1){x.save();x.translate(SW/2,SH/2);pinta(c,0,mez(90,-250,ent(q)*.4+q*.6),150,0,0,t,0);x.restore()}}
   cuerpo();if(fase!=='sale')tira();x.restore()}
  if(fase==='sale'&&lanz.y<900){lanz.vy+=1900*dt;lanz.x+=lanz.vx*dt;lanz.y+=lanz.vy*dt;lanz.g+=lanz.vg*dt;x.save();x.translate(195+lanz.x,PY-SH/2+30+lanz.y);x.rotate(lanz.g);x.scale(1,Math.cos(ft*9)*.4+.6);x.drawImage(TIRA,0,0,471,115,-SW/2,-30,SW,115/K);x.restore()}
 }
 if(fase==='sale'){mano.forEach((c,i)=>{const u=ft-c.sale-.24;if(u<0)return;const q=tr(u,0,.4),r=calma?sal(q):reb(q),y0=PY-SH/2-65;
   pinta(c,mez(195,c.x,sal(q)),mez(y0,c.y,r)-Math.sin(q*Math.PI)*34,mez(150,c.w,r)*(1+.12*Math.sin(q*Math.PI)),c.g+(calma?0:(1-sal(q))*(i%2?1:-1)*.7),0,t);
   if(u>.29)una(c,'cae',()=>{if(c.nueva){golpe(.55);son([165,196,220,262,330][nuevas.indexOf(c)],.22,.08,'square');sac=Math.max(sac,6);vib(22);chispa(10,c.x,c.y+c.w*AR/2,['#ffd400','#ffffff'],50,260)}else{ruido(.05,.2,900,300);son(130,.08,.14,'triangle',90);vib(6)}})});
  if(ft>mano[mano.length-1].sale+1.05){opening=false;if(nuevas.length)aMesa();else repetidas()}}
 if(fase==='mesa'||fase==='carta'||fase==='fin'){
  if(fase==='mesa'&&!activa&&!sug&&!mar.mano&&ft>mar.espera){mar.mano=1;senala()}
  for(const c of mano){if(c===activa)continue;const vi=c.nueva&&!c.vista&&!calma,p=apr===c?.94:1,so=c===sug&&vi?1.03+.022*Math.sin(t*4.8):1;if(c===sug){x.save();x.globalCompositeOperation='lighter';luz('#ffd400',c.x,c.y,c.w*.95,.4,c.w*1.25);x.restore()}let tic=0;
   if(vi&&apr!==c){const h=(t*.45+c.fase)%4;if(h<.22)tic=Math.sin(h*57)*.035}
   pinta(c,c.x,c.y+(vi?Math.sin(t*1.8+c.fase)*3:0),c.w*p*so,c.g+tic,0,t);
   if(c.nueva&&c.vista&&fase==='mesa'){c.pip+=dt;insignia(c);dState(DB[c.d]).vs.filter(x=>x.st!=='soon').forEach(({v,h:ya},i,L)=>{const px=c.x+(i-(L.length-1)/2)*15,py=c.y+c.w*AR/2+12,a=v===c.v?reb(tr(c.pip,.25,.65)):1;x.globalAlpha=1;x.beginPath();x.arc(px,py,4.6*Math.max(0,a),0,7);if(ya){x.fillStyle=FIJO[v];x.fill()}else{x.strokeStyle='#8a86a0';x.lineWidth=1.5;x.stroke()}})}
   else if(!c.nueva&&c.est==='cara'){x.globalAlpha=1;x.fillStyle='#d6d2e4';x.font='700 14px AV,sans-serif';x.textAlign='center';x.fillText('×'+c.n,c.x,c.y+c.w*AR/2+17)}}
  const rp=mano.filter(c=>!c.nueva);if(nuevas.length&&rp.length&&!activa){x.globalAlpha=1;x.fillStyle='#aaa5bd';x.font='600 14px AV,sans-serif';x.textAlign='center';x.fillText(rp.length>1?'Ya las tienes':'Ya la tienes',195,rp[0].y-rp[0].w*AR/2-10)}
  if(activa){if(osc>.01){x.globalAlpha=cl(osc);x.fillStyle='#07060d';x.fillRect(-900,-700,2200,2200);x.globalAlpha=1}giraCarta(activa,dt,t)}}
 x.globalCompositeOperation='lighter';P=P.filter(p=>(p.v-=dt)>0);for(const p of P){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.g*dt;p.vx*=1-dt*1.4;luz(p.c,p.x,p.y,p.r*2.1,p.v*2.2)}x.globalCompositeOperation='source-over';
 if(des>0){x.globalAlpha=cl(des)*(calma?.3:1);x.fillStyle=desC;x.fillRect(-900,-700,2200,2200);des-=dt*2.6;x.globalAlpha=1}
}

/* ---------- manos ---------- */
const pos=e=>[(e.clientX-OX-W/2)/Z+195,(e.clientY-OY-CEN())/Z+379],toca=(p,f)=>mano.findLast(c=>f(c)&&Math.abs(p[0]-c.x)<c.w/2+5&&Math.abs(p[1]-c.y)<c.w*AR/2+5);
$('pk').addEventListener('pointerdown',e=>{if(ngPack||fase)return;despierta();carga();const r=$('pk').getBoundingClientRect();dedo={x:e.clientX};dir=e.clientX>r.left+r.width/2?-1:1},true);
$('pk').addEventListener('pointermove',e=>{if(ngPack||!dedo||fase||Math.abs(e.clientX-dedo.x)<6)return;dir=e.clientX>dedo.x?1:-1},true);
cv.addEventListener('pointerdown',e=>{if((fase!=='mesa'&&fase!=='fin')||activa)return;apr=toca(pos(e),c=>!c.gemela)||null});
const suelta=e=>{const c=apr;apr=null;if(c&&e.type==='pointerup'&&toca(pos(e),o=>o===c))elige(c)};
cv.addEventListener('pointerup',suelta);cv.addEventListener('pointercancel',suelta);
caja.addEventListener('click',e=>e.stopPropagation());
caja.querySelector('#mesaFin').onclick=finDe;
caja.querySelector('#mesaVoltea').onclick=()=>{const c=mano.find(c=>c.nueva&&!c.vista);if(c)elige(c)};

return{
 /* avance del dedo, 0 a 1: la primera mitad del rasgado */
 rasga(p){if(!p){if(fase==='dedo')cierra();return}carga();if(!listas||fase&&fase!=='dedo'&&fase!=='espera')return;
  if(!fase){const r=$('pk').querySelector('.pkimg').getBoundingClientRect();caja.classList.add('on');barra();mide();pose={x:(r.left-OX+r.width/2-W/2)/Z+195,y:(r.top-OY+r.height/2-CEN())/Z+379,s:$('pk').clientWidth/(SW*Z)};mar={};aguanta=0;fondo=0;tope='b';fase='dedo';ft=0;$('pk').classList.add('mesa-on');abreCapa(true)}
  meta=p*.52;if(p>=1&&fase==='dedo'){fase='espera';ft=0}},
 /* el sobre ya se emitió y guardó: hand trae las cinco cartas */
 abre(){if(!listas||!fase)return false;
  if(hand.some(c=>!V.includes(c.v)||c.ng)){cierra();return false} // una Legendary conserva su propia revelación
  reparte();mano.forEach(cara);fase='abre';ft=0;caja.classList.remove('libre');$('env').classList.add('cut');$('openBtn').style.visibility='hidden';idx=0;
  setTimeout(()=>{if(fase&&cur==='pack'){$('env').style.display='none';$('pk').classList.remove('mesa-on')}},450);buildStack();return true},
 /* buildStack ya preparó el recorrido: la primera carta la decide la mesa */
 retiene(){if(fase!=='abre')return false;for(const h of hand){h._nuevoDis=h._dnew||hand.some(o=>o.d===h.d&&o._dnew);h._cierraDis=hand.some(o=>o.d===h.d&&o._comp)}
  if(packRatingIndex>=0&&!hand[packRatingIndex]._new)packRatingIndex=choosePackRating(hand.map(h=>h._new?h:{v:''}),S.rate,()=>0);rateo=hand[packRatingIndex]||null;return true},
 /* flecha «siguiente»: si la carta que sigue aún no se ha visto y quedan reversos, se vuelve a la mesa */
 sigue(){if(fase!=='carta')return false;const m=mano.find(c=>c.c===hand[idx]);if(!m||m.vista)return false;
  if(!nuevas.some(c=>!c.vista)){finDe();return true} // las repetidas ya se vieron en la mesa y salen en el resumen
  mar.regreso=1;caja.classList.add('on');mide();fondo=1;void caja.offsetWidth;caja.classList.add('ver');ult=performance.now();aMesa();if(!raf)raf=requestAnimationFrame(cuadro);musicForScreen();return true},
 /* pantalla de una carta: conteo de nuevas y botón que dice a dónde lleva */
 viste(D){if(fase!=='carta'||!nuevas.length||idx>=nuevas.length)return;cuenta(D);versiones(D,hand[idx]);const b=$('dcNext');if(!b)return;const q=nuevas.filter(c=>!c.vista).length,ult=idx===nuevas.length-q-1;
  b.className='mesa-sig';b.textContent=!ult?'Siguiente':q?'Voltear otra':'Ver resumen';b.title='';b.setAttribute('aria-label',b.textContent)},
 despierta,cierra,activa:()=>!!fase,estado:()=>({fase,ab,tope,mano:mano.map(c=>({k:c.k,nueva:c.nueva,vista:c.vista,x:(c.x-195)*Z+W/2+OX,y:(c.y-379)*Z+CEN()+OY}))})
};
})();
