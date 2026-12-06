/* Insert Coin MX · efectos y movimiento de las cartas de colección (plantilla hoodie-v4).
 * Solo presentación: no lee ni escribe progreso, inventario, Auth ni Supabase.
 * - decorate(node, variante): agrega barrido y destellos según la rareza.
 * - La luz (--mx/--my) recorre la carta sola (animación CSS); el cursor/dedo y el giroscopio la toman.
 * - Inclinación máxima ±6°. iOS pide permiso para el giroscopio: requestMotion() desde un toque.
 */
(function(root){
'use strict';
// Posiciones de los destellos de la referencia V4 (maqueta 480×670): top/right/bottom en %, tamaño en cqw.
const pct=(px,base)=>(px/base*100).toFixed(3)+'%';
const cq=px=>(px/4.8).toFixed(4)+'cqw';
function spot(s){
  const out={};
  if(s.t!=null)out.top=pct(s.t,670);if(s.b!=null)out.bottom=pct(s.b,670);
  if(s.l!=null)out.left=pct(s.l,480);if(s.r!=null)out.right=pct(s.r,480);
  if(s.s){out.width=cq(s.s);out.height=cq(s.s);}
  out.animationDelay=s.d+'s';
  return out;
}
const DESTELLOS=Object.freeze({
  r:[{t:4,l:64,d:-.4},{t:180,r:2,s:18,d:-1.6},{b:150,l:2,s:11,d:-2.4},{t:2,r:210,s:10,d:-1},
     {b:3,r:120,s:16,d:-2.9},{t:90,l:120,s:13,d:-.2},{t:260,r:90,s:15,d:-1.9},{t:380,l:70,s:10,d:-3}],
  f:[{t:120,l:86,s:12,d:-.8},{t:70,r:150,s:16,d:-2},{t:300,r:40,s:10,d:-1.3},{t:240,l:40,s:9,d:-2.6},
     {t:40,l:200,s:11,d:-.1},{t:420,r:110,s:13,d:-1.7},{t:190,r:60,s:18,d:-2.2}]
});
const BARRIDO=Object.freeze({b:{delay:0,opacity:1},e:{delay:-2,opacity:.7}});
const TILT=12; // (posición - .5) × 12 = ±6°

const cards=new Set();
let pointerCard=null;
// Do not let direct input or gyro bypass the grid's visible animation budget.
function allowed(node){
 const grid=node.closest('#grid');
 return !grid||(!grid.classList.contains('album-scrolling')&&!!node.closest('.album-fx-live')&&!document.getElementById('ficha')?.classList.contains('on')&&!document.getElementById('zoom')?.open&&!document.getElementById('editorialStoryReader')?.open);
}

function setLight(node,x,y){
  node.style.animation='none';
  node.style.setProperty('--mx',(x*100).toFixed(1)+'%');
  node.style.setProperty('--my',(y*100).toFixed(1)+'%');
  node.style.setProperty('--rx',((.5-y)*TILT).toFixed(2)+'deg');
  node.style.setProperty('--ry',((x-.5)*TILT).toFixed(2)+'deg');
  node.style.setProperty('--on','1');
}
function clearLight(node){
  node.style.animation='';
  for(const p of ['--mx','--my','--rx','--ry','--on'])node.style.removeProperty(p);
}
function attach(node){
  if(cards.has(node))return node;
  cards.add(node);
  const clamp=v=>Math.min(1,Math.max(0,v));
  node.addEventListener('pointermove',e=>{
    if(!allowed(node)||e.pointerType==='touch'&&node.closest('#grid'))return;
    const r=node.getBoundingClientRect();pointerCard=node;
    setLight(node,clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height));
  });
  node.addEventListener('pointerleave',()=>{if(pointerCard===node)pointerCard=null;clearLight(node);});
  node.addEventListener('pointercancel',()=>{if(pointerCard===node)pointerCard=null;clearLight(node);});
  return node;
}
function decorate(node,variant){
  const layer=node.querySelector(':scope > .icmx-cc-efectos');
  if(!layer||layer.childElementCount)return attach(node);
  const b=BARRIDO[variant];
  if(b){
    const sweep=document.createElement('div');sweep.className='icmx-cc-barrido';
    sweep.style.animationDelay=b.delay+'s';sweep.style.opacity=b.opacity;layer.appendChild(sweep);
  }
  for(const s of DESTELLOS[variant]||[]){
    const d=document.createElement('i');d.className='icmx-cc-destello';
    Object.assign(d.style,spot(s));layer.appendChild(d);
  }
  return attach(node);
}
// ── Giroscopio ──
let base=null,tx=.5,ty=.5,cx=.5,cy=.5,running=false,listening=false;
function onOrientation(e){
  if(e.gamma==null||document.hidden||document.getElementById('editorialStoryReader')?.open)return;
  if(!base)base={b:e.beta,g:e.gamma};
  tx=Math.min(1,Math.max(0,.5+(e.gamma-base.g)/50));
  ty=Math.min(1,Math.max(0,.5+(e.beta-base.b)/50));
  if(!running){running=true;requestAnimationFrame(loop);}
}
function visibleCards(){
  const reader=document.getElementById('editorialStoryReader');
  const zoom=document.getElementById('zoom');
  const ficha=document.getElementById('ficha');
  const foreground=reader?.open?reader:zoom?.open?zoom:ficha?.classList.contains('on')?ficha:null;
  const live=[];
  for(const n of cards){
    if(!n.isConnected){cards.delete(n);if(pointerCard===n)pointerCard=null;continue;}
    if(allowed(n)&&(!foreground||foreground.contains(n)))live.push(n);
  }
  const onScreen=live.filter(n=>{const r=n.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;});
  if(innerWidth>700)return onScreen;
  let best=null,d=1e9;const mid=innerWidth/2;
  for(const n of onScreen){const r=n.getBoundingClientRect(),dd=Math.abs(r.left+r.width/2-mid);if(dd<d){d=dd;best=n;}}
  return best?[best]:[];
}
function loop(){
  if(document.hidden||document.getElementById('editorialStoryReader')?.open){running=false;return;}
  cx+=(tx-cx)*.12;cy+=(ty-cy)*.12;
  const v=new Set(visibleCards());
  for(const n of cards){if(n===pointerCard&&v.has(n))continue;if(v.has(n))setLight(n,cx,cy);else if(n.style.animation==='none')clearLight(n);}
  if(Math.abs(tx-cx)>.003||Math.abs(ty-cy)>.003)requestAnimationFrame(loop);
  else running=false;
}
function listen(){if(listening)return;listening=true;addEventListener('deviceorientation',onOrientation);}
function needsPermission(){
  return typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function'
    &&typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
}
function requestMotion(){
  if(typeof DeviceOrientationEvent==='undefined')return Promise.resolve(false);
  if(typeof DeviceOrientationEvent.requestPermission!=='function'){listen();return Promise.resolve(true);}
  return DeviceOrientationEvent.requestPermission().then(r=>{if(r==='granted'){listen();return true;}return false;}).catch(()=>false);
}
if(typeof window!=='undefined'){
  if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission!=='function')listen();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)base=null;});
}
root.ICMX_COLLECTION_FX=Object.freeze({decorate,attach,needsPermission,requestMotion,DESTELLOS,BARRIDO});
})(typeof window!=='undefined'?window:globalThis);
