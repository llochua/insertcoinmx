"""Sobre normal: rasgado, mesa de reversos, recorrido, resumen, BONUS y fallas del servidor. Todo simulado: sin red ni progreso real."""
import os
from pathlib import Path
from urllib.parse import unquote
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';shots=os.environ.get('SHOTS')
faltan=set()
def route(r):
 u=r.request.url
 if not u.startswith(O):return r.abort()
 f=ROOT/unquote(u.split('?')[0].split('#')[0].replace(O+'/',''))
 if f.is_dir():f=f/'index.html'
 if f.is_file():return r.fulfill(path=f)
 faltan.add(str(f));return r.fulfill(status=404)
# Mismo contrato que cloud-sync: el servidor ya sumó las cartas cuando responde.
MOCK="""()=>{window.qa={cartas:[],espera:300,modo:'ok',pedidos:0,bonus:null};
cloudSync={...(cloudSync||{}),requiresServer:()=>true,navidadIdentity:()=>'qa',navidadPending:()=>false,navidadState:async()=>null,myBonus:async()=>null,myFree:async()=>null,getConflict:()=>null,changed(){},
 issuePack:async()=>{qa.pedidos++;await new Promise(r=>setTimeout(r,qa.espera));if(qa.modo==='red')throw Error('red');if(qa.modo!=='ok')return {status:qa.modo};
  for(const k of qa.cartas)S.have[k]=(S.have[k]||0)+1;return {status:'issued',kind:'daily',cards:qa.cartas}}};
S.welcomeLeft=0;S.extra=99;S.freeUsed=0;localStorage.setItem(NG_POP,today());S.ini='QAX';needsEntryAccess=()=>false;onStarted=true;musicAllowed=true;
document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('title').classList.remove('on');$('onb')?.classList.remove('on')}"""
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 def nueva(w,h,**k):
  c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',has_touch=True,**k);c.route('**/*',route);g=c.new_page();g.errs=[];g.on('pageerror',lambda e:g.errs.append(str(e)))
  g.goto(O+'/index.html',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&typeof ICMX_MESA==='object'",timeout=30000);g.wait_for_timeout(1500);g.evaluate(MOCK);return g
 fase=lambda g:g.evaluate('ICMX_MESA.estado().fase')
 def espera(g,*f,ms=12000):
  try:g.wait_for_function('f=>f.includes(ICMX_MESA.estado().fase)',arg=list(f),timeout=ms)
  except Exception:raise AssertionError((f,g.evaluate("[ICMX_MESA.estado().fase,ICMX_MESA.estado().ab,cur,opening,serverPackBusy,qa.pedidos,$('disc').className,$('zoom').open,[...document.querySelectorAll('dialog[open]')].map(d=>d.id)]"),g.errs)) from None
 def sobre(g,cartas,tengo=None,boton=False):
  g.evaluate("([c,t])=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());uxClose();if(t)S.have=t;qa.cartas=c;go('home');ngForced=null;packSelection=0;go('pack')}",[cartas,tengo]);g.wait_for_timeout(300)
  assert g.evaluate('canStartPack()&&!ngPack'),'el sobre no está listo'
  if boton:g.locator('#openBtn').click()
  else:
   x=g.locator('#pk').bounding_box();g.touchscreen.tap(x['x']+x['width']*.4,x['y']+x['height']*.7)
 def recorre(g):
  vistas=[]
  while True:
   espera(g,'mesa','fin')
   if fase(g)=='fin':g.locator('#mesaFin').click();break
   c=[c for c in g.evaluate('ICMX_MESA.estado()')['mano'] if c['nueva'] and not c['vista']][0];g.touchscreen.tap(c['x'],c['y']);espera(g,'carta')
   assert g.evaluate('hand[idx].k')==c['k'],'abrió otra carta'
   vistas.append(c['k']);g.wait_for_function("$('dcNext')&&!$('dcNext').disabled&&!$('disc')._storyTransition&&performance.now()>($('disc')._storyReadyAt||0)&&performance.now()>($('disc')._rateReadyAt||0)",timeout=6000)
   ult=g.locator('#dcNext').inner_text()=='Ver resumen';g.locator('#dcNext').click()
   if ult:break
  return vistas
 resumen=lambda g:g.locator('#sum.on').wait_for(timeout=8000)
 for w,h in((390,844),(320,568),(844,390),(1280,800)):
  g=nueva(w,h);L=g.evaluate('ICMX_PLAYER1_LEVELS.levels[0].designs')
  mano=[L[0]+'_b',L[1]+'_b',L[2]+'_e',L[3]+'_r',L[4]+'_f'];sobre(g,mano,{});espera(g,'mesa')
  assert g.evaluate("(m=>ICMX_MESA.estado().mano.every(c=>c.x>m.left&&c.x<m.right&&c.y>m.top&&c.y<m.bottom))($('mesa').getBoundingClientRect())");g.wait_for_timeout(700)
  if shots:g.screenshot(path=f'{shots}/mesa-{w}.png')
  c=g.evaluate('ICMX_MESA.estado()')['mano'];q=[x for x in c if x['nueva']][:3]
  for n in q:
   g.touchscreen.tap(n['x'],n['y']);espera(g,'carta');assert g.evaluate('hand[idx].k')==n['k'];g.wait_for_timeout(2300);g.locator('#dcNext').click();espera(g,'mesa')
  g.wait_for_timeout(1300)
  if shots:g.screenshot(path=f'{shots}/insignias-{w}.png')
  assert len(recorre(g))==2;resumen(g);assert g.evaluate('document.documentElement.scrollWidth<=innerWidth')
  sobre(g,[L[0]+'_b',L[1]+'_b',L[2]+'_b',L[3]+'_b',L[4]+'_e'],{L[0]+'_b':1,L[1]+'_b':2,L[2]+'_b':1},True);espera(g,'mesa');g.wait_for_timeout(900)
  if shots:g.screenshot(path=f'{shots}/mixta-{w}.png')
  assert sorted(recorre(g))==sorted([L[3]+'_b',L[4]+'_e']);resumen(g)
  sobre(g,[x+'_b' for x in L[:5]],{x+'_b':1 for x in L[:5]});espera(g,'fin');g.wait_for_timeout(400)
  if shots:g.screenshot(path=f'{shots}/repetidas-{w}.png')
  recorre(g);resumen(g);assert not g.errs,g.errs;print('PASS',w,h);g.context.close()
 g=nueva(390,844,reduced_motion='reduce');L=g.evaluate('ICMX_PLAYER1_LEVELS.levels[0].designs')
 # Movimiento reducido
 sobre(g,[x+'_b' for x in L[:5]],{});recorre(g);resumen(g);print('PASS movimiento reducido');g.context.close()
 g=nueva(390,844);n=g.evaluate('qa.pedidos')
 # Fallas: el sobre regresa entero y se puede reintentar sin duplicar
 for modo in('red','busy','auth_required','no_packs'):
  g.evaluate('m=>qa.modo=m',modo);sobre(g,[L[0]+'_b']*5);g.wait_for_timeout(1500);assert fase(g)=='' and not g.evaluate('opening||serverPackBusy'),modo;assert g.evaluate("getComputedStyle(document.querySelector('.pkimg')).visibility")=='visible'
 g.evaluate("qa.modo='ok';qa.espera=4000");sobre(g,[x+'_b' for x in L[:5]],{});g.wait_for_timeout(1500);assert fase(g)=='espera';g.touchscreen.tap(195,400);g.touchscreen.tap(195,400);espera(g,'mesa');assert g.evaluate('qa.pedidos')==n+5,'se pidió más de un sobre';g.evaluate('qa.espera=100');print('PASS fallas y servidor lento')
 # Salir a la mitad y volver
 g.evaluate("go('home')");g.wait_for_timeout(400);assert fase(g)=='' and not g.evaluate('opening')
 # BONUS: cae después de la última nueva y antes del resumen
 g.evaluate("cloudSync.myBonus=async()=>null");
 g.evaluate("()=>{window.fin0=finishDiscovery;window.pasos=[];finishDiscovery=function(){pasos.push('fin');return fin0.apply(this,arguments)}}")
 sobre(g,[L[0]+'_f']+[L[1]+'_b']*4,{L[1]+'_b':1});recorre(g);resumen(g);assert g.evaluate('pasos.length')==1,'el cierre (donde entran las BONUS) corre una vez';print('PASS cierre')
 # Música: Arte Especial la calla y vuelve
 g.wait_for_function('!MUSIC.general.paused&&MUSIC.general.volume>.11',timeout=12000);print('PASS música')
 # Sobre de evento: sigue con su recorrido de siempre
 g.evaluate("()=>{go('eventpack');hand=['nggameover_b','nghyrule_e','ngneo_r'].map(k=>({...NG_CARDS[k],_new:true,_prev:[],_dnew:true}));opening=false;$('env').style.display='none';buildStack()}");g.wait_for_timeout(300)
 assert fase(g)=='' and g.locator('#disc.on').count()==1 and g.locator('#dcNext.mesa-sig').count()==0;g.locator('#dcNext').click();assert g.locator('#dcReveal').inner_text()=='Revelar carta';print('PASS evento sin cambios')
 # Legendary: no sale en el sobre normal; si algún día llega, la mesa se aparta y corre su revelación de siempre
 g.evaluate("()=>{go('home');packSelection=0;ngForced=null;go('pack')}");g.wait_for_timeout(300)
 g.evaluate("()=>{ICMX_MESA.rasga(1);hand=[{...CB.kame_b,_new:false,_prev:[]},{...NG_CARDS.ngnavidadgamer_l,_new:true,_prev:[],_dnew:false}];opening=true;animateOpenedPack()}");g.locator('#disc.on #dcNext').wait_for(timeout=5000)
 assert fase(g)=='' and not g.evaluate('opening');g.locator('#dcNext').click();g.locator('#disc.lg-reveal.cov #dcReveal').click();g.locator('#disc .lg-data').wait_for(timeout=6000);assert 'SECRETO DESCUBIERTO' in g.locator('#disc .lg-copy').inner_text();print('PASS Legendary')
 assert not g.errs,g.errs;g.context.close()
 # Todas las cartas de las dos colecciones se dibujan
 g=nueva(390,844)
 mal=g.evaluate("""async()=>{const mal=[];for(const l of ICMX_PLAYER1_LEVELS.levels)for(const d of l.designs)for(const v of 'berf'){const c=CB[d+'_'+v];if(!c)continue;const cv=document.createElement('canvas');cv.width=48;cv.height=67;try{await ICMX_CARD_RUNTIME.drawInto(cv.getContext('2d'),c,updateCardValueUI(c),0,0,48,67)}catch(e){mal.push(c.k+' '+e.message)}}return mal}""")
 assert not mal,mal;print('PASS todas las cartas');b.close()
print('faltantes:',sorted(faltan))
