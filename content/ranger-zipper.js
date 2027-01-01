/* Insert Coin MX · Hoodie Ranger · el sobre se abre por su cierre, de arriba hacia abajo.
 * Solo dibuja: el avance (0 a 1) lo decide el gesto del juego. Se pinta únicamente mientras se abre. */
(root=>{
'use strict';
const PATH='assets/eventos/hoodie-ranger/',COL=['#ffc400','#3f74ff','#e9ecff','#ff3b3b','#ff5fa5','#2fcf7a'];
const W=300,H=450,Y0=70,Y1=397; // medidas de la imagen completa (768×1152, con margen)
const eje=y=>(492+(y/H*1536-300)*.0142)/1024*W,cl=v=>Math.min(1,Math.max(0,v));
let sobre=null,tirador=null,ok=false;
function load(){
 loadSfx();if(sobre)return;sobre=new Image();tirador=new Image();sobre.src=PATH+'medianoche/sobre.webp';tirador.src=PATH+'tirador.webp';
 Promise.all([sobre.decode(),tirador.decode()]).then(()=>{ok=true},()=>{sobre=tirador=null});
}
function draw(pack,p){
 if(!ok)return;let cv=pack.querySelector('canvas.zip');
 // La imagen del juego va recortada a la silueta (40,16 a 733,1152 de 768×1152): el lienzo repone ese margen.
 if(!cv){cv=document.createElement('canvas');cv.className='zip';cv.setAttribute('aria-hidden','true');cv.style.cssText='left:'+(-40/693*100)+'%;top:'+(-16/1136*100)+'%;width:'+(768/693*100)+'%;height:'+(1152/1136*100)+'%';pack.append(cv)}
 const d=Math.min(devicePixelRatio||1,2),w=Math.round(pack.clientWidth*768/693*d);if(cv.width!==w){cv.width=w;cv.height=Math.round(w*1.5)}
 const x=cv.getContext('2d');x.setTransform(w/W,0,0,w/W,0,0);x.globalAlpha=1;x.clearRect(0,0,W,H);
 const k=sobre.width/W,yt=Y0+(Y1-Y0)*p,G=Math.max(.01,62*(1-(1-cl(p*1.35))**3)),g=y=>y>=yt?0:G*Math.tanh((yt-y)*.42/G);
 x.save();x.beginPath();for(let y=20;y<=yt;y+=6)x.lineTo(eje(y)-g(y)-2,y);for(let y=yt;y>=20;y-=6)x.lineTo(eje(y)+g(y)+2,y);x.closePath();x.clip();
 const gr=x.createLinearGradient(0,0,0,yt+1);gr.addColorStop(0,'#fff');gr.addColorStop(.7,'#fff6d2');gr.addColorStop(1,'#ffd400');x.fillStyle=gr;x.fillRect(0,0,W,H);
 x.globalCompositeOperation='multiply';COL.forEach((c,i)=>{x.globalAlpha=.42;x.fillStyle=c;const a=eje(0)+(i-2.5)*24+Math.sin(p*9+i)*5;x.beginPath();x.moveTo(eje(yt),yt);x.lineTo(a-13,-10);x.lineTo(a+13,-10);x.fill()});x.restore();
 for(let y=0;y<H;y+=2){const q=g(y),e=eje(y),o=q*.3,h=Math.min(2,H-y)+.3;x.drawImage(sobre,0,y*k,e*k,2*k,-o,y,e-q+o,h);x.drawImage(sobre,e*k,y*k,(W-e)*k,2*k,e+q,y,W-e-q+o,h)}
 for(const s of[-1,1]){
  x.beginPath();for(let y=19;y<=yt;y+=5)x.lineTo(eje(y)+s*g(y),y);for(let y=yt;y>=30;y-=5)x.lineTo(eje(y)+s*(g(y)+g(y)*.42*(1-.35*y/H)*Math.max(.35,cl((y-14)/40))),y);x.closePath();
  const l=x.createLinearGradient(eje(0)+s*G,0,eje(0)+s*G*1.5,0);l.addColorStop(0,'#fff');l.addColorStop(.75,'#c9c8d6');l.addColorStop(1,'#77758c');x.fillStyle=l;x.fill();
  x.strokeStyle='#4b4a55';x.lineWidth=3;x.setLineDash([2,2.4]);x.beginPath();for(let y=20;y<=yt;y+=5)x.lineTo(eje(y)+s*g(y),y);x.stroke();x.setLineDash([]);
 }
 x.drawImage(tirador,eje(yt)-8.6,yt-13,17,31);
}
/* Efectos de Jos (29 dic 2026), recortados y con cuerpo grave hecho de los mismos sonidos. */
const sfx={};let pedidos=false;
const trae=n=>fetch('audio/hoodie-ranger/'+n+'.wav').then(r=>{if(!r.ok)throw Error(n);return r.arrayBuffer()});
function loadSfx(){
 if(pedidos)return;pedidos=true;const C=root.OfflineAudioContext||root.webkitOfflineAudioContext;if(!C)return;const ac=new C(1,1,44100);
 for(const n of['cierre','trueno','carta-sale','carta-cae','carta-volteada'])trae(n).then(b=>new Promise((si,no)=>ac.decodeAudioData(b,si,no))).then(b=>{sfx[n]=b}).catch(e=>console.warn('Efecto no disponible:',e));
}
/* El cierre suena diente por diente: cuántos truenan y qué tan juntos depende de la velocidad del dedo. */
const DIENTES=78;let antes=0,ultimo=0;
function sound(ac,p){
 const de=antes;antes=p;if(!ac||!sfx.cierre||p<=de)return;
 const n=Math.min(9,Math.floor(p*DIENTES)-Math.floor(de*DIENTES));if(n<1)return;
 // Se reparten en el tiempo de un cuadro, para que se oiga corrido y no a brincos.
 const t=Math.max(ac.currentTime+.004,Math.min(ultimo,ac.currentTime+.03)),dt=Math.max(.0055,.017/n);ultimo=t+n*dt;
 for(let i=0;i<n;i++){const s=ac.createBufferSource(),g=ac.createGain(),u=t+i*dt+Math.random()*.0012;s.buffer=sfx.cierre;s.playbackRate.value=.9+p*.1+Math.random()*.16;
  g.gain.value=(.3+Math.min(.14,n*.03))*(.75+Math.random()*.35);s.connect(g).connect(ac.destination);s.start(u,(Math.random()*8|0)*.04,.034)}
 if(n>1||Math.random()<.5)try{navigator.vibrate?.(4)}catch(_){}
}
root.ICMX_RANGER_ZIPPER=Object.freeze({load,draw,sound,sfx,ready:()=>ok});
})(window);
